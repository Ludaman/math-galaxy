// Shared Mini-Game Testing Lab Host & Canvas Sprite Utilities
if (
  typeof CanvasRenderingContext2D !== "undefined" &&
  !CanvasRenderingContext2D.prototype.roundRect
) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    const rVal = Array.isArray(radii) ? radii[0] || 0 : Number(radii) || 0;
    const r = Math.max(0, Math.min(rVal, w * 0.5, h * 0.5));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r);
    this.lineTo(x + w, y + h - r);
    this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    this.lineTo(x + r, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r);
    this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y);
    this.closePath();
    return this;
  };
}

window.MiniGameLab = (function () {
  const SCORES_KEY = "math_galaxy_arcade_scores_v1";
  const MAX_MATCH_COINS = 50;
  const MULLIGAN_WINDOW_SEC = 4.5;
  const registry = [];

  let activeSession = null;
  let tiltEnabled = true;
  let tiltGranted =
    typeof DeviceOrientationEvent === "undefined" ||
    typeof DeviceOrientationEvent.requestPermission !== "function";

  function updateTiltButtonUi(usesTilt) {
    const tiltBtn = el("mg-tilt-btn");
    if (!tiltBtn) return;
    tiltBtn.classList.toggle("hidden", !usesTilt);
    if (!usesTilt) return;
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function" &&
      !tiltGranted
    ) {
      tiltBtn.textContent = "📱 Enable Tilt";
    } else {
      tiltBtn.textContent = tiltEnabled ? "📱 Tilt: ON" : "📱 Tilt: OFF";
    }
  }

  function requestTiltFromGesture() {
    if (
      typeof DeviceOrientationEvent === "undefined" ||
      typeof DeviceOrientationEvent.requestPermission !== "function"
    ) {
      tiltGranted = true;
      updateTiltButtonUi(!!(activeSession && activeSession.spec && activeSession.spec.supportsTilt));
      return;
    }
    try {
      DeviceOrientationEvent.requestPermission()
        .then((res) => {
          tiltGranted = res === "granted";
          if (tiltGranted) tiltEnabled = true;
          updateTiltButtonUi(!!(activeSession && activeSession.spec && activeSession.spec.supportsTilt));
        })
        .catch(() => {
          tiltGranted = false;
          updateTiltButtonUi(!!(activeSession && activeSession.spec && activeSession.spec.supportsTilt));
        });
    } catch (e) {
      // Ignore if outside direct gesture
    }
  }
  let hostContext = {
    getKidId: () => "kid_1",
    getEquipped: () => ({}),
    onStartPlay: () => {},
    onExitPlay: () => {},
    onAwardCoins: null
  };

  function calculateCoinsEarned(gameId, score) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    if (cleanScore <= 0) return 0;
    const divisors = {
      "thruster-dash": 0.5,
      "orbit-hopper": 3,
      "star-trail": 4,
      "brick-breaker": 12,
      "pet-jump": 15,
      "comet-catcher": 15,
      "warp-lanes": 15,
      "black-hole": 18,
      "pet-racer": 18,
      "demolition-derby": 18,
      "solar-duel": 20,
      "crash-junction": 20,
      "alien-squadron": 25
    };
    const div = divisors[gameId] || 15;
    const scaled = Math.floor(cleanScore / div);
    return Math.min(MAX_MATCH_COINS, Math.max(1, scaled));
  }

  const spriteCache = new Map();

  function loadBestScores() {
    try {
      const raw = localStorage.getItem(SCORES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveBestScore(gameId, kidId, score) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const all = loadBestScores();
    const kidKey = kidId || "kid_1";
    if (!all[kidKey] || typeof all[kidKey] !== "object") {
      all[kidKey] = {};
    }
    const prev = Math.max(0, Math.floor(Number(all[kidKey][gameId]) || 0));
    const nextBest = Math.max(prev, cleanScore);
    all[kidKey][gameId] = nextBest;
    try {
      localStorage.setItem(SCORES_KEY, JSON.stringify(all));
    } catch (e) {
      // Ignore storage quota errors in sandbox/private modes
    }
    return { best: nextBest, isNewRecord: cleanScore > prev && cleanScore > 0 };
  }

  function getBestScore(gameId, kidId) {
    const all = loadBestScores();
    const kidMap = all[kidId || "kid_1"];
    if (!kidMap || typeof kidMap !== "object") return 0;
    return Math.max(0, Math.floor(Number(kidMap[gameId]) || 0));
  }

  function svgToCanvasImage(svgMarkup, width, height) {
    if (typeof Image === "undefined") return null;
    const withXmlns = svgMarkup
      .trim()
      .replace(
        "<svg ",
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `
      );
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(withXmlns);
    return img;
  }

  function getEquippedSprite(kind, equipped) {
    const eq = equipped || {};
    const key = `${kind}:${JSON.stringify(eq)}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const renderer = window.SVGRenderer;
    if (!renderer) return null;

    let img = null;
    if (kind === "ship" && typeof renderer.renderShip === "function") {
      img = svgToCanvasImage(renderer.renderShip(eq), 192, 120);
    } else if (kind === "pet" && typeof renderer.renderPet === "function") {
      img = svgToCanvasImage(renderer.renderPet(eq), 120, 112);
    }
    if (img) {
      if (spriteCache.size > 16) spriteCache.clear();
      spriteCache.set(key, img);
    }
    return img;
  }

  function registerGame(spec) {
    if (!spec || !spec.id || typeof spec.create !== "function") return;
    const idx = registry.findIndex((g) => g.id === spec.id);
    if (idx >= 0) registry[idx] = spec;
    else registry.push(spec);
  }

  function getGames(options) {
    if (options && options.excludeLabOnly) {
      return registry.filter((g) => !g.labOnly);
    }
    return registry.slice();
  }

  function setContext(ctx) {
    if (!ctx) return;
    hostContext = { ...hostContext, ...ctx };
  }

  function el(id) {
    return document.getElementById(id);
  }

  function drawStarfield(ctx, width, height, stars, scrollY) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "#090d24");
    grad.addColorStop(0.55, "#111a3e");
    grad.addColorStop(1, "#19153f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#e2e8f0";
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const py = (((s.y + scrollY * s.speed) % height) + height) % height;
      ctx.globalAlpha = s.alpha;
      ctx.beginPath();
      ctx.arc(s.x * width, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function createStars(count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push({
        x: Math.random(),
        y: Math.random() * 900,
        r: 0.8 + Math.random() * 1.7,
        speed: 0.15 + Math.random() * 0.55,
        alpha: 0.35 + Math.random() * 0.6
      });
    }
    return out;
  }

  function renderLabHome(context) {
    if (context) setContext(context);
    const grid = el("minigame-grid");
    if (!grid) return;

    const equipped = hostContext.getEquipped();
    const kidId = hostContext.getKidId();

    const shipPreview = el("lab-ship-preview");
    const petPreview = el("lab-pet-preview");
    if (shipPreview && window.SVGRenderer) {
      shipPreview.innerHTML = window.SVGRenderer.renderShip(equipped);
    }
    if (petPreview && window.SVGRenderer) {
      petPreview.innerHTML = window.SVGRenderer.renderPet(equipped);
    }

    grid.innerHTML = "";
    registry.forEach((game) => {
      const best = getBestScore(game.id, kidId);
      const scenarios = Array.isArray(game.scenarios) ? game.scenarios : [];
      const card = document.createElement("article");
      card.className = "minigame-card";
      card.innerHTML = `
        <div class="minigame-card-head">
          <span class="minigame-ico" aria-hidden="true">${game.icon}</span>
          <div>
            <h3>${game.title}</h3>
            <p class="minigame-tagline">${game.tagline}</p>
          </div>
        </div>
        <div class="minigame-meta-row">
          <span class="minigame-badge">🏆 Best: ${best}</span>
          ${game.labOnly ? '<span class="minigame-badge">🧪 Test Lab Only</span>' : ""}
          <span class="minigame-controls-pill">${game.controlsHint}</span>
        </div>
        ${scenarios.length > 0 ? '<div class="minigame-scenario-grid"></div>' : ""}
        <button class="primary-btn minigame-play-btn" type="button">${scenarios.length > 0 ? "🎲 Random Scenario ▶" : "Play Test ▶"}</button>
      `;
      if (scenarios.length > 0) {
        const scGrid = card.querySelector(".minigame-scenario-grid");
        scenarios.forEach((sc) => {
          const sBtn = document.createElement("button");
          sBtn.type = "button";
          sBtn.className = "ghost-btn minigame-scenario-btn";
          sBtn.textContent = `${sc.icon || "🎯"} ${sc.label}`;
          sBtn.addEventListener("click", () => {
            if (window.SoundFX) window.SoundFX.click();
            launchGame(game.id, { scenarioId: sc.id, scenarioLabel: sc.label });
          });
          scGrid.appendChild(sBtn);
        });
      }
      card.querySelector(".minigame-play-btn").addEventListener("click", () => {
        if (window.SoundFX) window.SoundFX.click();
        launchGame(game.id);
      });
      grid.appendChild(card);
    });
  }

  function updateHudScore(score) {
    const scoreEl = el("mg-hud-score");
    if (scoreEl) scoreEl.textContent = `Score: ${Math.max(0, Math.floor(score))}`;
  }

  function showGameOver(score, summaryText) {
    if (!activeSession || activeSession.ended) return;
    activeSession.ended = true;
    const isOneShot = !!activeSession.oneShot;
    const kidId = hostContext.getKidId();
    const { best, isNewRecord } = saveBestScore(activeSession.spec.id, kidId, score);

    const wallSec = Math.max(0, (Date.now() - (activeSession.startedAtMs || Date.now())) / 1000);
    const runSec = Math.max(activeSession.playTimeSec || 0, wallSec);
    const allowMulligan = isOneShot && !activeSession.mulliganUsed && runSec < MULLIGAN_WINDOW_SEC;
    activeSession.mulliganAvailable = allowMulligan;

    let coinsEarned = 0;
    let totalEarned = activeSession.priorCoinsAwarded || 0;
    if (activeSession.awardCoins) {
      const scaledCoins = calculateCoinsEarned(activeSession.spec.id, score);
      coinsEarned = Math.max(0, Math.min(MAX_MATCH_COINS, scaledCoins) - totalEarned);
      totalEarned += coinsEarned;
      activeSession.coinsAwardedSoFar = totalEarned;
      if (coinsEarned > 0 && typeof hostContext.onAwardCoins === "function") {
        hostContext.onAwardCoins(coinsEarned, activeSession.spec);
      }
    }

    const bestEl = el("mg-hud-best");
    if (bestEl) bestEl.textContent = `Best: ${best}`;

    const retryBtn = el("mg-retry-btn");
    if (retryBtn) {
      const showRetry = !isOneShot || allowMulligan;
      retryBtn.classList.toggle("hidden", !showRetry);
      retryBtn.textContent = allowMulligan ? "⚡ Quick Save — Try Again ▶" : "Play Again ▶";
    }
    const backBtn = el("mg-back-btn");
    if (backBtn) {
      backBtn.textContent =
        activeSession.backLabel || (isOneShot ? "🚀 Back to Math Missions" : "Back to Lab");
    }

    const overlay = el("mg-gameover-overlay");
    if (overlay) {
      el("mg-gameover-title").textContent = allowMulligan
        ? "⚡ Too Fast — Free Retry!"
        : isNewRecord
        ? "New High Score! 🏆"
        : "Run Complete! 🚀";
      const coinTag = activeSession.awardCoins ? ` • +${totalEarned} 🪙` : "";
      el("mg-gameover-score").textContent =
        `Score: ${Math.max(0, Math.floor(score))} • Best: ${best}${coinTag}`;
      const baseMsg = summaryText || "Ready for another test run?";
      el("mg-gameover-sub").textContent = allowMulligan
        ? `${baseMsg} Ended in under ${MULLIGAN_WINDOW_SEC}s — grab 1 free retry!`
        : activeSession.isStoreRun
        ? `${baseMsg}${totalEarned > 0 ? ` Earned ${totalEarned} Star Coins!` : ""}`
        : isOneShot
        ? `${baseMsg} Complete another math mission to earn your next bonus game!`
        : `${baseMsg} (Test Lab — 0 coins awarded)`;
      overlay.classList.remove("hidden");
    }
  }

  function resizeCanvas() {
    if (!activeSession) return;
    const canvas = activeSession.canvas;
    const wrap = el("mg-canvas-wrap");
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(300, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    activeSession.width = cssW;
    activeSession.height = cssH;
    if (activeSession.instance && typeof activeSession.instance.onResize === "function") {
      activeSession.instance.onResize(cssW, cssH);
    }
  }

  function cleanupSession() {
    if (!activeSession) return;
    if (activeSession.rafId) cancelAnimationFrame(activeSession.rafId);
    if (activeSession.unbindInputs) activeSession.unbindInputs();
    if (activeSession.instance && typeof activeSession.instance.destroy === "function") {
      activeSession.instance.destroy();
    }
    activeSession = null;
  }

  function pickRandomGame() {
    const pool = getGames({ excludeLabOnly: true });
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function launchGame(gameId, launchOpts) {
    const spec = registry.find((g) => g.id === gameId);
    if (!spec) return;
    const opts = launchOpts || {};
    const oneShot = !!opts.oneShot;
    const awardCoins = Boolean(opts.awardCoins);
    const isStoreRun = Boolean(opts.isStoreRun);
    const backLabel = opts.backLabel || "";
    const exitLabel = opts.exitLabel || "";
    const onComplete = typeof opts.onComplete === "function" ? opts.onComplete : null;
    cleanupSession();

    const homeView = el("minigame-home-view");
    const stageView = el("minigame-stage-view");
    const canvas = el("mg-canvas");
    const overlay = el("mg-gameover-overlay");
    if (!homeView || !stageView || !canvas) return;

    homeView.classList.add("hidden");
    stageView.classList.remove("hidden");
    if (overlay) overlay.classList.add("hidden");

    const restartBtn = el("mg-restart-btn");
    if (restartBtn) restartBtn.classList.toggle("hidden", oneShot);
    const retryBtn = el("mg-retry-btn");
    if (retryBtn) {
      retryBtn.classList.toggle("hidden", oneShot);
      retryBtn.textContent = "Play Again ▶";
    }
    const exitBtn = el("mg-exit-btn");
    if (exitBtn) exitBtn.textContent = exitLabel || (oneShot ? "← Back" : "← Lab");
    const backBtn = el("mg-back-btn");
    if (backBtn) backBtn.textContent = backLabel || (oneShot ? "🚀 Back to Math Missions" : "Back to Lab");

    const kidId = hostContext.getKidId();
    const equipped = hostContext.getEquipped();
    const best = getBestScore(spec.id, kidId);

    el("mg-hud-title").textContent = opts.scenarioLabel
      ? `${spec.icon} ${spec.title} • ${opts.scenarioLabel}`
      : `${spec.icon} ${spec.title}`;
    el("mg-hud-score").textContent = "Score: 0";
    el("mg-hud-best").textContent = `Best: ${best}`;
    el("mg-controls-hint").textContent = spec.controlsHint;
    updateTiltButtonUi(Boolean(spec.supportsTilt));
    if (spec.supportsTilt && tiltEnabled && !tiltGranted) {
      requestTiltFromGesture();
    }

    hostContext.onStartPlay(spec, opts);

    const ctx = canvas.getContext("2d");
    const session = {
      spec,
      oneShot,
      awardCoins,
      isStoreRun,
      backLabel,
      onComplete,
      launchOpts: opts,
      mulliganUsed: Boolean(opts.mulliganUsed),
      mulliganAvailable: false,
      priorCoinsAwarded: Math.max(0, Math.floor(Number(opts.priorCoinsAwarded) || 0)),
      coinsAwardedSoFar: Math.max(0, Math.floor(Number(opts.priorCoinsAwarded) || 0)),
      startedAtMs: Date.now(),
      playTimeSec: 0,
      canvas,
      ctx,
      width: 360,
      height: 520,
      rafId: 0,
      ended: false,
      lastTs: 0,
      instance: null,
      unbindInputs: null
    };
    activeSession = session;

    resizeCanvas();

    const api = {
      getSize: () => ({ width: session.width, height: session.height }),
      getContainer: () => canvas.parentElement || null,
      getLaunchOpts: () => ({ ...(session.launchOpts || {}) }),
      getEquipped: () => hostContext.getEquipped(),
      getSprite: (kind) => getEquippedSprite(kind, equipped),
      setScore: (s) => updateHudScore(s),
      endRun: (s, msg) => showGameOver(s, msg),
      sound: window.SoundFX || {
        click() {},
        correct() {},
        wrong() {},
        unlock() {}
      },
      drawStarfield,
      createStars
    };

    session.instance = spec.create(ctx, api, opts);

    const onResize = () => resizeCanvas();
    const onKeyDown = (e) => {
      if (!activeSession || activeSession.ended) {
        if (
          e.key === "Enter" &&
          activeSession &&
          activeSession.ended &&
          (!activeSession.oneShot || activeSession.mulliganAvailable)
        ) {
          e.preventDefault();
          triggerSessionRetry();
        }
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) {
        e.preventDefault();
      }
      if (session.instance.onKeyDown) session.instance.onKeyDown(e.key);
    };
    const onKeyUp = (e) => {
      if (session.instance && session.instance.onKeyUp) session.instance.onKeyUp(e.key);
    };

    function getCanvasPt(evt) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: evt.clientX - rect.left,
        y: evt.clientY - rect.top
      };
    }

    const onPointerDown = (e) => {
      if (!activeSession || activeSession.ended) return;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      const pt = getCanvasPt(e);
      if (session.instance.onPointerDown) session.instance.onPointerDown(pt.x, pt.y, e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!activeSession || activeSession.ended) return;
      const pt = getCanvasPt(e);
      if (session.instance.onPointerMove) session.instance.onPointerMove(pt.x, pt.y, e.pointerId);
    };
    const onPointerUp = (e) => {
      if (!activeSession) return;
      const pt = getCanvasPt(e);
      if (session.instance.onPointerUp) session.instance.onPointerUp(pt.x, pt.y, e.pointerId);
    };

    const onDeviceOrientation = (e) => {
      if (!activeSession || activeSession.ended || !spec.supportsTilt || !tiltEnabled || !tiltGranted) {
        return;
      }
      if (typeof e.gamma === "number" && Number.isFinite(e.gamma) && session.instance.onTilt) {
        session.instance.onTilt(e.gamma, e.beta);
      }
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    if (spec.supportsTilt) {
      window.addEventListener("deviceorientation", onDeviceOrientation);
    }
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    session.unbindInputs = () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      if (spec.supportsTilt) {
        window.removeEventListener("deviceorientation", onDeviceOrientation);
      }
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
    };

    if (typeof session.instance.init === "function") {
      session.instance.init();
    }

    function frame(ts) {
      if (!activeSession || activeSession !== session) return;
      const dt = session.lastTs ? Math.min(0.05, Math.max(0.001, (ts - session.lastTs) / 1000)) : 0.016;
      session.lastTs = ts;
      if (!session.ended) {
        session.playTimeSec += dt;
        if (typeof session.instance.update === "function") {
          session.instance.update(dt);
        }
      }
      if (typeof session.instance.draw === "function") {
        session.instance.draw(ctx, session.width, session.height);
      }
      session.rafId = requestAnimationFrame(frame);
    }
    session.rafId = requestAnimationFrame(frame);
  }

  function triggerSessionRetry() {
    if (!activeSession) return;
    if (!activeSession.oneShot) {
      launchGame(activeSession.spec.id, activeSession.launchOpts || {});
      return;
    }
    if (activeSession.mulliganAvailable) {
      launchGame(activeSession.spec.id, {
        ...(activeSession.launchOpts || {}),
        mulliganUsed: true,
        priorCoinsAwarded: activeSession.coinsAwardedSoFar || 0
      });
    }
  }

  function exitToLab(options) {
    const opts = options || {};
    const wasPlaying = !!activeSession;
    const wasOneShot = !!(activeSession && activeSession.oneShot);
    const onComplete = activeSession && activeSession.onComplete;
    cleanupSession();

    const homeView = el("minigame-home-view");
    const stageView = el("minigame-stage-view");
    const overlay = el("mg-gameover-overlay");
    if (stageView) stageView.classList.add("hidden");
    if (overlay) overlay.classList.add("hidden");
    if (homeView) homeView.classList.remove("hidden");

    const restartBtn = el("mg-restart-btn");
    if (restartBtn) restartBtn.classList.remove("hidden");
    const retryBtn = el("mg-retry-btn");
    if (retryBtn) {
      retryBtn.classList.remove("hidden");
      retryBtn.textContent = "Play Again ▶";
    }
    const exitBtn = el("mg-exit-btn");
    if (exitBtn) exitBtn.textContent = "← Lab";
    const backBtn = el("mg-back-btn");
    if (backBtn) backBtn.textContent = "Back to Lab";

    if (wasPlaying) {
      hostContext.onExitPlay(opts);
      if (wasOneShot && onComplete && !opts.skipOnComplete) {
        onComplete(opts);
      } else {
        renderLabHome();
      }
    }
    return { wasPlaying, wasOneShot };
  }

  function bindStageButtons() {
    const exitBtn = el("mg-exit-btn");
    const restartBtn = el("mg-restart-btn");
    const retryBtn = el("mg-retry-btn");
    const tiltBtn = el("mg-tilt-btn");
    const backBtn = el("mg-back-btn");

    if (tiltBtn) {
      tiltBtn.addEventListener("click", () => {
        if (window.SoundFX) window.SoundFX.click();
        if (
          typeof DeviceOrientationEvent !== "undefined" &&
          typeof DeviceOrientationEvent.requestPermission === "function" &&
          !tiltGranted
        ) {
          requestTiltFromGesture();
        } else {
          tiltEnabled = !tiltEnabled;
          updateTiltButtonUi(!!(activeSession && activeSession.spec && activeSession.spec.supportsTilt));
        }
      });
    }

    if (exitBtn) {
      exitBtn.addEventListener("click", () => {
        if (window.SoundFX) window.SoundFX.click();
        exitToLab();
      });
    }
    if (restartBtn) {
      restartBtn.addEventListener("click", () => {
        if (!activeSession || activeSession.oneShot) return;
        if (window.SoundFX) window.SoundFX.click();
        launchGame(activeSession.spec.id, activeSession.launchOpts || {});
      });
    }
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        if (!activeSession) return;
        if (activeSession.oneShot && !activeSession.mulliganAvailable) return;
        if (window.SoundFX) window.SoundFX.click();
        triggerSessionRetry();
      });
    }
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        if (window.SoundFX) window.SoundFX.click();
        exitToLab();
      });
    }
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bindStageButtons);
    } else {
      bindStageButtons();
    }
  }

  return {
    registerGame,
    getGames,
    pickRandomGame,
    calculateCoinsEarned,
    setContext,
    renderLabHome,
    launchGame,
    exitToLab,
    triggerSessionRetry,
    getBestScore,
    saveBestScore,
    isPlaying: () => !!activeSession,
    isOneShot: () => !!(activeSession && activeSession.oneShot),
    isMulliganAvailable: () => !!(activeSession && activeSession.mulliganAvailable)
  };
})();
