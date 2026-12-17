const test = require("node:test");
const assert = require("node:assert/strict");
const { createAppSandbox, runRepoScript } = require("./helpers/sandbox");

function makeMockCanvasCtx() {
  const grad = { addColorStop() {} };
  return {
    fillStyle: "#000",
    strokeStyle: "#fff",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect() {},
    clearRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    fillText() {},
    strokeText() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {}
  };
}

function loadMiniGamesSandbox() {
  const { sandbox } = createAppSandbox();
  sandbox.requestAnimationFrame = () => 1;
  sandbox.cancelAnimationFrame = () => {};
  sandbox.window.GAME_REWARDS = {
    shipWeapons: [{ id: "weapon-laser", color: "#38bdf8" }],
    shipTrails: [{ id: "trail-classic", color: "#38bdf8" }]
  };
  runRepoScript(sandbox, "js/minigames/lab.js");
  runRepoScript(sandbox, "js/minigames/pet-jump.js");
  runRepoScript(sandbox, "js/minigames/solar-duel.js");
  runRepoScript(sandbox, "js/minigames/thruster-dash.js");
  runRepoScript(sandbox, "js/minigames/brick-breaker.js");
  runRepoScript(sandbox, "js/minigames/orbit-hopper.js");
  runRepoScript(sandbox, "js/minigames/alien-squadron.js");
  runRepoScript(sandbox, "js/minigames/comet-catcher.js");
  runRepoScript(sandbox, "js/minigames/star-trail.js");
  runRepoScript(sandbox, "js/minigames/warp-lanes.js");
  runRepoScript(sandbox, "js/minigames/black-hole.js");
  runRepoScript(sandbox, "js/minigames/crash-junction.js");
  runRepoScript(sandbox, "js/minigames/pet-racer.js");
  runRepoScript(sandbox, "js/minigames/demolition-derby.js");
  runRepoScript(sandbox, "data/gate-blitz-levels.js");
  runRepoScript(sandbox, "js/minigames/alien-swarm.js");
  runRepoScript(sandbox, "js/minigames/gate-blitz.js");
  return sandbox;
}

test("MiniGameLab registers all 15 arcade prototypes cleanly", () => {
  const sandbox = loadMiniGamesSandbox();
  const games = sandbox.window.MiniGameLab.getGames();
  const ids = Array.from(games, (g) => g.id);
  assert.deepEqual(ids, [
    "pet-jump",
    "solar-duel",
    "thruster-dash",
    "brick-breaker",
    "orbit-hopper",
    "alien-squadron",
    "comet-catcher",
    "star-trail",
    "warp-lanes",
    "black-hole",
    "crash-junction",
    "pet-racer",
    "demolition-derby",
    "alien-swarm",
    "gate-blitz"
  ]);
  for (const g of games) {
    assert(typeof g.title === "string" && g.title.length > 0);
    assert(typeof g.create === "function");
  }
});

test("Each mini-game initializes, updates, handles controls, and draws frames without error", () => {
  const sandbox = loadMiniGamesSandbox();
  const games = sandbox.window.MiniGameLab.getGames();
  const ctx = makeMockCanvasCtx();

  for (const spec of games) {
    let lastScore = 0;
    const api = {
      getSize: () => ({ width: 360, height: 520 }),
      getEquipped: () => ({ shipWeaponId: "weapon-laser" }),
      getSprite: () => null,
      setScore: (s) => { lastScore = s; },
      endRun: () => {},
      sound: sandbox.window.SoundFX,
      drawStarfield(_c, sw, sh, sArr, sY) {
        assert(typeof sw === "number" && Number.isFinite(sw) && sw > 0, `${spec.id} drawStarfield width invalid: ${sw}`);
        assert(typeof sh === "number" && Number.isFinite(sh) && sh > 0, `${spec.id} drawStarfield height invalid: ${sh}`);
        assert(Array.isArray(sArr), `${spec.id} drawStarfield stars must be 4th argument`);
        assert(typeof sY === "number" && Number.isFinite(sY), `${spec.id} drawStarfield scrollY must be numeric: ${sY}`);
      },
      createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
    };

    const instance = spec.create(ctx, api);
    instance.init();
    if (instance.onKeyDown) instance.onKeyDown(" ");
    if (instance.onKeyDown) instance.onKeyDown("ArrowRight");
    if (instance.onPointerDown) instance.onPointerDown(180, 260, 1);
    if (instance.onPointerMove) instance.onPointerMove(220, 240, 1);
    if (instance.onPointerUp) instance.onPointerUp(220, 240, 1);
    if (instance.onKeyUp) instance.onKeyUp("ArrowRight");

    for (let f = 0; f < 30; f++) {
      instance.update(0.016);
    }
    instance.draw(ctx, 360, 520);
    assert(Number.isFinite(lastScore), `${spec.id} produced non-finite score`);
  }
});

test("MiniGameLab persists personal best scores separately per kid profile", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;

  const r1 = lab.saveBestScore("pet-jump", "kid_1", 120);
  assert.equal(r1.best, 120);
  assert.equal(r1.isNewRecord, true);

  const r2 = lab.saveBestScore("pet-jump", "kid_1", 80);
  assert.equal(r2.best, 120);
  assert.equal(r2.isNewRecord, false);

  lab.saveBestScore("pet-jump", "kid_2", 250);
  assert.equal(lab.getBestScore("pet-jump", "kid_1"), 120);
  assert.equal(lab.getBestScore("pet-jump", "kid_2"), 250);
});

test("Orbit Hopper destroys player on side plasma barrier or space obstacles", () => {
  const sandbox = loadMiniGamesSandbox();
  const orbitSpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "orbit-hopper");
  assert(orbitSpec, "orbit-hopper must be registered");

  let endReason = null;
  const ctx = makeMockCanvasCtx();
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getEquipped: () => ({}),
    getSprite: () => null,
    setScore() {},
    endRun: (_s, msg) => {
      if (!endReason) endReason = msg;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  const inst = orbitSpec.create(ctx, api);
  inst.init();
  // First 0.25s ignores accidental double-taps right on launch
  inst.onPointerDown();
  inst.update(0.02);
  assert.equal(endReason, null, "First 0.25s launch tap should be safely ignored");

  // Wait past 0.25s spawn grace, launch repeatedly until hazard or orbit boundary triggers
  inst.update(0.35);
  inst.onPointerDown();
  for (let i = 0; i < 400 && !endReason; i++) {
    inst.update(0.02);
    if (i > 0 && i % 35 === 0) {
      inst.onPointerDown();
    }
  }
  assert(
    endReason &&
      (endReason.includes("plasma barrier") ||
        endReason.includes("space mine") ||
        endReason.includes("orbit lane")),
    `Expected plasma barrier, space mine, or boundary end, got: ${endReason}`
  );
});

test("One-shot bonus mini-game pass hides restart/retry and returns cleanly on exit", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;
  const ctx = makeMockCanvasCtx();
  ctx.setTransform = () => {};

  const wrap = sandbox.document.getElementById("mg-canvas-wrap");
  wrap.getBoundingClientRect = () => ({ width: 360, height: 520 });
  const canvas = sandbox.document.getElementById("mg-canvas");
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 520 });
  canvas.getContext = () => ctx;
  canvas.removeEventListener = () => {};
  sandbox.window.removeEventListener = () => {};

  const picked = lab.pickRandomGame();
  assert(picked && typeof picked.id === "string");

  let completed = false;
  lab.launchGame(picked.id, {
    oneShot: true,
    onComplete: () => {
      completed = true;
    }
  });

  assert.equal(lab.isPlaying(), true);
  assert.equal(lab.isOneShot(), true);
  assert.equal(sandbox.document.getElementById("mg-restart-btn").classList.contains("hidden"), true);
  assert.equal(sandbox.document.getElementById("mg-retry-btn").classList.contains("hidden"), true);
  assert.equal(sandbox.document.getElementById("mg-back-btn").textContent, "🚀 Back to Math Missions");

  const exitRes = lab.exitToLab();
  assert.equal(exitRes.wasOneShot, true);
  assert.equal(completed, true);
  assert.equal(lab.isPlaying(), false);
  assert.equal(sandbox.document.getElementById("mg-restart-btn").classList.contains("hidden"), false);
  assert.equal(sandbox.document.getElementById("mg-retry-btn").classList.contains("hidden"), false);
});

test("Mini-game coin earnings cap at 50 coins per match and Alien Squadron gives fair march time", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;

  assert.equal(lab.calculateCoinsEarned("pet-jump", 0), 0);
  assert(lab.calculateCoinsEarned("thruster-dash", 1) >= 1);
  assert.equal(lab.calculateCoinsEarned("pet-jump", 99999), 50);
  assert.equal(lab.calculateCoinsEarned("alien-squadron", 50000), 50);
  assert.equal(lab.calculateCoinsEarned("orbit-hopper", 5000), 50);

  const invSpec = lab.getGames().find((g) => g.id === "alien-squadron");
  assert(invSpec, "alien-squadron must be registered");
  const ctx = makeMockCanvasCtx();
  let ended = false;
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getEquipped: () => ({ shipWeaponId: "weapon-laser" }),
    getSprite: () => null,
    setScore() {},
    endRun: () => { ended = true; },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };
  const inv = invSpec.create(ctx, api);
  inv.init();
  for (let i = 0; i < 180; i++) {
    inv.update(0.016); // ~2.88s simulated
  }
  assert.equal(ended, false, "Alien Squadron should not rush past player within first ~3 seconds");
});

test("Astro Pet Jump supports device tilt steering cleanly alongside touch/keyboard", () => {
  const sandbox = loadMiniGamesSandbox();
  const petSpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "pet-jump");
  assert(petSpec && petSpec.supportsTilt === true, "pet-jump must advertise supportsTilt: true");

  const ctx = makeMockCanvasCtx();
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getEquipped: () => ({}),
    getSprite: () => null,
    setScore() {},
    endRun() {},
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  const inst = petSpec.create(ctx, api);
  inst.init();
  assert(typeof inst.onTilt === "function", "pet-jump instance must expose onTilt");
  inst.onTilt(20);
  for (let i = 0; i < 10; i++) inst.update(0.016);
  inst.onTilt(-20);
  for (let i = 0; i < 10; i++) inst.update(0.016);
  inst.draw(ctx, 360, 520);
});

test("Quick-Crash Free Retry (< 4.5s) gives 1 free mulligan per one-shot pass", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;
  const ctx = makeMockCanvasCtx();
  ctx.setTransform = () => {};

  const wrap = sandbox.document.getElementById("mg-canvas-wrap");
  wrap.getBoundingClientRect = () => ({ width: 360, height: 520 });
  const canvas = sandbox.document.getElementById("mg-canvas");
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 520 });
  canvas.getContext = () => ctx;
  canvas.removeEventListener = () => {};
  sandbox.window.removeEventListener = () => {};

  let triggerEnd = null;
  lab.registerGame({
    id: "quick-test",
    title: "Quick Test",
    icon: "🧪",
    tagline: "Test",
    controlsHint: "Tap",
    create(_c, api) {
      return {
        init() {
          triggerEnd = () => api.endRun(0, "Instant bump!");
        }
      };
    }
  });

  lab.launchGame("quick-test", { oneShot: true, awardCoins: true });
  // Crash immediately (< 4.5s) -> offers 1 free mulligan retry
  triggerEnd();
  assert.equal(lab.isMulliganAvailable(), true);
  assert.equal(sandbox.document.getElementById("mg-retry-btn").classList.contains("hidden"), false);

  // Use the free retry -> 2nd crash does not grant infinite retries
  lab.triggerSessionRetry();
  triggerEnd();
  assert.equal(lab.isMulliganAvailable(), false);
  assert.equal(sandbox.document.getElementById("mg-retry-btn").classList.contains("hidden"), true);
});

test("Warp Lane Dash teaches jumping, prevents jumping over long walls, and supports 1/2-finger blasting", () => {
  const sandbox = loadMiniGamesSandbox();
  const warpSpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "warp-lanes");
  assert(warpSpec, "warp-lanes mini-game must be registered");

  const ctx = makeMockCanvasCtx();
  let score = 0;
  let endMsg = null;
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getEquipped: () => ({ shipWeaponId: "weapon-laser" }),
    getSprite: () => null,
    setScore: (s) => { score = s; },
    endRun: (_s, msg) => { endMsg = msg; },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  // Run 1: Without jumping or weaving, mandatory jump barriers + walls eventually end the run
  const instIdle = warpSpec.create(ctx, api);
  instIdle.init();
  for (let i = 0; i < 650 && !endMsg; i++) {
    instIdle.update(0.02);
  }
  assert(endMsg && endMsg.includes("Crashed"), `Idle ship must crash into Warp Lane obstacles, got: ${endMsg}`);
  instIdle.draw(ctx, 360, 520);
  endMsg = null;

  // Run 2: Verify Swipe Up jumps cleanly over Wave 1 barrier and awards +10 LEAP!, while 2-finger BLAST button fires independently
  const inst = warpSpec.create(ctx, api);
  inst.init();
  // Advance past Wave 1 spawn (~0.5s) until barrier approaches ship (~2.55s)
  for (let i = 0; i < 126; i++) inst.update(0.02);
  // Finger 1 swipes UP to jump while Finger 2 taps bottom-right BLAST button (318, 466)
  inst.onPointerDown(180, 320, 1);
  inst.onPointerMove(180, 270, 1);
  inst.onPointerDown(318, 466, 2);
  inst.onPointerUp(318, 466, 2);
  inst.onPointerUp(180, 270, 1);

  for (let i = 0; i < 40; i++) inst.update(0.02);
  assert.equal(endMsg, null, "Jumping Wave 1 barrier must not end the run");
  assert(score >= 10, `Jumping a barrier + flying should award points, got ${score}`);

  // Run 3: Advance to Wave 3 (center lane holds a cracked crate) and blast it with 1-finger Swipe Down
  for (let i = 0; i < 130; i++) inst.update(0.02);
  const preShotScore = score;
  inst.onPointerDown(180, 260, 3);
  inst.onPointerMove(180, 310, 3);
  inst.onPointerUp(180, 310, 3);
  for (let i = 0; i < 35; i++) inst.update(0.02);
  assert(score > preShotScore, "1-finger swipe down should blast forward crate cleanly");
  inst.draw(ctx, 360, 520);
});

test("Crash Junction 3D enforces curved ramp driving skill, supports 6 selectable/random scenarios, and gates Lab-only", () => {
  const sandbox = loadMiniGamesSandbox();
  const crashSpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "crash-junction");
  assert(crashSpec, "crash-junction mini-game must be registered");
  assert.equal(Array.isArray(crashSpec.scenarios) && crashSpec.scenarios.length, 6);

  const ctx = makeMockCanvasCtx();
  let score = 0;
  let endSummary = null;
  let endScore = 0;
  let currentScenarioId = null;
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getContainer: () => null,
    getLaunchOpts: () => (currentScenarioId ? { scenarioId: currentScenarioId } : {}),
    getEquipped: () => ({ shipTrailId: "trail-classic", shipWeaponId: "weapon-laser" }),
    getSprite: () => null,
    setScore: (s) => { score = s; },
    endRun: (s, msg) => {
      endScore = s;
      endSummary = msg;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  // Run 0 (AFK / no steering): starts straight down the runway first (~1s safe zone), then veers off the curve
  const instAfk = crashSpec.create(ctx, api);
  instAfk.init();
  assert.equal(instAfk.getDebugState().x, 0, "Car must start centered on straight launch zone");
  assert.equal(instAfk.getDebugState().roadX, 0);
  instAfk.onPointerDown(60, 260, 99);
  instAfk.onPointerMove(63, 260, 99);
  instAfk.update(0.02);
  assert(Math.abs(instAfk.getDebugState().steerSmooth) < 0.05, "Initial click & micro-drag must not snap steer");
  instAfk.onPointerUp(63, 260, 99);
  for (let i = 0; i < 12; i++) instAfk.update(0.03);
  assert.equal(instAfk.getDebugState().phase, "approach", "Car must survive initial straightaway safely");
  for (let i = 0; i < 200 && !endSummary; i++) instAfk.update(0.03);
  assert(
    endSummary && endSummary.includes("skyway curve"),
    `Unsteered car must fail once it hits the curve without steering, got: ${endSummary}`
  );
  instAfk.destroy();

  // Select each of the 6 scenarios explicitly (Password Test Lab individual select) and complete cleanly
  const expectedIds = ["stack", "roadway", "building", "freeway", "train", "cliff"];
  const seenScenarios = new Set();
  for (const scId of expectedIds) {
    currentScenarioId = scId;
    score = 0;
    endSummary = null;
    endScore = 0;
    const inst = crashSpec.create(ctx, api, { scenarioId: scId });
    inst.init();
    const startDbg = inst.getDebugState();
    assert.equal(startDbg.scenario, scId);
    seenScenarios.add(startDbg.scenario);

    inst.onKeyDown("ArrowUp");
    for (let i = 0; i < 1000 && !endSummary; i++) {
      const st = inst.getDebugState();
      if (st.phase === "approach") {
        const diff = st.roadX - st.x;
        if (diff > 0.35) {
          inst.onKeyUp("ArrowLeft");
          inst.onKeyDown("ArrowRight");
        } else if (diff < -0.35) {
          inst.onKeyUp("ArrowRight");
          inst.onKeyDown("ArrowLeft");
        } else {
          inst.onKeyUp("ArrowLeft");
          inst.onKeyUp("ArrowRight");
        }
      } else {
        inst.onKeyUp("ArrowUp");
        inst.onKeyUp("ArrowLeft");
        inst.onKeyUp("ArrowRight");
      }
      if (i % 60 === 0 && st.phase === "crash") {
        inst.onKeyDown(" ");
        inst.onKeyUp(" ");
      }
      inst.update(0.035);
    }

    inst.draw(ctx, 360, 520);
    assert(inst.getDebugState().damageLevel >= 1, `Scenario ${scId} hits should accrue visual damageLevel`);
    inst.destroy();
    assert(score > 0, `Scenario ${scId} should award points, got ${score}`);
    assert(
      endSummary && endSummary.includes("Smashed"),
      `Scenario ${scId} should complete with Smashed summary, got: ${endSummary}`
    );
    assert.equal(endScore, score);
  }
  assert.deepEqual(Array.from(seenScenarios).sort(), expectedIds.slice().sort());

  // Verify random selection when no scenarioId is passed (kid / random mode)
  currentScenarioId = null;
  const randomSeen = new Set();
  for (let r = 0; r < 18; r++) {
    const rInst = crashSpec.create(ctx, api);
    rInst.init();
    randomSeen.add(rInst.getDebugState().scenario);
    rInst.destroy();
  }
  assert(randomSeen.size >= 2, `Expected random scenario draws to vary, got: ${Array.from(randomSeen).join(",")}`);

  // Verify labOnly gating keeps crash-junction in Test Lab (with scenario picker buttons) & out of kid rotation
  const lab = sandbox.window.MiniGameLab;
  assert.equal(crashSpec.labOnly, true);
  assert(typeof crashSpec.tagline === "string" && crashSpec.tagline.length > 0);
  const kidPool = lab.getGames({ excludeLabOnly: true });
  assert.equal(kidPool.some((g) => g.id === "crash-junction"), false);
  for (let k = 0; k < 25; k++) {
    assert.notEqual(lab.pickRandomGame().id, "crash-junction");
  }
});

test("Pet Racer 3D tracks 6 named circuits, drift momentum, thumb-circle steering, per-map scores/times & bonus rotation", () => {
  const sandbox = loadMiniGamesSandbox();
  sandbox.window.GAME_REWARDS = {
    pets: [
      { id: "astro-pup", name: "Astro Pup" },
      { id: "cosmo-cat", name: "Cosmo Cat" },
      { id: "byte-bunny", name: "Byte Bunny" },
      { id: "star-fox", name: "Star Fox" }
    ],
    shipPaints: [{ id: "paint-cobalt", primary: "#38bdf8", accent: "#fde047" }]
  };

  const racerSpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "pet-racer");
  assert(racerSpec, "pet-racer mini-game must be registered");
  assert.notEqual(racerSpec.labOnly, true);
  assert(Array.isArray(racerSpec.scenarios) && racerSpec.scenarios.length === 6, "Pet Racer 3D should expose 6 named tracks");

  // Confirm Pet Racer 3D is included in kid end-of-math bonus rotation + map records track score & fastest time per map
  const lab = sandbox.window.MiniGameLab;
  assert.equal(lab.getGames({ excludeLabOnly: true }).some((g) => g.id === "pet-racer"), true);
  lab.saveMapRecord("pet-racer", "sandy-speedway", "kid_1", 520, 41.2, { timeMode: "min", completed: true });
  lab.saveMapRecord("pet-racer", "sandy-speedway", "kid_1", 490, 38.7, { timeMode: "min", completed: true });
  lab.saveMapRecord("pet-racer", "twin-dunes", "kid_1", 610, 44.0, { timeMode: "min", completed: true });
  const rMap1 = lab.getMapRecord("pet-racer", "sandy-speedway", "kid_1");
  const rMap2 = lab.getMapRecord("pet-racer", "twin-dunes", "kid_1");
  assert.equal(rMap1.bestScore, 520);
  assert.equal(rMap1.bestTimeSec, 38.7);
  assert.equal(rMap2.bestScore, 610);
  assert.equal(rMap2.bestTimeSec, 44);

  // Verify pre-match map selector overlay lists all 6 named maps with tracked Best Score & Best Time and backs out safely
  const domCanvas = sandbox.document.getElementById("mg-canvas");
  domCanvas.getContext = () => makeMockCanvasCtx();
  domCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 520 });
  sandbox.document.getElementById("mg-canvas-wrap").getBoundingClientRect = () => ({ width: 360, height: 520 });
  let canceledFlag = false;
  lab.launchGame("pet-racer", {
    oneShot: true,
    onComplete: (exitMeta) => {
      canceledFlag = Boolean(exitMeta && exitMeta.cancelledMapSelect);
    }
  });
  const mapOverlay = sandbox.document.getElementById("mg-mapselect-overlay");
  const mapGrid = sandbox.document.getElementById("mg-mapselect-grid");
  assert.equal(mapOverlay.classList.contains("hidden"), false, "Pre-match map selection screen must open cleanly");
  assert.equal(mapGrid.children.length, 6, "Map selection screen must display all 6 named Pet Racer tracks");
  assert(mapGrid.children[0].innerHTML.includes("Sandy Speedway"));
  assert(mapGrid.children[0].innerHTML.includes("520"));
  assert(mapGrid.children[0].innerHTML.includes("38.7s"));
  const backRes = lab.exitToLab();
  assert.equal(backRes.cancelledMapSelect, true);
  assert.equal(canceledFlag, true);

  const ctx = makeMockCanvasCtx();
  let score = 0;
  let endSummary = null;
  let endScore = 0;
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getContainer: () => null,
    getEquipped: () => ({ petId: "astro-pup", shipPaintId: "paint-cobalt" }),
    getSprite: () => null,
    setScore: (s) => { score = s; },
    endRun: (s, msg) => {
      endScore = s;
      endSummary = msg;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  // Verify each of the 4 tracks spawns cleanly and random map selection works when omitted
  const seenRandomMaps = new Set();
  for (const sc of racerSpec.scenarios) {
    const mapInst = racerSpec.create(ctx, api, { scenarioId: sc.id });
    mapInst.init();
    const mst = mapInst.getDebugState();
    assert.equal(mst.mapId, sc.id);
    assert(mst.trackSamplesLen >= 100, `Map ${sc.id} should generate spline samples`);
    mapInst.draw(ctx, 360, 520);
    mapInst.destroy();
  }
  for (let r = 0; r < 15; r++) {
    const randInst = racerSpec.create(ctx, api);
    randInst.init();
    seenRandomMaps.add(randInst.getDebugState().mapId);
    randInst.destroy();
  }
  assert(seenRandomMaps.size >= 2, "Omitted scenarioId should vary randomly across the 4 tracks");

  const inst = racerSpec.create(ctx, api, { scenarioId: "sandy-speedway" });
  inst.init();
  const st0 = inst.getDebugState();
  assert.equal(st0.petId, "astro-pup");
  assert.equal(st0.mapId, "sandy-speedway");
  assert(st0.trackSamplesLen >= 100, "Track spline should generate smooth circuit samples");

  // Switch driver cleanly during 2s countdown via right-switch rect (x = 180+90, y = 520*0.36+64 = 251)
  inst.onPointerDown(270, 251, 1);
  inst.onPointerUp(270, 251, 1);
  assert.equal(inst.getDebugState().petId, "cosmo-cat");

  // Advance past countdown into active racing
  for (let i = 0; i < 80; i++) inst.update(0.03);
  assert.equal(inst.getDebugState().phase, "racing");

  // Test single-thumb 360 direction circle (natural corner momentum slip) + B key Boost + Brake button
  inst.onPointerDown(76, 444, 2); // Joystick circle center
  inst.onPointerMove(118, 420, 2); // Steer East-Northeast
  inst.onKeyDown("b");
  let peakSlip = 0;
  let boostSawActive = false;
  for (let i = 0; i < 40; i++) {
    inst.update(0.03);
    const st = inst.getDebugState();
    peakSlip = Math.max(peakSlip, st.latSlip);
    if (st.isBoosting) boostSawActive = true;
  }
  inst.onKeyUp("b");
  assert(boostSawActive, "Expected pressing 'b' key to activate BOOST");
  assert(peakSlip > 1.2, `Expected natural curve momentum slip > 1.2, got ${peakSlip}`);

  const beforeBrakeSt = inst.getDebugState();
  const speedBeforeBrake = Math.hypot(beforeBrakeSt.vx, beforeBrakeSt.vz);
  inst.onPointerDown(300, 480, 3); // Hold BRAKE button on bottom-right
  for (let i = 0; i < 15; i++) inst.update(0.03);
  const afterBrakeSt = inst.getDebugState();
  const speedAfterBrake = Math.hypot(afterBrakeSt.vx, afterBrakeSt.vz);
  assert.equal(afterBrakeSt.isBraking, true, "Expected bottom-right Brake button to set isBraking");
  assert(speedAfterBrake < speedBeforeBrake * 0.6, `Expected BRAKE to decelerate car sharply (${speedBeforeBrake.toFixed(1)} -> ${speedAfterBrake.toFixed(1)})`);
  inst.onPointerUp(300, 480, 3);
  inst.onPointerUp(118, 420, 2);

  // Also check holding Brake past stop engages Reverse on Pet Racer 3D (Space or Brake button)
  inst.onKeyDown(" ");
  for (let i = 0; i < 35; i++) inst.update(0.03);
  const revSt = inst.getDebugState();
  assert.equal(revSt.isBraking, true, "Expected Space key to trigger brake");
  const fwdAfterHold = revSt.vx * Math.sin(revSt.heading) - revSt.vz * Math.cos(revSt.heading);
  assert(fwdAfterHold < -2.5, `Expected holding Brake/Space past standstill to reverse (fwd=${fwdAfterHold.toFixed(1)})`);
  inst.onKeyUp(" ");

  // Verify smashable props/NPCs exist close to track shoulder & driving into one launches it flying
  const props = inst._physicsDebug.getKnockProps();
  assert(props.length >= 40, `Expected 40+ close smashable trackside props/NPCs, got ${props.length}`);
  const firstProp = props[0];
  firstProp.hit = false;
  firstProp.vy = 0;
  // Move prop directly in front of moving car to test flying knock physics
  const curSt = inst.getDebugState();
  firstProp.x = curSt.x;
  firstProp.z = curSt.z;
  inst.update(0.03);
  assert.equal(firstProp.hit, true, "Car hitting trackside prop/NPC must knock it flying");
  assert(firstProp.vy > 5, `Knocked prop/NPC must launch upward (vy=${firstProp.vy})`);

  // Verify PC shows (Space) parens on Brake button while mobile omits key parens
  const drawnTexts = [];
  const origFillText = ctx.fillText;
  ctx.fillText = (txt, ...rest) => {
    drawnTexts.push(String(txt));
    return origFillText.call(ctx, txt, ...rest);
  };
  inst.draw(ctx, 360, 520);
  assert(drawnTexts.some((t) => t === "🛑 BRAKE (Space)"), `Expected desktop label '🛑 BRAKE (Space)', got: ${drawnTexts.filter((t) => t.includes("BRAKE"))}`);
  drawnTexts.length = 0;
  const prevMatchMedia = sandbox.window.matchMedia;
  sandbox.window.matchMedia = (q) => ({ matches: q.includes("coarse") });
  inst.draw(ctx, 360, 520);
  sandbox.window.matchMedia = prevMatchMedia;
  assert(drawnTexts.some((t) => t === "🛑 BRAKE"), `Expected mobile label '🛑 BRAKE' without parens, got: ${drawnTexts.filter((t) => t.includes("BRAKE"))}`);
  ctx.fillText = origFillText;

  // Test keyboard racing around full 3-lap circuit using gate/heading steering + 'b' Boost
  const CTRL_WAYPOINTS = [
    [-28, 30], [-28, 0], [-28, -28], [-16, -46], [12, -48], [34, -36],
    [36, -12], [16, -2], [14, 16], [32, 32], [22, 50], [-6, 52], [-26, 46]
  ];
  inst.onKeyDown("ArrowUp");
  inst.onKeyDown("b");
  for (let step = 0; step < 3600 && !endSummary; step++) {
    const st = inst.getDebugState();
    // Steer toward closest forward waypoint along the closed loop
    let bestWp = 0;
    let bestD = Infinity;
    for (let wIdx = 0; wIdx < CTRL_WAYPOINTS.length; wIdx++) {
      const d = Math.hypot(st.x - CTRL_WAYPOINTS[wIdx][0], st.z - CTRL_WAYPOINTS[wIdx][1]);
      if (d < bestD) {
        bestD = d;
        bestWp = wIdx;
      }
    }
    const tgt = CTRL_WAYPOINTS[(bestWp + 1) % CTRL_WAYPOINTS.length];
    const wantH = Math.atan2(tgt[0] - st.x, -(tgt[1] - st.z));
    let diff = wantH - st.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > 0.1) {
      inst.onKeyUp("ArrowLeft");
      inst.onKeyDown("ArrowRight");
    } else if (diff < -0.1) {
      inst.onKeyUp("ArrowRight");
      inst.onKeyDown("ArrowLeft");
    } else {
      inst.onKeyUp("ArrowLeft");
      inst.onKeyUp("ArrowRight");
    }
    inst.update(0.03);
  }
  inst.onKeyUp("ArrowUp");
  inst.onKeyUp("b");
  inst.onKeyUp("ArrowLeft");
  inst.onKeyUp("ArrowRight");

  inst.draw(ctx, 360, 520);
  inst.destroy();
  assert(endSummary && endSummary.includes("finished"), `Expected 3-lap race completion summary, got: ${endSummary}`);
  assert(score > 200, `Expected checkpoint + race finish points > 200, got ${score}`);
  assert.equal(endScore, score);
});

test("Demolition Derby 3D resolves 2D OBB SAT impulses, 5 wall-ride arenas, Space jump & bonus rotation", () => {
  const sandbox = loadMiniGamesSandbox();
  const derbySpec = sandbox.window.MiniGameLab.getGames().find((g) => g.id === "demolition-derby");
  assert(derbySpec, "demolition-derby mini-game must be registered");
  assert.notEqual(derbySpec.labOnly, true);
  assert(Array.isArray(derbySpec.scenarios) && derbySpec.scenarios.length === 5, "Demolition Derby 3D should expose 5 named arenas");

  const lab = sandbox.window.MiniGameLab;
  assert.equal(lab.getGames({ excludeLabOnly: true }).some((g) => g.id === "demolition-derby"), true);
  lab.saveMapRecord("demolition-derby", "volcano-crater", "kid_1", 840, 32.5, { timeMode: "max", completed: false });
  const dRec = lab.getMapRecord("demolition-derby", "volcano-crater", "kid_1");
  assert.equal(dRec.bestScore, 840);
  assert.equal(dRec.bestTimeSec, 32.5);

  const ctx = makeMockCanvasCtx();
  let score = 0;
  let endSummary = null;
  let endScore = 0;
  const api = {
    getSize: () => ({ width: 360, height: 520 }),
    getContainer: () => null,
    getEquipped: () => ({ petId: "astro-pup", shipPaintId: "paint-cobalt" }),
    getSprite: () => null,
    setScore: (s) => { score = s; },
    endRun: (s, msg) => {
      endScore = s;
      endSummary = msg;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.5, y: 10, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  // Verify each of the 3 bigger arenas loads & has a clear forward spawn lane for player
  for (const sc of derbySpec.scenarios) {
    const aInst = derbySpec.create(ctx, api, { scenarioId: sc.id });
    aInst.init();
    const mst = aInst.getDebugState();
    assert.equal(mst.mapId, sc.id);
    assert(mst.arenaRx >= 56, `Arena ${sc.id} should be ~55% bigger (rx=${mst.arenaRx})`);
    // Driving straight forward for 1.5s from spawn should not hit any pillar
    aInst.onKeyDown("ArrowUp");
    for (let s = 0; s < 30; s++) aInst.update(0.03);
    aInst.onKeyUp("ArrowUp");
    assert(aInst.getDebugState().armor === 100, `Player spawn path on ${sc.id} must be clear of pillars`);
    aInst.draw(ctx, 360, 520);
    aInst.destroy();
  }

  const inst = derbySpec.create(ctx, api, { scenarioId: "thunder-bowl" });
  inst.init();
  const dbg = inst.getDebugState();
  assert.equal(dbg.carCount, 5);
  assert.equal(dbg.mapId, "thunder-bowl");

  // Verify 2D OBB SAT detects angled overlap & resolves rotational + linear impulse
  const { testObbVsObb, resolveObbImpulse, applyZoneImpact, deformZoneVertices, getBowlElevation, getCars } = inst._physicsDebug;
  const bowlFlat = getBowlElevation(0, 0);
  const bowlRim = getBowlElevation(dbg.arenaRx * 0.9, 0);
  const bowlEdge = getBowlElevation(dbg.arenaRx - 1.1, 0);
  assert.equal(bowlFlat.y, 0);
  assert(bowlRim.y > 0.5 && bowlRim.slopeAng > 0.5, "Outer quarter-pipe rim must slope up smoothly");
  assert(bowlEdge.slopeAng > 1.2 && bowlEdge.y >= 4.2, `Quarter-pipe wall edge should steepen smoothly (~75 deg bank, ang=${bowlEdge.slopeAng.toFixed(2)}, y=${bowlEdge.y.toFixed(1)})`);

  const carList = getCars();
  const a = carList[0];
  const b = carList[1];
  a.x = 0; a.z = 0; a.yaw = 0; a.vx = 0; a.vz = -18; a.omega = 0;
  b.x = 0.8; b.z = -2.8; b.yaw = Math.PI * 0.5; b.vx = 0; b.vz = 0; b.omega = 0;
  const hit = testObbVsObb(a, b);
  assert(hit && hit.overlap > 0, "OBB SAT must detect front-corner overlap on perpendicular cars");
  const mag = resolveObbImpulse(a, b, hit);
  assert(mag > 10, `Expected high relative normal velocity, got ${mag}`);
  assert(Math.hypot(b.vx, b.vz) > 1, "Target car must receive impulse velocity");
  assert(Math.abs(a.omega) + Math.abs(b.omega) > 0.01, "Offset OBB impact must induce angular torque spin");

  // Chunk 2: Verify quantized vertex crumple displacement, bitmask detachment & spring suspension
  const restVerts = new Float32Array([-0.8, 0.2, -0.5, 0.8, 0.2, -0.5]);
  const outVerts = new Float32Array(restVerts);
  deformZoneVertices(restVerts, outVerts, "front", 5);
  assert(outVerts[2] > restVerts[2], "Front crush zone must displace negative-Z bumper vertices inward");

  assert.equal(b.attachedMask, 127);
  applyZoneImpact(b, b.x - 1.0, b.z, 25, -5, 0, 1.0);
  applyZoneImpact(b, b.x - 1.0, b.z, 25, -5, 0, 1.0);
  assert(b.armor < 100, "Heavy impacts must lower zone armor");
  assert(b.attachedMask < 127, `Heavy side hit must detach panel bit from bitmask (got ${b.attachedMask})`);

  // Verify front impacts break & switch off headlights
  assert.equal(b.headlightsState[0], true);
  assert.equal(b.headlightsState[1], true);
  const bAx = { fx: Math.sin(b.yaw), fz: -Math.cos(b.yaw) };
  applyZoneImpact(b, b.x + bAx.fx * 1.5, b.z + bAx.fz * 1.5, 25, 0, 0, 1.0);
  applyZoneImpact(b, b.x + bAx.fx * 1.5, b.z + bAx.fz * 1.5, 25, 0, 0, 1.0);
  assert.equal(b.headlightsState.some((on) => !on), true, "Front bumper trauma must turn broken headlights off");

  // Verify Space jump, 'b' key Boost, ramp airborne, suspension bounce & rollover ground recovery
  a.x = 0; a.z = 0; a.y = 0; a.vy = 0;
  inst.onKeyDown(" ");
  inst.update(0.03);
  inst.onKeyUp(" ");
  assert(inst.getDebugState().y > 0.1, "Pressing Space must launch player car jump");

  a.x = -26; a.z = 2; a.y = 0; a.vy = 0; a.roll = 0; a.vRoll = 0; a.vx = 18; a.vz = 0; a.yaw = Math.PI * 0.5;
  inst.onKeyDown("ArrowRight");
  inst.onKeyDown("ArrowUp");
  inst.onKeyDown("b");
  let sawBoost = false;
  for (let i = 0; i < 45; i++) {
    inst.update(0.03);
    if (inst.getDebugState().isBoosting) sawBoost = true;
  }
  inst.onKeyUp("b");
  inst.onKeyUp("ArrowRight");
  inst.onKeyUp("ArrowUp");
  assert(sawBoost, "Pressing 'b' key must activate BOOST");
  assert(inst.getDebugState().y >= 0, "Car must settle cleanly on or above arena floor after jump/rollover");
  assert(inst.getDebugState().nitro < 100, "Holding Boost must consume gauge");

  // Chunk 3: Attacker ram advantage, durable armor, softer bots, wall-driving & unstuck AI
  const ramInst = derbySpec.create(ctx, api, { scenarioId: "thunder-bowl" });
  ramInst.init();
  const rCars = ramInst._physicsDebug.getCars();
  const rp = rCars[0];
  const rVictim = rCars[1];
  rp.x = 0; rp.z = 0; rp.yaw = 0; rp.vx = 0; rp.vz = -20;
  rVictim.x = 0; rVictim.z = -3.0; rVictim.yaw = Math.PI * 0.5; rVictim.vx = 0; rVictim.vz = 0;
  ramInst.update(0.03);
  const playerSelfLoss = 100 - rp.armor;
  const victimLoss = 100 - rVictim.armor;
  assert(rp.armor >= 95, `Front-ramming player should take minimal self-damage (armor=${rp.armor})`);
  assert(victimLoss > playerSelfLoss * 3, `Side-hit target should take far more damage than attacker (${victimLoss.toFixed(1)} vs ${playerSelfLoss.toFixed(1)})`);
  assert(victimLoss >= 14, `Enemy bots shouldn't be too spongy when smashed cleanly (loss=${victimLoss.toFixed(1)})`);

  // Verify two AI bots wedged head-to-head trigger reverse recovery instead of staying stuck
  const botA = rCars[2];
  const botB = rCars[3];
  botA.x = -8; botA.z = 8; botA.yaw = Math.PI * 0.5; botA.vx = 1.0; botA.vz = 0;
  botB.x = -5.5; botB.z = 8; botB.yaw = -Math.PI * 0.5; botB.vx = -1.0; botB.vz = 0;
  ramInst.update(0.03);
  assert(botA.aiReverseTimer > 0 || botB.aiReverseTimer > 0, "Wedged AI bots must immediately trigger reverse + retarget");

  // Verify outer bowl keeps traction & mobile chase-cam thumbstick reverses when pulled down or tapping REV button
  rp.x = ramInst.getDebugState().arenaRx - 2.0; rp.z = 0; rp.y = bowlEdge.y; rp.vx = 0; rp.vz = 18; rp.vy = 0;
  ramInst.update(0.03);
  assert(rp.onWall && rp.y >= 2.0, `Fast car on outer banked wall must ride elevated bowl with traction (onWall=${rp.onWall}, y=${rp.y})`);

  // Permissive pillar/wall glance deflection prevents nose pinning/staring at obstacles
  rp.x = -22; rp.z = -10.2; rp.y = 0; rp.vx = 0; rp.vz = -14; rp.yaw = 0.15; rp.omega = 0;
  ramInst.update(0.03);
  assert(Math.abs(rp.omega) > 0.2, `Hitting pillar slightly angled should glance nose smoothly around obstacle (omega=${rp.omega.toFixed(2)})`);

  rp.x = 0; rp.z = 0; rp.y = 0; rp.vx = 0; rp.vz = 0; rp.yaw = 0;
  ramInst.onPointerDown(78, 490, 9); // Pull down on left thumb circle -> reverse (+Z when yaw=0)
  for (let i = 0; i < 12; i++) ramInst.update(0.03);
  ramInst.onPointerUp(78, 490, 9);
  assert(rp.vz > 1.5, `Pulling thumbstick DOWN in chase cam must drive in reverse (vz=${rp.vz.toFixed(1)})`);

  rp.vx = 0; rp.vz = 0; rp.yaw = 0;
  ramInst.onPointerDown(300, 480, 10); // Hold bottom-right REV button
  for (let i = 0; i < 12; i++) ramInst.update(0.03);
  ramInst.onPointerUp(300, 480, 10);
  assert(rp.vz > 1.5, `Holding bottom-right REV button must reverse smoothly (vz=${rp.vz.toFixed(1)})`);

  for (let t = 0; t < 140; t++) ramInst.update(0.03); // ~4.2s into brawl
  const playerChasers = rCars.slice(1).filter((bot) => !bot.wrecked && bot.aiTargetId === 0).length;
  assert(playerChasers <= 1, `Expected <= 1 bot focusing player in free-for-all AI, got ${playerChasers}`);
  ramInst.destroy();

  const { getPickups } = inst._physicsDebug;
  assert(Math.hypot(b.vx, b.vz) > 0.1 || !b.wrecked, "AI derby bots must drive autonomously");
  a.armor = 15;
  for (let i = 0; i < 6; i++) inst.update(0.05);
  assert(inst.getDebugState().particleCount > 0, "Low HP car must emit continuous smoke/fire particles");

  // Collect wrench pickup
  const pks = getPickups();
  if (pks.length > 0) {
    a.x = pks[0].x;
    a.z = pks[0].z;
    inst.update(0.02);
    assert(a.armor >= 40 || a.nitro > 0, "Driving over arena pickup should trigger reward");
  }

  // Knockout remaining bots -> Last Pet Standing win condition
  for (let k = 1; k < carList.length; k++) {
    carList[k].armor = 5;
    applyZoneImpact(carList[k], carList[k].x, carList[k].z - 1.5, 25, 0, -5, 1.5, a);
  }
  inst.draw(ctx, 360, 520);
  inst.destroy();
  assert(endSummary && endSummary.includes("Last Pet Standing"), `Expected Last Pet Standing summary, got: ${endSummary}`);
  assert(endScore >= 500, `Expected KO + survival victory score >= 500, got ${endScore}`);
});

test("Alien Swarm gates in Test Lab, moves via thumb joystick, auto-shoots, drops weapons & scales past 60s", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;
  const allGames = lab.getGames();
  const bonusGames = lab.getGames({ excludeLabOnly: true });
  const swarmSpec = allGames.find((g) => g.id === "alien-swarm");

  assert(swarmSpec, "alien-swarm must be registered in MiniGameLab");
  assert.equal(swarmSpec.labOnly, true, "alien-swarm must stay gated inside Parent Test Lab");
  assert(!bonusGames.some((g) => g.id === "alien-swarm"), "alien-swarm must be excluded from bonus rotation");
  for (let i = 0; i < 30; i++) {
    assert.notEqual(lab.pickRandomGame().id, "alien-swarm", "pickRandomGame must skip labOnly alien-swarm");
  }

  let endSummary = null;
  let endScore = 0;
  const ctx = makeMockCanvasCtx();
  const api = {
    getSize: () => ({ width: 380, height: 540 }),
    getEquipped: () => ({ pet: "pet-astro-pup" }),
    getSprite: () => null,
    setScore(s) {
      endScore = s;
    },
    endRun: (s, summary) => {
      endScore = s;
      endSummary = summary;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.4, y: 12, r: 1, speed: 0.2, alpha: 0.8 }]
  };

  const inst = swarmSpec.create(ctx, api);
  inst.init();
  const s0 = inst.getTestState();
  assert.equal(s0.weaponId, "blaster");
  assert(s0.alienCount >= 3, "Initial wave should spawn scouts immediately");

  // Single-thumb joystick movement (move right and up)
  const joyDefX = Math.max(66, Math.min(92, 380 * 0.22));
  const joyDefY = Math.max(120, 540 - 78);
  inst.onPointerDown(joyDefX, joyDefY);
  inst.onPointerMove(joyDefX + 42, joyDefY - 12);
  for (let i = 0; i < 20; i++) inst.update(0.03);
  inst.onPointerUp();
  const sMoved = inst.getTestState();
  assert(sMoved.playerX > s0.playerX + 40, `Joystick should move player east (${s0.playerX} -> ${sMoved.playerX})`);
  assert(sMoved.playerY < s0.playerY - 10, `Joystick should move player north (${s0.playerY} -> ${sMoved.playerY})`);

  // Auto-shoot kills enemies without pressing any fire key or button
  for (let i = 0; i < 180; i++) {
    inst.update(0.04);
  }
  const sCombat = inst.getTestState();
  assert(sCombat.kills >= 1, `Auto-shooter should kill encroaching aliens automatically (kills=${sCombat.kills})`);
  assert(sCombat.score > 0, `Auto-combat kills should increment score (score=${sCombat.score})`);

  // Every drop weapon swaps cleanly AND actively fires/kills enemies (regression guard for Plasma Cannon!)
  for (const wId of ["rapid-blaster", "laser", "dual-laser", "triple-spread", "lightning-chain", "plasma-nova"]) {
    inst._testDropWeapon(wId);
    assert.equal(inst.getTestState().weaponId, wId);
    const killsBefore = inst.getTestState().kills;
    for (let f = 0; f < 90 && !endSummary; f++) inst.update(0.04);
    assert(inst.getTestState().kills > killsBefore, `Weapon ${wId} must actively fire & kill aliens (before=${killsBefore}, after=${inst.getTestState().kills})`);
  }
  inst._testDropWeapon("plasma-nova");
  inst._testDropWeapon("plasma-nova");
  assert(inst.getTestState().weaponTier >= 2, "Duplicate pickup must level up Plasma weapon tier");
  inst._testDropWeapon("laser");
  assert.equal(inst.getTestState().weaponId, "laser", "Different pickup must swap weapon");
  assert.equal(inst.getTestState().weaponTier, 1, "Different weapon pickup must reset weaponTier back down to 1");

  // Draw HUD, arena, beams, and joystick cleanly without errors
  inst.draw(ctx);

  // Exponential scaling check: compare t<10s vs t>=60s threat & spawn interval
  const earlyInterval = s0.spawnInterval;
  const earlyThreat = s0.threatMultiplier;
  for (let i = 0; i < 1200 && !endSummary; i++) {
    inst.onKeyDown(i % 60 < 30 ? "ArrowRight" : "ArrowLeft");
    inst.update(0.055);
    inst.onKeyUp("ArrowRight");
    inst.onKeyUp("ArrowLeft");
  }
  const late = inst.getTestState();
  assert(late.elapsed >= 60 || endSummary, "Simulation should reach >= 60s or overwhelm player");
  if (late.elapsed >= 60) {
    assert(late.threatMultiplier > earlyThreat * 6, `Threat past 60s should scale exponentially (${earlyThreat} -> ${late.threatMultiplier})`);
    assert(late.spawnInterval < earlyInterval * 0.25, `Spawn interval past 60s should tighten dramatically (${earlyInterval} -> ${late.spawnInterval})`);
  }
  inst.draw(ctx);
});

test("Gate Blitz enforces Test Lab gating, compact deterministic text levels, 5 enemy types, Level Builder & full clear", () => {
  const sandbox = loadMiniGamesSandbox();
  const lab = sandbox.window.MiniGameLab;
  const Levels = sandbox.window.GATE_BLITZ_LEVELS;
  const blitzSpec = lab.getGames().find((g) => g.id === "gate-blitz");

  assert(blitzSpec, "gate-blitz must be registered in MiniGameLab");
  assert.equal(blitzSpec.labOnly, true, "gate-blitz must remain gated inside Parent Test Lab");
  assert(!lab.getGames({ excludeLabOnly: true }).some((g) => g.id === "gate-blitz"));
  assert.equal(Object.keys(Levels.ENEMY_TYPES).length, 5, "Gate Blitz must provide 5 distinct enemy types");

  // Compact text parser + serializer roundtrip & local custom persistence
  const builtins = Levels.getBuiltinLevels();
  assert(builtins.length >= 3, "At least 3 deterministic built-in levels should exist");
  for (const lv of builtins) {
    const txt = Levels.serializeLevelText(lv);
    assert(txt.length < 1000, `Level ${lv.id} text should stay compact (<1KB), got ${txt.length} bytes`);
    const reparsed = Levels.parseLevelText(txt);
    assert.equal(reparsed.id, lv.id);
    assert.equal(reparsed.seed, lv.seed);
    assert.equal(reparsed.events.length, lv.events.length);
  }

  // Deterministic PRNG produces identical sequence for equal seeds
  const rA = Levels.createSeededRng(101);
  const rB = Levels.createSeededRng(101);
  for (let i = 0; i < 8; i++) assert.equal(rA(), rB());

  // Custom level save/load + Level Builder DOM controls (gates, sub, boxes, weapons, enemies, HP checkpoints, export)
  assert(Levels.PROP_CATALOG.length >= 6, "Gate Blitz should offer 6 roadblock scenery prop types");
  const customTxt = [
    "# LEVEL: test-builder-lvl | Builder Test | 🛠️ | seed=777 | Mini clear test",
    "@0.0  GATE   C  x2",
    "@0.4  BOX    C  hp=10  prop=bus  drop=weapon:twin-pulse",
    "@0.8  HP     mult=1.5",
    "@1.0  WAVE   grunt  C  n=2  hp=6"
  ].join("\n");
  const parsedCustom = Levels.parseLevelText(customTxt);
  assert.equal(parsedCustom.events[1].prop, "bus", "BOX prop=bus should parse and preserve scenery type");
  Levels.saveCustomLevel(parsedCustom);
  const loaded = Levels.loadCustomLevels();
  assert(loaded.some((c) => c.id === "test-builder-lvl"), "Custom level should save/reload from localStorage");
  const est = Levels.estimateLevelStats(parsedCustom);
  assert.equal(est.enemyCount, 2);
  assert.equal(est.peakHpMult, 1.5);

  // Test interactive Level Builder UI overlay inside container
  const stageContainer = sandbox.document.createElement("div");
  sandbox.document.body.appendChild(stageContainer);
  let endMeta = null;
  let endScore = 0;
  const ctx = makeMockCanvasCtx();
  const builderApi = {
    getSize: () => ({ width: 380, height: 540 }),
    getContainer: () => stageContainer,
    getLaunchOpts: () => ({ scenarioId: "builder" }),
    getEquipped: () => ({ pet: "pet-astro-pup" }),
    getSprite: () => null,
    setScore(s) { endScore = s; },
    endRun: (s, _msg, meta) => {
      endScore = s;
      endMeta = meta;
    },
    sound: sandbox.window.SoundFX,
    drawStarfield() {},
    createStars: () => [{ x: 0.4, y: 12, r: 1, speed: 0.2, alpha: 0.8 }]
  };
  const bInst = blitzSpec.create(ctx, builderApi);
  bInst.init();
  assert.equal(bInst.getDebugState().mode, "builder", "Builder scenario should open visual tap-on-bridge builder");
  assert.equal(bInst.getDebugState().builderEventCount, 0, "Builder should start with a blank mission bridge");
  const overlay = stageContainer.children[0];
  assert(overlay && overlay.innerHTML.includes("gb-playtest-btn"), "Builder HUD should include Playtest button");
  assert(overlay.innerHTML.includes("gb-restart-builder-btn"), "Builder HUD should include Reset button");
  assert(overlay.innerHTML.includes("gb-time-scrubber"), "Builder HUD should include timeline scrubber");
  assert(overlay.innerHTML.includes("gb-io-toggle-btn"), "Builder HUD should include Save/Load/Text button");

  // Dragging vertically scrolls timeline cleanly; tapping empty bridge opens step-by-step wizard
  bInst.onPointerDown(190, 220);
  bInst.onPointerMove(190, 368);
  bInst.onPointerUp(190, 368);
  assert(bInst.getDebugState().builderScrollTime >= 1.5, `Vertical drag should scroll mission timeline (${bInst.getDebugState().builderScrollTime})`);

  bInst.onPointerDown(85, 280);
  bInst.onPointerUp(85, 280);
  assert.equal(bInst.getDebugState().hasWizardOpen, true, "Tapping empty bridge lane should open placement wizard");
  const wizHtml = bInst._testInspectWizardHtml();
  assert(wizHtml.includes("gb-pick-math"), "Wizard step 1 should include Math Barrier choice");
  assert(wizHtml.includes("gb-pick-scenery"), "Wizard step 1 should include Scenery Barrier choice");
  assert(wizHtml.includes("gb-pick-bonus"), "Wizard step 1 should include Gun/Army Bonus choice");
  assert(wizHtml.includes("gb-pick-enemy"), "Wizard step 1 should include Enemy Wave choice");
  assert(wizHtml.includes("gb-pick-hp"), "Wizard step 1 should include HP Checkpoint choice");
  bInst.draw(ctx);
  bInst.destroy();

  // Autosaved unsaved draft persists across Builder reopen AND Playtest ends show in-place Playtest Again / Back to Editor without erasing draft
  Levels.saveBuilderDraft(parsedCustom);
  const bReopen = blitzSpec.create(ctx, builderApi);
  bReopen.init();
  assert.equal(bReopen.getDebugState().builderEventCount, parsedCustom.events.length, "Reopening builder must restore autosaved draft level");
  bReopen.startCustomLevel(parsedCustom);
  for (let i = 0; i < 500 && !bReopen.getDebugState().over; i++) bReopen.update(0.04);
  const ptWizHtml = bReopen._testInspectWizardHtml();
  assert(ptWizHtml.includes("gb-pt-again-btn"), "Playtest end should offer Playtest Again button");
  assert(ptWizHtml.includes("gb-pt-editor-btn"), "Playtest end should offer Back to Editor button");
  assert.equal(Levels.loadBuilderDraft().events.length, parsedCustom.events.length, "Autosaved draft must stay intact after Playtest ends");
  bReopen.destroy();
  Levels.clearBuilderDraft();

  // Play through deterministic custom level from start to victory
  endMeta = null;
  endScore = 0;
  const playApi = {
    ...builderApi,
    getLaunchOpts: () => ({ customLevel: parsedCustom })
  };
  const pInst = blitzSpec.create(ctx, playApi);
  pInst.init();
  const sStart = pInst.getDebugState();
  assert.equal(sStart.squad, 1);

  // Move left/right cleanly with keyboard & relative touch drag anywhere on screen
  pInst.onKeyDown("ArrowLeft");
  pInst.update(0.05);
  pInst.onKeyUp("ArrowLeft");
  const afterKeyLeft = pInst.getDebugState().playerX;
  assert(afterKeyLeft < sStart.playerX, "ArrowLeft should slide character left");

  // Touching down on far-right side must NOT jump toward finger; dragging left moves left, dragging right moves right
  pInst.onPointerDown(330, 400);
  for (let i = 0; i < 6; i++) pInst.update(0.03);
  assert.equal(pInst.getDebugState().playerX, afterKeyLeft, "Touching down without dragging must not pull player toward finger");
  pInst.onPointerMove(290, 400);
  assert(pInst.getDebugState().playerX < afterKeyLeft - 30, "Dragging finger left while on right side must move character left");
  const afterDragLeft = pInst.getDebugState().playerX;
  pInst.onPointerMove(344, 400);
  assert(pInst.getDebugState().playerX > afterDragLeft + 40, "Dragging finger right must slide character right");
  pInst.onPointerUp();
  pInst.onKeyDown("ArrowRight");
  for (let i = 0; i < 6 && pInst.getDebugState().playerX < 185; i++) pInst.update(0.03);
  pInst.onKeyUp("ArrowRight");

  // Hold center lane to collect x2 gate, crack weapon box, upgrade weapon, and clear final wave
  for (let i = 0; i < 500 && !endMeta; i++) {
    pInst.update(0.04);
  }
  pInst.draw(ctx);
  const sDone = pInst.getDebugState();
  assert(sDone.squad >= 2, `Stepping into x2 gate should boost squad (${sDone.squad})`);
  assert.equal(sDone.weaponId, "twin-pulse", "Cracking weapon box should equip Twin Pulse");
  assert(sDone.hpMult >= 1.5, `HP checkpoint should scale enemy HP (${sDone.hpMult})`);
  assert(endMeta && endMeta.completed === true, `Deterministic test level should be cleanly beatable (score=${endScore})`);
});
