// Main application logic for Math Galaxy Quest

(function () {
  const OPS_ORDER = ["addition", "subtraction", "multiplication", "division"];
  const APP_VERSION = "v1.9.22";
  const PARENT_TESTLAB_PIN_B64 = "MTIzNA==";
  const ARCADE_PASS_COST = 50;
  let missionsSinceVarietyNudge = 2;
  let suggestedVarietyOp = null;
  let testLabUnlocked = false;
  let autoLaunchBonusPending = false;
  let autoLaunchTimerId = null;
  let swUpdatePending = false;

  function getLocalDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getYesterdayDateKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateKey(d);
  }

  function getPilotRank(totalCorrect) {
    const ranks = window.GAME_REWARDS.pilotRanks || [];
    let current = ranks[0] || { id: "rank-cadet", minCorrect: 0, title: "Space Cadet", icon: "🛰️", color: "#94a3b8" };
    let next = null;
    for (let i = 0; i < ranks.length; i++) {
      if ((totalCorrect || 0) >= ranks[i].minCorrect) {
        current = ranks[i];
        next = ranks[i + 1] || null;
      }
    }
    return { current, next };
  }

  function syncEarnedBadges(kidObj) {
    const k = kidObj || state;
    if (!k) return [];
    const earned = new Set(Array.isArray(k.earnedBadges) ? k.earnedBadges : []);
    if ((k.totalCorrect || 0) >= 5) earned.add("badge-first-flight");
    if ((k.bestStreak || 0) >= 10) earned.add("badge-streak-10");
    if ((k.dailyStreak || 0) >= 3) earned.add("badge-daily-3");
    if ((k.bossWins || 0) >= 1) earned.add("badge-boss-slayer");
    if ((k.totalCorrect || 0) >= 50) earned.add("badge-star-50");
    if ((k.totalCorrect || 0) >= 150) earned.add("badge-star-150");
    if ((k.petTreatsGiven || 0) >= 5) earned.add("badge-pet-pal");
    k.earnedBadges = Array.from(earned);
    return k.earnedBadges;
  }

  function checkAndAwardDailyBonus() {
    const today = getLocalDateKey(new Date());
    if (state.lastDailyBonusDate === today) return null;
    const yesterday = getYesterdayDateKey();
    state.dailyStreak = state.lastDailyBonusDate === yesterday ? (state.dailyStreak || 0) + 1 : 1;
    state.lastDailyBonusDate = today;
    const bonusCoins = 15 + Math.min(10, Math.max(0, (state.dailyStreak - 1) * 2));
    state.coins += bonusCoins;
    syncEarnedBadges(state);
    return { bonusCoins, dailyStreak: state.dailyStreak };
  }

  let root = window.GameStorage.loadRoot();
  let state = root.kids[root.activeKidId];
  window.SoundFX.setMuted(root.muted);

  let selectedOp = "addition";
  let selectedTableOp = "addition";
  let selectedTableSubId = window.MATH_LESSONS.addition.subLessons[0].id;
  let activeCustomTab = "ship";
  let activeShipCategory = "shipId";
  let activePetCategory = "petId";
  let activeShopCategory = "all";
  let hangarPreview = null;

  // Active mission state
  let mission = null;
  let bonusPassAvailable = false;
  let timerInterval = null;
  let asteroidInterval = null;
  let bossInterval = null;

  const BOSS_NAMES = ["Meteor Crab", "Laser Cyclops", "Void Kraken", "Cyber Mech", "Galaxy Overlord"];

  function syncAppViewportVars() {
    const rootStyle = document.documentElement && document.documentElement.style;
    if (!rootStyle || typeof rootStyle.setProperty !== "function") return;
    const vv = window.visualViewport;
    const visibleH = vv && vv.height ? Math.round(vv.height) : window.innerHeight;
    const offsetTop = vv && vv.offsetTop ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    if (visibleH && Number.isFinite(visibleH)) {
      rootStyle.setProperty("--app-vh", `${visibleH}px`);
    }
    rootStyle.setProperty("--app-vtop", `${Number.isFinite(offsetTop) ? offsetTop : 0}px`);
  }

  // ---------- Helpers ----------
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getLesson(opKey) {
    return window.MATH_LESSONS[opKey];
  }

  function getSubLesson(opKey, subId) {
    const op = getLesson(opKey);
    return op.subLessons.find((s) => s.id === subId) || op.subLessons[0];
  }

  const MASTERY_MAX = 50;
  const MASTERY_CORRECT_BASE = 12;
  const MASTERY_FAST_BONUS = 8; // under 3.0s -> +20 total
  const MASTERY_WRONG_PENALTY = 10;

  function getProblemMasteryPoints(problemId) {
    const stat = state.questionStats[problemId];
    return stat && typeof stat.masteryPoints === "number" ? stat.masteryPoints : 0;
  }

  function isProblemMastered(problemId) {
    return getProblemMasteryPoints(problemId) >= MASTERY_MAX;
  }

  function getSubLessonMasteryCount(subLesson) {
    return subLesson.problems.filter((p) => isProblemMastered(p.id)).length;
  }

  function isSubLessonMastered(subLesson) {
    return getSubLessonMasteryCount(subLesson) >= subLesson.masteryTarget;
  }

  function getAllUnlockMilestones() {
    const shipNodes = window.GAME_REWARDS.ships.map((s) => ({
      kind: "ship",
      ...s
    }));
    const petNodes = window.GAME_REWARDS.pets.map((p) => ({
      kind: "pet",
      ...p
    }));
    return [...shipNodes, ...petNodes].sort((a, b) => a.unlockAt - b.unlockAt);
  }

  function getNextMilestone() {
    return getAllUnlockMilestones().find((m) => state.totalCorrect < m.unlockAt) || null;
  }

  function isMilestoneUnlocked(item) {
    return state.totalCorrect >= item.unlockAt;
  }

  function getProblemBestTimeLabel(problem) {
    const stat = state.questionStats[problem.id];
    if (stat && typeof stat.bestTimeSec === "number") {
      return `${stat.bestTimeSec.toFixed(1)}s`;
    }
    return problem.bestTime || "N/A";
  }

  function claimEligibleBattlePassTiers() {
    const newlyClaimed = [];
    window.GAME_REWARDS.battlePass.forEach((tier) => {
      if (state.totalCorrect >= tier.unlockAt) {
        if (tier.kind === "item" && !state.unlockedItems.includes(tier.id)) {
          state.unlockedItems.push(tier.id);
        }
        if (!state.claimedPassTiers.includes(tier.tier)) {
          state.claimedPassTiers.push(tier.tier);
          if (tier.coins) {
            state.coins += tier.coins;
          }
          if (tier.kind === "ship") {
            state.equipped.shipId = tier.id;
          }
          if (tier.kind === "pet") {
            state.equipped.petId = tier.id;
          }
          newlyClaimed.push(tier);
        }
      }
    });
    return newlyClaimed;
  }

  function saveState() {
    root.kids[root.activeKidId] = state;
    window.GameStorage.saveRoot(root);
  }

  function getActiveTabName() {
    const activePanel = document.querySelector(".tab-panel.active");
    return activePanel ? activePanel.id.replace("tab-", "") : "play";
  }

  function isOnMainPlayHome() {
    return (
      getActiveTabName() === "play" &&
      !mission &&
      !(window.MiniGameLab && window.MiniGameLab.isPlaying()) &&
      !$("mission-select-view").classList.contains("hidden") &&
      $("egg-hatch-modal").classList.contains("hidden")
    );
  }

  function enterMiniGameStage(spec) {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    syncAppViewportVars();
    document.documentElement.classList.add("in-mission-lock");
    document.body.classList.add("in-minigame");
    document.body.classList.toggle("in-tilt-game", Boolean(spec && spec.supportsTilt));
    pushScreenHistory("arcade-lab-play");
    requestAnimationFrame(syncAppViewportVars);
    setTimeout(syncAppViewportVars, 120);
    setTimeout(syncAppViewportVars, 300);
    setTimeout(syncAppViewportVars, 550);
  }

  function leaveMiniGameStage(options) {
    const opts = options || {};
    document.documentElement.classList.remove("in-mission-lock");
    document.body.classList.remove("in-minigame");
    document.body.classList.remove("in-tilt-game");
    window.scrollTo(0, 0);
    syncAppViewportVars();
    if (!opts.skipHistory) pushScreenHistory("arcade-lab");
    flushSwUpdateNotice();
  }

  function initHistoryNavigation() {
    try {
      window.history.replaceState({ screen: "guard" }, "");
      window.history.pushState({ screen: "home" }, "");
    } catch (e) {
      // Ignore if browser restricts history API
    }
  }

  function pushScreenHistory(screenName) {
    try {
      const cur = window.history.state && window.history.state.screen;
      if (cur === "home" || !cur || cur === "guard") {
        window.history.pushState({ screen: screenName }, "");
      } else if (cur !== screenName) {
        window.history.replaceState({ screen: screenName }, "");
      }
    } catch (e) {
      // Ignore
    }
  }

  function ensureHomeHistory() {
    try {
      const cur = window.history.state && window.history.state.screen;
      if (!cur || cur === "guard") {
        window.history.pushState({ screen: "home" }, "");
      } else if (cur !== "home") {
        window.history.replaceState({ screen: "home" }, "");
      }
    } catch (e) {
      // Ignore
    }
  }

  function isSubLessonLocked(subId) {
    return Array.isArray(state.lockedSubLessons) && state.lockedSubLessons.includes(subId);
  }

  function toggleSubLessonLock(subId) {
    if (!Array.isArray(state.lockedSubLessons)) state.lockedSubLessons = [];
    const idx = state.lockedSubLessons.indexOf(subId);
    if (idx >= 0) {
      state.lockedSubLessons.splice(idx, 1);
    } else {
      state.lockedSubLessons.push(subId);
    }
    saveState();
  }

  function syncDefaultLockedSubLessons() {
    if (!Array.isArray(state.lockedSubLessons)) state.lockedSubLessons = [];
    if (!Array.isArray(state.seenDefaultLocks)) state.seenDefaultLocks = [];
    let changed = false;
    OPS_ORDER.forEach((opKey) => {
      const op = getLesson(opKey);
      op.subLessons.forEach((sub) => {
        if (sub.defaultLocked && !state.seenDefaultLocks.includes(sub.id)) {
          state.seenDefaultLocks.push(sub.id);
          if (!state.lockedSubLessons.includes(sub.id)) {
            state.lockedSubLessons.push(sub.id);
          }
          changed = true;
        }
      });
    });
    return changed;
  }

  function hasUnlockedSubLesson(opKey) {
    const op = getLesson(opKey);
    return op.subLessons.some((sub) => !isSubLessonLocked(sub.id));
  }

  function switchKid(kidId) {
    if (!root.kids[kidId]) return;
    if (mission) exitMissionToMenu({ skipHistory: true });
    if (window.MiniGameLab && window.MiniGameLab.isPlaying()) {
      window.MiniGameLab.exitToLab({ skipHistory: true });
    }
    root.activeKidId = kidId;
    state = root.kids[kidId];
    syncDefaultLockedSubLessons();
    claimEligibleBattlePassTiers();
    saveState();
    renderTopBar();
    switchTab(getActiveTabName(), { skipHistory: true });
  }

  // ---------- Header & Navigation ----------
  function renderTopBar() {
    $("active-kid-label").textContent = state.pilotName;
    $("coins-count").textContent = state.coins;
    $("solved-count").textContent = state.totalCorrect;
    $("mute-btn").textContent = root.muted ? "🔇" : "🔊";

    const rankPill = $("active-rank-pill");
    if (rankPill) {
      const { current } = getPilotRank(state.totalCorrect);
      rankPill.textContent = `${current.icon} ${current.title}`;
      rankPill.style.borderColor = current.color;
    }

    const dailyPill = $("daily-bonus-pill");
    if (dailyPill) {
      const today = getLocalDateKey(new Date());
      const claimedToday = state.lastDailyBonusDate === today;
      dailyPill.classList.toggle("done", claimedToday);
      dailyPill.classList.toggle("ready", !claimedToday);
      dailyPill.textContent = claimedToday
        ? `🔥 ${Math.max(1, state.dailyStreak || 1)}d Streak ✓`
        : "☀️ Daily Bonus!";
    }

    if ($("help-app-version")) $("help-app-version").textContent = APP_VERSION;
  }

  function switchTab(tabName, options) {
    const opts = options || {};
    let nextTab = tabName;
    if (nextTab === "arcade-lab" && !testLabUnlocked) {
      nextTab = "tables";
    }
    if (nextTab !== "arcade-lab" && window.MiniGameLab && window.MiniGameLab.isPlaying()) {
      window.MiniGameLab.exitToLab({ skipHistory: true });
    }
    if (nextTab !== "tables" && nextTab !== "arcade-lab") {
      testLabUnlocked = false;
    }
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === nextTab);
    });
    const gearBtn = $("settings-tables-btn");
    if (gearBtn) gearBtn.classList.toggle("active", nextTab === "tables");

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${nextTab}`);
    });

    if (!opts.skipHistory) {
      if (nextTab === "play" && isOnMainPlayHome()) {
        ensureHomeHistory();
      } else if (nextTab !== "play") {
        pushScreenHistory(nextTab);
      }
    }

    if (nextTab === "play") renderPlayHome();
    if (nextTab === "hangar") renderHangar();
    else hangarPreview = null;
    if (nextTab === "arcade-lab" && window.MiniGameLab) {
      window.MiniGameLab.renderLabHome({
        getKidId: () => root.activeKidId,
        getEquipped: () => state.equipped,
        onStartPlay: enterMiniGameStage,
        onExitPlay: leaveMiniGameStage,
        onAwardCoins: null
      });
    }
    if (nextTab === "tables") {
      renderLessonTables();
      renderTestLabGate();
    }
    if (nextTab === "leaderboard") renderLeaderboard();
  }

  // ---------- Play Home / Mission Select & Battle Pass ----------
  function renderBattlePass() {
    $("home-ship-preview").innerHTML = window.SVGRenderer.renderShip(state.equipped);
    $("home-pet-preview").innerHTML = window.SVGRenderer.renderPet(state.equipped);

    const tiers = window.GAME_REWARDS.battlePass;
    const nextTier = tiers.find((t) => state.totalCorrect < t.unlockAt) || null;
    const claimedCount = tiers.filter((t) => state.totalCorrect >= t.unlockAt).length;

    if (!nextTier) {
      $("next-unlock-title").textContent = `Battle Pass (${tiers.length}/${tiers.length}) 🌟`;
      $("next-unlock-ratio").textContent = `${state.totalCorrect} ⭐`;
      $("next-unlock-sub").textContent = "All Battle Pass rewards unlocked!";
    } else {
      const remaining = nextTier.unlockAt - state.totalCorrect;
      const displayNextName =
        nextTier.kind === "pet"
          ? "Mystery Egg"
          : nextTier.kind === "ship"
          ? "Mystery Ship"
          : nextTier.name;
      $("next-unlock-title").textContent = `Next: ${displayNextName}`;
      $("next-unlock-ratio").textContent = `${state.totalCorrect}/${nextTier.unlockAt} ⭐`;
      $("next-unlock-sub").textContent = `${remaining} more ⭐ • Tier ${claimedCount + 1}/${tiers.length}`;
    }

    const track = $("battle-pass-track");
    track.innerHTML = "";
    let nextTierEl = null;

    tiers.forEach((tier, idx) => {
      const prevAt = idx === 0 ? 0 : tiers[idx - 1].unlockAt;
      const isClaimed = state.totalCorrect >= tier.unlockAt;
      const isNextUp = nextTier && nextTier.tier === tier.tier;

      let pct = 0;
      if (isClaimed) {
        pct = 100;
      } else if (state.totalCorrect > prevAt) {
        pct = Math.min(100, Math.round(((state.totalCorrect - prevAt) / Math.max(1, tier.unlockAt - prevAt)) * 100));
      }

      let previewHtml = `<span>${tier.icon}</span>`;
      let displayTitle = tier.name;
      let displaySubtitle = tier.subtitle;

      if (tier.kind === "ship") {
        if (isClaimed) {
          previewHtml = window.SVGRenderer.renderShip({ ...state.equipped, shipId: tier.id });
        } else {
          previewHtml = window.SVGRenderer.renderShipCrate(tier.id, false);
          displayTitle = "Mystery Ship";
          displaySubtitle = "Open crate to reveal!";
        }
      } else if (tier.kind === "pet") {
        if (isClaimed) {
          previewHtml = window.SVGRenderer.renderPet({ ...state.equipped, petId: tier.id });
        } else {
          previewHtml = window.SVGRenderer.renderEgg(tier.id, false);
          displayTitle = "Mystery Egg";
          displaySubtitle = "Hatch to reveal!";
        }
      }

      const card = document.createElement("div");
      card.className = `bp-tier bp-kind-${tier.kind} ${isClaimed ? "claimed" : ""} ${isNextUp ? "next-up" : ""}`;
      const sparkleLayer = !isClaimed
        ? `<span class="bp-sparkle sp-1" aria-hidden="true">✦</span>
           <span class="bp-sparkle sp-2" aria-hidden="true">✦</span>${
             isNextUp ? '<span class="bp-sparkle sp-3" aria-hidden="true">✦</span>' : ""
           }`
        : "";
      const hasPartialFill = !isClaimed && pct > 0 && pct < 100;
      card.innerHTML = `
        ${sparkleLayer}
        <div class="bp-tier-header">
          <span>TIER ${tier.tier}</span>
          <span>${tier.unlockAt} ⭐</span>
        </div>
        <div class="bp-preview">${previewHtml}</div>
        <div class="bp-name">${displayTitle}</div>
        <div class="bp-sub">${displaySubtitle}</div>
        <div class="bp-status-pill">${isClaimed ? (tier.kind === "pet" ? "Hatched ✓" : "Unlocked ✓") : isNextUp ? "✨ NEXT UP" : `${tier.unlockAt - state.totalCorrect} to go`}</div>
        <div class="bp-bar-wrap">
          <div class="bp-bar-fill ${hasPartialFill ? "has-progress" : ""}" style="width:${pct}%"></div>
        </div>
      `;

      if (isNextUp) nextTierEl = card;
      track.appendChild(card);
    });

    // Center/bring the next-up tier into view cleanly without jumping page vertically
    const scroller = $("battle-pass-scroll");
    if (nextTierEl && scroller) {
      const targetLeft = Math.max(0, nextTierEl.offsetLeft - 90);
      scroller.scrollLeft = targetLeft;
    }
  }

  function renderQuickPlayBanner() {
    const op = getLesson(selectedOp);
    $("quick-play-title").textContent = `Quick Play: ${op.label}`;
    $("quick-play-desc").textContent =
      `Random ${op.label.toLowerCase()} mix — adapts as you master facts.`;
  }

  function renderOperationSelect() {
    const sel = $("operation-select");
    if (sel) sel.value = selectedOp;
  }

  function renderSubLessons() {
    const op = getLesson(selectedOp);
    const masteredLessons = op.subLessons.filter(isSubLessonMastered).length;
    $("sublesson-heading").textContent = `${op.label} Sub-Lessons`;
    $("op-mastery-summary").textContent = `${masteredLessons} / ${op.subLessons.length} mastered`;

    const list = $("sublesson-list");
    list.innerHTML = "";

    op.subLessons.forEach((sub) => {
      const masteredFacts = getSubLessonMasteryCount(sub);
      const isMastered = isSubLessonMastered(sub);
      const masteredPct = Math.min(100, Math.round((masteredFacts / sub.masteryTarget) * 100));
      const totalPts = sub.problems.reduce((sum, p) => sum + getProblemMasteryPoints(p.id), 0);
      const practicingFacts = sub.problems.filter((p) => {
        const pts = getProblemMasteryPoints(p.id);
        return pts > 0 && pts < MASTERY_MAX;
      }).length;
      const partialPct = isMastered
        ? 100
        : Math.max(masteredPct, Math.min(100, Math.round((totalPts / (sub.masteryTarget * MASTERY_MAX)) * 100)));

      const statusLabel = isMastered
        ? "✓ Mastered!"
        : partialPct > 0
        ? `${masteredFacts}/${sub.masteryTarget} mastered • ${partialPct}%`
        : `0/${sub.masteryTarget} goal`;
      const subHint =
        !isMastered && practicingFacts > 0
          ? `${practicingFacts} fact${practicingFacts === 1 ? "" : "s"} in progress`
          : sub.description;

      const bossUnlocked = partialPct >= 50;
      const isLocked = isSubLessonLocked(sub.id);
      const lockIconSvg = isLocked
        ? `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V7A4 4 0 0 1 16 7V11"/><circle cx="12" cy="16" r="1.5" fill="#131938" stroke="none"/></svg>`
        : `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="11" width="13" height="10" rx="2.5"/><path d="M10 11V7A3.5 3.5 0 0 0 3 7V8.8"/></svg>`;

      const card = document.createElement("div");
      card.className = `sublesson-card ${isMastered ? "mastered" : ""} ${isLocked ? "excluded-quickplay" : ""}`;
      card.innerHTML = `
        <div>
          <div class="sub-top">
            <span class="lvl-pill">Level ${sub.level}</span>
            <div class="sub-top-right">
              <span class="mastery-pill">${statusLabel}</span>
              <button type="button" class="sub-lock-btn ${isLocked ? "is-locked" : ""}" title="${
        isLocked
          ? "Locked from random Quick Play modes (tap to include)"
          : "Included in random Quick Play modes (tap to lock out)"
      }" aria-label="${isLocked ? "Unlock for Quick Play" : "Lock from Quick Play"}">${lockIconSvg}</button>
            </div>
          </div>
          <h3>${escapeHtml(sub.title)}</h3>
          <p class="muted">${escapeHtml(subHint)}</p>
          ${isLocked ? '<span class="excluded-tag">🔒 Excluded from random Quick Play</span>' : ""}
        </div>
        <div>
          <div class="progress-track" style="margin-bottom:10px;" title="Green: fully mastered (50/50) • Blue: partial mastery points">
            <div class="progress-fill-partial" style="width:${partialPct}%"></div>
            <div class="progress-fill" style="width:${masteredPct}%"></div>
          </div>
          <div class="sub-actions">
            <button class="primary-btn start-btn">Launch ▶</button>
            <button class="chill-btn quick-sub-btn" title="Relaxed 5-question practice (no timer pressure!)">🌱 Quick 5</button>
            <button class="boss-btn" ${bossUnlocked ? "" : "disabled"} title="${
        bossUnlocked
          ? "Challenge the Sub-Lesson Boss!"
          : "Reach 50% progress in this lesson to unlock Boss Battle"
      }">${bossUnlocked ? "👾 Boss" : "🔒 Boss (50%)"}</button>
          </div>
        </div>
      `;

      card.querySelector(".sub-lock-btn").addEventListener("click", () => {
        window.SoundFX.click();
        toggleSubLessonLock(sub.id);
        renderSubLessons();
      });
      card.querySelector(".start-btn").addEventListener("click", () => {
        startMission(selectedOp, sub.id);
      });
      card.querySelector(".quick-sub-btn").addEventListener("click", () => {
        startMission(selectedOp, sub.id, { chillPractice: true, count: 5 });
      });
      card.querySelector(".boss-btn").addEventListener("click", () => {
        if (!bossUnlocked) return;
        startMission(selectedOp, sub.id, { bossBattle: true, subLevel: sub.level, count: 20 });
      });

      list.appendChild(card);
    });
  }

  function renderPlayHome() {
    renderBattlePass();
    renderOperationSelect();
    renderQuickPlayBanner();
    renderSubLessons();
  }

  // ---------- Active Mission Runner ----------
  function buildAdaptiveQueue(opKey, count) {
    const op = getLesson(opKey);
    const unlockedSubs = op.subLessons.filter((sub) => !isSubLessonLocked(sub.id));
    const sourceSubs = unlockedSubs.length > 0 ? unlockedSubs : [op.subLessons[0]];

    const allProblems = sourceSubs.flatMap((sub) =>
      sub.problems.map((p) => ({
        ...p,
        difficulty: p.difficulty || sub.level || 1,
        ruleHint: sub.ruleHint || p.ruleHint || ""
      }))
    );

    // Track completion ratio per difficulty level (1..12)
    const levelStats = {};
    for (let d = 1; d <= 12; d++) {
      const atLevel = allProblems.filter((p) => p.difficulty === d);
      const done = atLevel.filter((p) => isProblemMastered(p.id)).length;
      levelStats[d] = atLevel.length > 0 ? done / atLevel.length : 1;
    }

    // Easier problems have higher base weights; mastery points (0..50) smoothly reduce
    // frequency as a fact reaches 50/50. If a mastered fact gets missed, its points drop
    // below 50 so it re-enters the active practice pool above hard unstarted facts.
    const BASE_WEIGHTS = {
      1: 42, 2: 24, 3: 12, 4: 5, 5: 3, 6: 2, 7: 1.5, 8: 1,
      9: 1.2, 10: 1, 11: 1.2, 12: 1
    };

    const weightedPool = allProblems.map((p) => {
      const diff = p.difficulty;
      let weight = BASE_WEIGHTS[diff] || 4;
      const stat = state.questionStats[p.id];
      const pts = getProblemMasteryPoints(p.id);
      const mastered = pts >= MASTERY_MAX;

      if (mastered) {
        // Fully mastered (50/50): keep a low constant review probability
        weight = 0.5;
      } else {
        // Taper weight gently as mastery climbs from 0 toward 50,
        // while keeping partially mastered facts well above 0.5
        const masteryScale = 1 - (pts / MASTERY_MAX) * 0.6;
        weight *= masteryScale;

        // If previous difficulty tier is mostly mastered, boost this next tier
        if (diff > 1 && levelStats[diff - 1] >= 0.6) {
          weight *= 2.2;
        }
        // If missed recently or struggled previously, boost back above harder concepts
        if (stat && (stat.lastWrong || stat.wrong > stat.correct)) {
          weight *= 1.85;
        }
      }

      return { problem: p, weight: Math.max(0.25, weight) };
    });

    const picked = [];
    let available = [...weightedPool];

    while (picked.length < count) {
      if (available.length === 0) available = [...weightedPool];
      const totalWeight = available.reduce((acc, item) => acc + item.weight, 0);
      let roll = Math.random() * totalWeight;
      let chosenIdx = available.length - 1;
      for (let i = 0; i < available.length; i++) {
        roll -= available[i].weight;
        if (roll <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(available[chosenIdx].problem);
      available.splice(chosenIdx, 1);
    }

    return picked;
  }

  function buildQuestionQueue(subLesson, count) {
    // Prioritize unmastered or previously missed questions first, then shuffle cleanly
    const tagged = subLesson.problems.map((p) => ({
      ...p,
      ruleHint: subLesson.ruleHint || p.ruleHint || ""
    }));
    const unmastered = [];
    const mastered = [];
    tagged.forEach((p) => {
      if (isProblemMastered(p.id)) mastered.push(p);
      else unmastered.push(p);
    });

    const shuffle = (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const ordered = [...shuffle(unmastered), ...shuffle(mastered)];
    const queue = [];
    while (queue.length < count) {
      queue.push(...(queue.length === 0 ? ordered : shuffle(tagged)));
    }
    return queue.slice(0, count);
  }

  function getAsteroidTimeLimit(index, problem) {
    // Dynamic countdown: starts around 9.5s and speeds up to 3.8s across the 15-wave assault
    const baseSec = Math.max(3.8, 9.5 - index * 0.4);
    const diffBonus = (problem.difficulty || 1) >= 4 ? 1.2 : 0;
    return Number((baseSec + diffBonus).toFixed(1));
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) {
      const t = y;
      y = x % y;
      x = t;
    }
    return x || 1;
  }

  function generateDistractors(problem, count) {
    const ans = problem.a;

    // Fraction answer distractors (string "n/d" or whole-number string like "2" in div-fractions)
    if (typeof ans === "string" && (ans.includes("/") || String(problem.q).includes("/"))) {
      const candidates = new Set();
      if (ans.includes("/")) {
        const [nStr, dStr] = ans.split("/");
        const n = parseInt(nStr, 10);
        const d = parseInt(dStr, 10);
        if (n > 1) candidates.add(`${n - 1}/${d}`);
        candidates.add(`${n + 1}/${d}`);
        if (n > 2) candidates.add(`${n - 2}/${d}`);
        candidates.add(`${n + 2}/${d}`);
        candidates.add(`${n}/${d + d}`);
        if (d > 2) candidates.add(`${n}/${d - 1}`);
        candidates.add(`${n}/${d + 1}`);
        const g = gcd(n, d);
        if (g > 1) candidates.add(`${n / g}/${d / g}`);
      } else {
        const w = parseInt(ans, 10) || 1;
        if (w > 1) candidates.add(String(w - 1));
        candidates.add(String(w + 1));
        candidates.add(String(w + 2));
        candidates.add(`1/${w}`);
      }
      ["1/2", "1/3", "2/3", "1/4", "3/4", "2/5", "3/5", "1/6", "5/6"].forEach((f) => candidates.add(f));

      const valid = Array.from(candidates).filter((v) => v !== ans);
      for (let i = valid.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [valid[i], valid[j]] = [valid[j], valid[i]];
      }
      return valid.slice(0, count);
    }

    // Decimal distractors (cleanly rounded so no 0.30000000004 float noise)
    const isDecimalProblem =
      typeof ans === "number" && (!Number.isInteger(ans) || String(problem.q).includes("."));
    if (isDecimalProblem) {
      const decCandidates = new Set();
      const deltas = [0.1, -0.1, 0.2, -0.2, 0.5, -0.5, 1, -1, 0.05, -0.05, 0.3, -0.3, 0.4, -0.4];
      const decimals = (String(ans).split(".")[1] || "").length;
      const roundDec = (num) => Number(num.toFixed(Math.max(1, Math.min(2, decimals))));
      deltas.forEach((d) => {
        const val = roundDec(ans + d);
        if (val >= 0 && Math.abs(val - ans) > 1e-6) decCandidates.add(val);
      });
      const valid = Array.from(decCandidates);
      for (let i = valid.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [valid[i], valid[j]] = [valid[j], valid[i]];
      }
      return valid.slice(0, count);
    }

    const parts = parseMathPrompt(problem.q);
    const candidates = new Set();
    const allowNegatives = ans < 0 || String(problem.q).includes("-");

    // Exponent distractor (common base * exp mistake)
    const expMatch = String(problem.q).trim().match(/^(\d+)([¹²³⁴⁵])$/);
    if (expMatch) {
      const expMap = { "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5 };
      const base = parseInt(expMatch[1], 10);
      const exp = expMap[expMatch[2]] || 2;
      candidates.add(base * exp);
      candidates.add(base * (exp + 1));
      candidates.add(base * base);
      if (base === 10) {
        candidates.add(ans * 10);
        if (ans >= 10) candidates.add(Math.round(ans / 10));
      }
    }

    if (parts) {
      const l = parseInt(parts.left, 10);
      const r = parseInt(parts.right, 10);
      if (parts.op === "×") {
        candidates.add((l + 1) * r);
        candidates.add(Math.max(0, l - 1) * r);
        candidates.add(l * (r + 1));
        candidates.add(l * Math.max(0, r - 1));
      } else if (parts.op === "+" || parts.op === "−") {
        candidates.add(ans + 10);
        candidates.add(ans - 10);
      }
    }

    if (ans !== 0) candidates.add(-ans);
    [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, 8, 10].forEach((d) => candidates.add(ans + d));

    const valid = Array.from(candidates).filter((v) => (allowNegatives || v >= 0) && v !== ans);
    for (let i = valid.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [valid[i], valid[j]] = [valid[j], valid[i]];
    }

    const picked = valid.slice(0, count);
    let fallback = 1;
    while (picked.length < count) {
      if (!picked.includes(ans + fallback) && ans + fallback !== ans) {
        picked.push(ans + fallback);
      }
      fallback += 1;
    }
    return picked;
  }

  function renderAsteroidShields() {
    const el = $("ast-shields");
    if (!el || !mission) return;
    const hearts = "❤️".repeat(Math.max(0, mission.shields)) + "🤍".repeat(Math.max(0, 3 - mission.shields));
    el.textContent = `🛡️ ${hearts}`;
  }

  function renderWeaponAttackMarkup(weaponId, startX, startY, endX, endY, color) {
    const rewards = window.GAME_REWARDS;
    const wObj = (rewards && rewards.shipWeapons && rewards.shipWeapons.find((w) => w.id === weaponId)) || null;
    const style = (wObj && wObj.fxStyle) || "kinetic";
    const count = (wObj && wObj.count) || 2;
    const c1 = (wObj && wObj.color) || color || "#38bdf8";
    const c2 = (wObj && wObj.color2) || "#fde047";

    const dx = endX - startX;
    const dy = endY - startY;
    const dist = Math.max(12, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

    const makeLasers = (num, colA, colB) => {
      const offsets = num >= 4 ? [-16, -6, 6, 16] : num === 3 ? [-12, 0, 12] : [-10, 10];
      return offsets
        .map((off, idx) => {
          const strokeCol = idx % 2 === 0 ? colA : colB;
          const x1 = (startX + nx * off).toFixed(1);
          const y1 = (startY + ny * off).toFixed(1);
          const x2 = (endX + nx * (off * 0.35)).toFixed(1);
          const y2 = (endY + ny * (off * 0.35)).toFixed(1);
          return `
            <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${strokeCol}" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>
            <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
          `;
        })
        .join("");
    };

    const makeMissiles = (num, colA, colB) => {
      const offsets = num >= 4 ? [-20, -8, 8, 20] : num === 3 ? [-14, 0, 14] : [-13, 13];
      return offsets
        .map((off, idx) => {
          const hullCol = idx % 2 === 0 ? colA : colB;
          const sx = startX + nx * off;
          const sy = startY + ny * off;
          const tx = endX - sx;
          const ty = endY - sy;
          return `
            <line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${hullCol}" stroke-width="2.4" stroke-dasharray="6 7" opacity="0.52" class="ast-fx-beam"/>
            <g class="ast-fx-projectile" style="--tx:${tx.toFixed(1)}px; --ty:${ty.toFixed(1)}px;">
              <g transform="translate(${sx.toFixed(1)}, ${sy.toFixed(1)}) rotate(${angleDeg.toFixed(1)})">
                <polygon points="-14,-4 -22,0 -14,4" fill="#fde047"/>
                <rect x="-14" y="-3.5" width="16" height="7" rx="2.5" fill="#f8fafc" stroke="${hullCol}" stroke-width="1.5"/>
                <polygon points="2,-3.5 11,0 2,3.5" fill="${hullCol}"/>
              </g>
            </g>
          `;
        })
        .join("");
    };

    const makeBombs = (num, colA, colB) => {
      const offsets = num >= 3 ? [-14, 0, 14] : num === 2 ? [-10, 10] : [0];
      const orbs = offsets
        .map((off, idx) => {
          const col = idx % 2 === 0 ? colA : colB;
          const sx = startX + nx * off;
          const sy = startY + ny * off;
          const tx = endX - sx;
          const ty = endY - sy;
          return `
            <g class="ast-fx-projectile" style="--tx:${tx.toFixed(1)}px; --ty:${ty.toFixed(1)}px;">
              <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="12" fill="${col}" opacity="0.5"/>
              <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7.5" fill="${colB}" stroke="#ffffff" stroke-width="2"/>
            </g>
          `;
        })
        .join("");
      const shockwave = `
        <circle class="ast-fx-shockwave" cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="22" fill="none" stroke="${colA}" stroke-width="4"/>
        <circle class="ast-fx-shockwave" cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="12" fill="none" stroke="${colB}" stroke-width="2.5"/>
      `;
      return `${orbs}${shockwave}`;
    };

    const makeLightning = (arcs, colA, colB) => {
      const bolts = [];
      for (let a = 0; a < arcs; a++) {
        const shift = (a - (arcs - 1) / 2) * 14;
        const pts = [`${startX.toFixed(1)},${startY.toFixed(1)}`];
        const forkPts = [];
        for (let i = 1; i < 6; i++) {
          const t = i / 6;
          const dir = (i + a) % 2 === 0 ? 1 : -1;
          const jitter = dir * (11 + (i % 3) * 4) + shift * (1 - Math.abs(t - 0.5));
          const px = startX + dx * t + nx * jitter;
          const py = startY + dy * t + ny * jitter;
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
          if (i === 3) {
            forkPts.push(`${px.toFixed(1)},${py.toFixed(1)} ${(px + nx * 20 * dir + ux * 15).toFixed(1)},${(py + ny * 20 * dir + uy * 15).toFixed(1)}`);
          }
        }
        pts.push(`${endX.toFixed(1)},${endY.toFixed(1)}`);
        const boltCol = a % 2 === 0 ? colA : colB;
        bolts.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${boltCol}" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>`);
        bolts.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
        forkPts.forEach((fp) => bolts.push(`<polyline points="${fp}" fill="none" stroke="${colB}" stroke-width="2.4" stroke-linecap="round"/>`));
      }
      return `<g class="ast-fx-lightning">${bolts.join("")}</g>`;
    };

    if (style === "laser") {
      return {
        impactEmoji: "⚡",
        durationMs: 390,
        svgContent: `<g data-weapon="${weaponId}" class="ast-fx-beam">${makeLasers(count, c1, c2)}</g>`
      };
    }

    if (style === "missile") {
      return {
        impactEmoji: "💥",
        durationMs: 420,
        svgContent: `<g data-weapon="${weaponId}">${makeMissiles(count, c1, c2)}</g>`
      };
    }

    if (style === "bomb") {
      return {
        impactEmoji: "💣",
        durationMs: 440,
        svgContent: `<g data-weapon="${weaponId}">${makeBombs(count, c1, c2)}</g>`
      };
    }

    if (style === "missileBomb") {
      return {
        impactEmoji: "💥",
        durationMs: 440,
        svgContent: `<g data-weapon="${weaponId}">${makeMissiles(count, c1, c2)}${makeBombs(Math.max(1, Math.floor(count / 2)), c2, c1)}</g>`
      };
    }

    if (style === "laserBomb") {
      return {
        impactEmoji: "💥",
        durationMs: 440,
        svgContent: `<g data-weapon="${weaponId}"><g class="ast-fx-beam">${makeLasers(count, c1, c2)}</g>${makeBombs(Math.max(1, Math.min(2, Math.floor(count / 2))), c2, c1)}</g>`
      };
    }

    if (style === "electric") {
      return {
        impactEmoji: "⚡",
        durationMs: 410,
        svgContent: `<g data-weapon="${weaponId}">${makeLightning(count, c1, c2)}</g>`
      };
    }

    if (style === "plasma") {
      return {
        impactEmoji: "🟣",
        durationMs: 420,
        svgContent: `
          <g data-weapon="${weaponId}">
            <g class="ast-fx-beam">
              <line x1="${startX.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${c1}" stroke-width="10" stroke-linecap="round" opacity="0.34"/>
              <line x1="${startX.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="#e879f9" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/>
            </g>
            ${makeBombs(1, c1, c2)}
          </g>
        `
      };
    }

    if (style === "tribeam") {
      const spread = 15;
      const midX = (startX + dx * 0.5).toFixed(1);
      const midY = (startY + dy * 0.5).toFixed(1);
      return {
        impactEmoji: "🌟",
        durationMs: 420,
        svgContent: `
          <g data-weapon="${weaponId}" class="ast-fx-beam">
            <line x1="${(startX + nx * spread).toFixed(1)}" y1="${(startY + ny * spread).toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${c1}" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="${(startX - nx * spread).toFixed(1)}" y1="${(startY - ny * spread).toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="${startX.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${c2}" stroke-width="6.5" stroke-linecap="round"/>
            <polygon points="${midX},${Number(midY) - 9} ${Number(midX) + 6},${midY} ${midX},${Number(midY) + 9} ${Number(midX) - 6},${midY}" fill="#ffffff"/>
          </g>
        `
      };
    }

    // kinetic / weapon-none
    return {
      impactEmoji: "💫",
      durationMs: 360,
      svgContent: `
        <g data-weapon="${weaponId}">
          <g class="ast-fx-beam">
            <line x1="${startX.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${c1}" stroke-width="3" stroke-dasharray="12 10" stroke-linecap="round" opacity="0.65"/>
          </g>
          <g class="ast-fx-projectile" style="--tx:${dx.toFixed(1)}px; --ty:${dy.toFixed(1)}px;">
            <circle cx="${startX.toFixed(1)}" cy="${startY.toFixed(1)}" r="5.5" fill="#e2e8f0" stroke="#ffffff" stroke-width="1.5"/>
          </g>
        </g>
      `
    };
  }

  function getWeaponImpactPlan(weapon, isCorrect) {
    const behavior = (weapon && weapon.impactBehavior) || "kinetic";
    if (!isCorrect) {
      if (behavior === "blastAway") {
        return {
          behavior,
          targetClass: "ast-impact-backfire",
          decoyClass: null,
          shakeSky: true,
          boomOnShip: true,
          impactEmoji: "💥",
          feedbackLabel: "💥 Backfire! Wrong rock slammed your shields!"
        };
      }
      if (behavior === "melt") return { behavior, targetClass: "ast-impact-melt", decoyClass: null, impactEmoji: "🫠" };
      if (behavior === "wormhole") return { behavior, targetClass: "ast-impact-wormhole", decoyClass: null, impactEmoji: "🌀" };
      if (behavior === "vaporize") return { behavior, targetClass: "ast-impact-vaporize", decoyClass: null, impactEmoji: "⚡" };
      return { behavior, targetClass: "decoy-pop", decoyClass: null, impactEmoji: "💨" };
    }

    switch (behavior) {
      case "multiExplode":
        return {
          behavior,
          targetClass: "ast-impact-chain",
          decoyClass: "ast-impact-chain",
          staggerMs: 75,
          impactEmoji: "💥",
          hitLabel: "💥 CHAIN BLAST ALL ROCKS"
        };
      case "melt":
        return {
          behavior,
          targetClass: "ast-impact-melt",
          decoyClass: "decoy-pop",
          impactEmoji: "🫠",
          hitLabel: "🫠 PLASMA MELTDOWN"
        };
      case "wormhole":
        return {
          behavior,
          targetClass: "ast-impact-wormhole",
          decoyClass: "ast-impact-wormhole",
          spawnWormhole: true,
          impactEmoji: "🌀",
          hitLabel: "🌀 WORMHOLE BANISHED"
        };
      case "magnet":
        return {
          behavior,
          targetClass: "ast-impact-magnet-pull",
          decoyClass: "ast-impact-repel",
          impactEmoji: "🧲",
          hitLabel: "🧲 MAGNET LOCK"
        };
      case "blastAway":
        return {
          behavior,
          targetClass: "ast-impact-blastaway",
          decoyClass: "ast-impact-repel",
          impactEmoji: "🚀",
          hitLabel: "🚀 BLASTED OFFSCREEN"
        };
      case "vaporize":
        return {
          behavior,
          targetClass: "ast-impact-vaporize",
          decoyClass: "decoy-pop",
          impactEmoji: "⚡",
          hitLabel: "⚡ LASER VAPORIZED"
        };
      default:
        return {
          behavior,
          targetClass: "decoy-pop",
          decoyClass: null,
          impactEmoji: "💥",
          hitLabel: "💥 Direct Hit"
        };
    }
  }

  function fireShipLaserAt(targetEl, options) {
    const opts = options || {};
    const isCorrect = opts.isCorrect !== false;
    const sky = $("ast-sky");
    const fxSvg = $("ast-weapon-svg");
    const boom = $("ast-explosion");
    const dock = $("ast-ship-dock");
    if (!sky || !fxSvg || !boom || !dock || !targetEl) return null;

    const weapon =
      window.GAME_REWARDS.shipWeapons.find((w) => w.id === state.equipped.shipWeaponId) ||
      window.GAME_REWARDS.shipWeapons[0];
    const plan = getWeaponImpactPlan(weapon, isCorrect);

    const skyRect = sky.getBoundingClientRect();
    const dockRect = dock.getBoundingClientRect();
    const rockRect = targetEl.getBoundingClientRect();

    const startX = dockRect.left + dockRect.width / 2 - skyRect.left;
    const startY = dockRect.top + 8 - skyRect.top;
    const endX = rockRect.left + rockRect.width / 2 - skyRect.left;
    const endY = rockRect.top + rockRect.height / 2 - skyRect.top;

    const dx = endX - startX;
    const dy = endY - startY;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const tiltDeg = Math.max(-35, Math.min(35, angleDeg + 90));

    dock.style.transform = `translateX(-50%) rotate(${tiltDeg.toFixed(1)}deg)`;
    dock.classList.remove("ship-firing");
    void dock.offsetWidth;
    dock.classList.add("ship-firing");

    const fx = renderWeaponAttackMarkup(weapon.id, startX, startY, endX, endY, weapon.color);
    let extraFxSvg = "";
    if (plan.spawnWormhole) {
      extraFxSvg += `
        <g class="ast-wormhole-ring" style="transform-origin:${endX.toFixed(1)}px ${endY.toFixed(1)}px;">
          <circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="34" fill="#1e1b4b" fill-opacity="0.8" stroke="#c084fc" stroke-width="4" stroke-dasharray="14 8"/>
          <circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="22" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="10 6"/>
          <circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="10" fill="#050816"/>
        </g>
      `;
    }

    // Apply target asteroid reaction (including magnet pull or backfire into ship dock)
    targetEl.style.setProperty("--pull-x", `${(startX - endX).toFixed(1)}px`);
    targetEl.style.setProperty("--pull-y", `${(startY - endY + 12).toFixed(1)}px`);
    targetEl.classList.add(plan.targetClass);

    // Apply sibling decoy asteroid reactions (magnet repel, chain explosions, wormhole swirl)
    if (isCorrect && plan.decoyClass) {
      const layer = $("ast-targets-layer");
      const allTargets = layer ? Array.from(layer.querySelectorAll(".ast-target")) : [];
      let delayIdx = 0;
      allTargets.forEach((otherEl) => {
        if (otherEl === targetEl || otherEl.dataset.dead === "1") return;
        otherEl.dataset.dead = "1";
        const oRect = otherEl.getBoundingClientRect();
        const ox = oRect.left + oRect.width / 2 - skyRect.left;
        const oy = oRect.top + oRect.height / 2 - skyRect.top;
        const rx = ox < skyRect.width / 2 ? -180 : 180;
        const ry = oy < skyRect.height / 2 ? -120 : 90;
        otherEl.style.setProperty("--repel-x", `${rx}px`);
        otherEl.style.setProperty("--repel-y", `${ry}px`);

        if (plan.staggerMs) {
          delayIdx += 1;
          extraFxSvg += `<circle class="ast-fx-shockwave" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="26" fill="none" stroke="${weapon.color2 || "#fbbf24"}" stroke-width="3.5"/>`;
          setTimeout(() => {
            otherEl.classList.add(plan.decoyClass);
          }, delayIdx * plan.staggerMs);
        } else {
          otherEl.classList.add(plan.decoyClass);
        }
      });
    }

    fxSvg.setAttribute("viewBox", `0 0 ${Math.max(1, Math.round(skyRect.width))} ${Math.max(1, Math.round(skyRect.height))}`);
    fxSvg.innerHTML = `${fx.svgContent}${extraFxSvg}`;
    fxSvg.classList.remove("hidden");

    boom.textContent = plan.impactEmoji || fx.impactEmoji;
    boom.style.left = `${plan.boomOnShip ? startX : endX}px`;
    boom.style.top = `${plan.boomOnShip ? startY : endY}px`;
    boom.classList.remove("hidden");
    void boom.offsetWidth;

    if (plan.shakeSky) {
      sky.classList.remove("shake");
      void sky.offsetWidth;
      sky.classList.add("shake");
    }

    const hideMs = Math.max(fx.durationMs, plan.staggerMs ? 520 : 450);
    setTimeout(() => {
      fxSvg.classList.add("hidden");
      fxSvg.innerHTML = "";
      boom.classList.add("hidden");
      dock.style.transform = "translateX(-50%) rotate(0deg)";
    }, hideMs);
    return plan;
  }

  function handleAsteroidTap(chosenVal, btnEl) {
    if (!mission || !mission.asteroidAttack || mission.locked || btnEl.dataset.dead === "1") return;
    const q = mission.questions[mission.index];
    const qTimeSec = Number(Math.max(0.2, (Date.now() - mission.questionStartTimeMs) / 1000).toFixed(1));
    const fb = $("ast-feedback");

    const prevStat = state.questionStats[q.id] || {
      correct: 0,
      wrong: 0,
      bestTimeSec: null,
      lastTimeSec: null,
      masteryPoints: 0,
      lastWrong: false
    };
    prevStat.lastTimeSec = qTimeSec;
    state.totalAttempted += 1;

    if (isAnswerMatch(chosenVal, q.a)) {
      mission.locked = true;
      clearInterval(asteroidInterval);
      mission.correct += 1;
      mission.streak += 1;
      state.totalCorrect += 1;
      if (mission.streak > state.bestStreak) state.bestStreak = mission.streak;
      prevStat.correct += 1;
      prevStat.lastWrong = false;
      prevStat.bestTimeSec =
        typeof prevStat.bestTimeSec === "number" ? Math.min(prevStat.bestTimeSec, qTimeSec) : qTimeSec;

      const isFast = qTimeSec < 3.0;
      const gained = MASTERY_CORRECT_BASE + (isFast ? MASTERY_FAST_BONUS : 0);
      prevStat.masteryPoints = Math.min(MASTERY_MAX, (prevStat.masteryPoints || 0) + gained);

      const bonus = mission.streak >= 3 ? 3 : 2;
      mission.coinsEarned += bonus;
      state.coins += bonus;

      state.questionStats[q.id] = prevStat;
      mission.results.push({ q: q.q, expected: q.a, given: chosenVal, isCorrect: true, timeSec: qTimeSec });
      saveState();
      renderTopBar();

      $("ast-streak").textContent = mission.streak;
      $("ast-coins").textContent = mission.coinsEarned;

      window.SoundFX.correct(mission.streak);
      const hitPlan = fireShipLaserAt(btnEl, { isCorrect: true });
      triggerPetReaction(mission.streak >= 3 ? "pet-flip" : "pet-jump", $("ast-pet-svg"));

      const hitTag = (hitPlan && hitPlan.hitLabel) || "💥 Direct Hit";
      fb.textContent =
        mission.streak >= 3
          ? `${hitTag} 🔥 (${qTimeSec}s)! +${gained} Mastery • +${bonus} 🪙`
          : `${hitTag} (${qTimeSec}s)! +${gained} Mastery (${prevStat.masteryPoints}/50) • +${bonus} 🪙`;
      fb.className = "ast-feedback ok";

      setTimeout(() => {
        if (!mission) return;
        mission.index += 1;
        if (mission.index >= mission.questions.length) {
          finishMission();
        } else {
          showCurrentQuestion();
        }
      }, 580);
    } else {
      btnEl.dataset.dead = "1";
      mission.streak = 0;
      prevStat.wrong += 1;
      prevStat.lastWrong = true;
      prevStat.masteryPoints = Math.max(0, (prevStat.masteryPoints || 0) - MASTERY_WRONG_PENALTY);
      state.questionStats[q.id] = prevStat;

      $("ast-streak").textContent = "0";
      window.SoundFX.wrong();
      const missPlan = fireShipLaserAt(btnEl, { isCorrect: false });
      triggerPetReaction("pet-encourage", $("ast-pet-svg"));
      fb.textContent =
        (missPlan && missPlan.feedbackLabel) ||
        `Wrong rock (${chosenVal})! Tap the right asteroid! (-${MASTERY_WRONG_PENALTY} Mastery)`;
      fb.className = "ast-feedback bad";
      saveState();
      renderTopBar();
    }
  }

  function handleAsteroidImpact() {
    if (!mission || mission.locked || !mission.asteroidAttack) return;
    mission.locked = true;
    clearInterval(asteroidInterval);

    const q = mission.questions[mission.index];
    mission.shields -= 1;
    mission.streak = 0;
    state.totalAttempted += 1;

    const prevStat = state.questionStats[q.id] || {
      correct: 0,
      wrong: 0,
      bestTimeSec: null,
      lastTimeSec: null,
      masteryPoints: 0,
      lastWrong: false
    };
    prevStat.wrong += 1;
    prevStat.lastWrong = true;
    prevStat.masteryPoints = Math.max(0, (prevStat.masteryPoints || 0) - MASTERY_WRONG_PENALTY);
    state.questionStats[q.id] = prevStat;

    mission.results.push({
      q: q.q,
      expected: q.a,
      given: "Impact",
      isCorrect: false,
      timeSec: mission.asteroidLimitSec
    });

    renderAsteroidShields();
    $("ast-streak").textContent = "0";
    window.SoundFX.wrong();
    triggerPetReaction("pet-encourage", $("ast-pet-svg"));

    const sky = $("ast-sky");
    if (sky) {
      sky.classList.remove("shake");
      void sky.offsetWidth;
      sky.classList.add("shake");
    }

    const fb = $("ast-feedback");
    fb.textContent = `💥 Shield Hit! ${q.q} = ${q.a} (-${MASTERY_WRONG_PENALTY} Mastery)`;
    fb.className = "ast-feedback bad";

    saveState();
    renderTopBar();

    setTimeout(() => {
      if (!mission) return;
      mission.index += 1;
      if (mission.shields <= 0 || mission.index >= mission.questions.length) {
        finishMission();
      } else {
        showCurrentQuestion();
      }
    }, 1150);
  }

  function spawnAsteroidField() {
    clearInterval(asteroidInterval);
    if (!mission || !mission.asteroidAttack) return;

    const q = mission.questions[mission.index];
    mission.asteroidLimitSec = getAsteroidTimeLimit(mission.index, q);
    mission.asteroidStartMs = Date.now();

    const distractors = generateDistractors(q, 3);
    const answers = [q.a, ...distractors];
    for (let i = answers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [answers[i], answers[j]] = [answers[j], answers[i]];
    }

    const baseSlots = [15, 38, 62, 85];
    const startTops = [4, 14, 7, 17];
    // Distinct speed multipliers per asteroid (lead rock arrives right at limit; others trail at varied paces)
    const speedFactors = [1.0, 0.88, 0.76, 0.66];
    for (let i = speedFactors.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [speedFactors[i], speedFactors[j]] = [speedFactors[j], speedFactors[i]];
    }
    for (let i = startTops.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [startTops[i], startTops[j]] = [startTops[j], startTops[i]];
    }

    const layer = $("ast-targets-layer");
    layer.innerHTML = "";
    const activeTargets = [];

    answers.forEach((val, idx) => {
      const startX = Math.max(10, Math.min(90, baseSlots[idx] + (Math.random() * 10 - 5)));
      const startY = startTops[idx];
      // Vertical velocity (% per sec) based on speedFactor so 1.0 reaches y=90 at limit
      const vy = ((90 - startY) / mission.asteroidLimitSec) * speedFactors[idx];
      // Diagonal horizontal drift (% per sec) with varied directions
      const dir = Math.random() < 0.5 ? -1 : 1;
      const vx = dir * (4 + Math.random() * 9);
      const spinSec = (3.8 + Math.random() * 4.5).toFixed(1);
      const spinDir = Math.random() < 0.5 ? "normal" : "reverse";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ast-target";
      btn.style.left = `${startX.toFixed(1)}%`;
      btn.style.top = `${startY.toFixed(1)}%`;
      btn.innerHTML = `
        <svg viewBox="0 0 80 80" aria-hidden="true" style="animation-duration:${spinSec}s; animation-direction:${spinDir};">
          <polygon points="40,4 64,14 76,38 68,66 42,76 16,66 6,40 18,14" fill="#78716c" stroke="#e7e5e4" stroke-width="3"/>
          <circle cx="30" cy="28" r="8" fill="#57534e"/>
          <circle cx="52" cy="48" r="10" fill="#57534e"/>
          <circle cx="28" cy="54" r="5" fill="#44403c"/>
        </svg>
        <span class="ast-target-num">${val}</span>
      `;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        handleAsteroidTap(val, btn);
      });
      layer.appendChild(btn);
      activeTargets.push({ el: btn, x: startX, y: startY, vx, vy });
    });

    $("ast-timer-fill").style.width = "100%";
    $("ast-countdown").textContent = `${mission.asteroidLimitSec.toFixed(1)}s`;

    let lastTickMs = Date.now();
    asteroidInterval = setInterval(() => {
      if (!mission || mission.locked) return;
      const now = Date.now();
      const dt = Math.min(0.1, (now - lastTickMs) / 1000);
      lastTickMs = now;

      const elapsed = (now - mission.asteroidStartMs) / 1000;
      const remaining = Math.max(0, mission.asteroidLimitSec - elapsed);
      const ratio = remaining / mission.asteroidLimitSec;

      $("ast-timer-fill").style.width = `${Math.round(ratio * 100)}%`;
      $("ast-countdown").textContent = `${remaining.toFixed(1)}s`;

      // Move each asteroid along its own 2D velocity vector & bounce off side walls
      activeTargets.forEach((t) => {
        if (t.el.dataset.dead === "1") return;
        t.x += t.vx * dt;
        t.y = Math.min(90, t.y + t.vy * dt);

        if (t.x < 10) {
          t.x = 10;
          t.vx = Math.abs(t.vx);
        } else if (t.x > 90) {
          t.x = 90;
          t.vx = -Math.abs(t.vx);
        }
      });

      // Soft separation so asteroids don't overlap each other's numbers
      for (let i = 0; i < activeTargets.length; i++) {
        const a = activeTargets[i];
        if (a.el.dataset.dead === "1") continue;
        for (let j = i + 1; j < activeTargets.length; j++) {
          const b = activeTargets[j];
          if (b.el.dataset.dead === "1") continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1 && dist < 17) {
            const push = (17 - dist) * 0.22;
            const nx = dx / dist;
            a.x = Math.max(10, Math.min(90, a.x - nx * push));
            b.x = Math.max(10, Math.min(90, b.x + nx * push));
            if (Math.sign(a.vx) === Math.sign(b.vx) || Math.abs(dx) < 12) {
              a.vx = -Math.abs(a.vx || 5);
              b.vx = Math.abs(b.vx || 5);
            }
          }
        }
      }

      activeTargets.forEach((t) => {
        if (t.el.dataset.dead === "1") return;
        t.el.style.left = `${t.x.toFixed(2)}%`;
        t.el.style.top = `${t.y.toFixed(2)}%`;
      });

      if (remaining <= 0) {
        handleAsteroidImpact();
      }
    }, 40);
  }

  function renderBossBars() {
    if (!mission || !mission.bossBattle) return;
    const petPct = Math.max(0, Math.round((mission.petHp / 100) * 100));
    const bossPct = Math.max(0, Math.round((mission.bossHp / 100) * 100));
    $("pet-hp-text").textContent = `${Math.max(0, mission.petHp)}/100`;
    $("pet-hp-fill").style.width = `${petPct}%`;
    $("boss-hp-text").textContent = `${Math.max(0, mission.bossHp)}/100`;
    $("boss-hp-fill").style.width = `${bossPct}%`;
    $("boss-charge-fill").style.width = `${Math.min(100, Math.round(mission.bossChargePct))}%`;
  }

  function startBossTimer() {
    clearInterval(bossInterval);
    if (!mission || !mission.bossBattle) return;
    const stepPct = (0.08 / mission.bossAttackSec) * 100;
    bossInterval = setInterval(() => {
      if (!mission || !mission.bossBattle || mission.locked) return;
      mission.bossChargePct += stepPct;
      if (mission.bossChargePct >= 100) {
        mission.bossChargePct = 0;
        mission.petHp = Math.max(0, mission.petHp - 20);
        window.SoundFX.wrong();
        triggerPetReaction("pet-encourage", $("boss-pet-slot"));
        const bossEl = $("boss-monster-svg");
        if (bossEl) {
          bossEl.classList.remove("boss-strike");
          void bossEl.offsetWidth;
          bossEl.classList.add("boss-strike");
        }
        $("boss-attack-fx").textContent = `💥 ${mission.bossName} attacks! -20 Pet HP!`;
        renderBossBars();
        if (mission.petHp <= 0) {
          mission.locked = true;
          clearInterval(bossInterval);
          setTimeout(() => {
            if (mission) finishMission();
          }, 700);
        }
      } else {
        $("boss-charge-fill").style.width = `${Math.min(100, Math.round(mission.bossChargePct))}%`;
      }
    }, 80);
  }

  function isAnswerMatch(rawInput, expected) {
    const clean = String(rawInput || "").trim();
    if (typeof expected === "string") {
      return clean === expected.trim();
    }
    if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean)) return false;
    const num = parseFloat(clean);
    if (!Number.isFinite(num)) return false;
    return Math.abs(num - expected) < 1e-6;
  }

  function parseGeneralBinaryExpr(qText) {
    const str = String(qText || "").trim();
    // Fraction expression (e.g. "1/4 + 2/4", "2/3 × 3/4", "1/2 ÷ 2")
    const fracM = str.match(/^(\d+\/\d+|\d+)\s*([+\-−×÷])\s*(\d+\/\d+|\d+)$/);
    if (fracM && (fracM[1].includes("/") || fracM[3].includes("/"))) {
      return { left: fracM[1], op: fracM[2] === "-" ? "−" : fracM[2], right: fracM[3], isFraction: true };
    }
    // Integer or decimal expression (with optional negative parentheses)
    const numM = str.match(/^\(?(-?\d+(?:\.\d+)?)\)?\s*([+\-−×÷])\s*\(?(-?\d+(?:\.\d+)?)\)?$/);
    if (numM) {
      return {
        left: numM[1],
        op: numM[2] === "-" ? "−" : numM[2],
        right: numM[3],
        isFraction: false
      };
    }
    return null;
  }

  function formatPromptHtml(text, isStandaloneFraction) {
    const safe = String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const withFracs = safe.replace(/(\d+)\/(\d+)/g, '<span class="frac"><span class="frac-n">$1</span><span class="frac-d">$2</span></span>');
    return isStandaloneFraction ? `Simplify ${withFracs} = ?` : withFracs;
  }

  function buildMysteryPrompt(q) {
    const strQ = String(q.q).trim();
    if (strQ.includes("=")) {
      return {
        text: `${strQ}  (x = ?)`,
        expected: q.a,
        fullEq: `${strQ} (x = ${q.a})`
      };
    }
    const parsed = parseGeneralBinaryExpr(q.q);
    if (!parsed) {
      const isFracOnly = /^\d+\/\d+$/.test(strQ);
      return {
        text: isFracOnly ? `Simplify ${q.q} = ?` : `${q.q} = ?`,
        expected: q.a,
        fullEq: `${q.q} = ${q.a}`
      };
    }
    const hideLeft = Math.random() < 0.5;
    const fmtSide = (val) => (val.startsWith("-") ? `(${val})` : val);
    const parseNumOrStr = (val) => (parsed.isFraction ? val : Number(val));
    if (hideLeft) {
      return {
        text: `? ${parsed.op} ${fmtSide(parsed.right)} = ${q.a}`,
        expected: parseNumOrStr(parsed.left),
        fullEq: `${fmtSide(parsed.left)} ${parsed.op} ${fmtSide(parsed.right)} = ${q.a}`
      };
    }
    return {
      text: `${fmtSide(parsed.left)} ${parsed.op} ? = ${q.a}`,
      expected: parseNumOrStr(parsed.right),
      fullEq: `${fmtSide(parsed.left)} ${parsed.op} ${fmtSide(parsed.right)} = ${q.a}`
    };
  }

  function buildScannerStatement(q) {
    const strQ = String(q.q).trim();
    const isTrue = Math.random() < 0.5;
    if (strQ.includes("=")) {
      const shownVal = isTrue ? q.a : generateDistractors(q, 1)[0];
      return {
        text: `${strQ}   (x = ${shownVal})`,
        expectedBool: isTrue,
        fullEq: `${strQ} (x = ${q.a})`
      };
    }
    const isFracOnly = /^\d+\/\d+$/.test(strQ);
    const prefix = isFracOnly ? "Simplify: " : "";
    if (isTrue) {
      return { text: `${prefix}${q.q} = ${q.a}`, expectedBool: true, fullEq: `${q.q} = ${q.a}` };
    }
    const fake = generateDistractors(q, 1)[0];
    return { text: `${prefix}${q.q} = ${fake}`, expectedBool: false, fullEq: `${q.q} = ${q.a}` };
  }

  function didBeatMission(m, total) {
    if (!m || !total || total <= 0) return false;
    if (m.asteroidAttack) return m.shields > 0 && m.correct > 0;
    if (m.bossBattle) return m.bossHp <= 0;
    return m.correct >= Math.max(1, Math.ceil(total * 0.5));
  }

  function awardMiniGameCoins(coinsEarned) {
    const clean = Math.min(50, Math.max(0, Math.floor(Number(coinsEarned) || 0)));
    if (clean <= 0) return;
    state.coins += clean;
    saveState();
    renderTopBar();
  }

  function startArcadePassFromStore(game) {
    if (!game || !window.MiniGameLab) return;
    if ((state.coins || 0) < ARCADE_PASS_COST) {
      window.SoundFX.wrong();
      alert(
        `You need ${ARCADE_PASS_COST} Star Coins to play ${game.title}! Complete math problems or earn coins in bonus mini-games first.`
      );
      return;
    }
    state.coins -= ARCADE_PASS_COST;
    saveState();
    renderTopBar();

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "tab-arcade-lab");
    });

    window.MiniGameLab.setContext({
      getKidId: () => root.activeKidId,
      getEquipped: () => state.equipped,
      onStartPlay: enterMiniGameStage,
      onExitPlay: leaveMiniGameStage,
      onAwardCoins: awardMiniGameCoins
    });

    window.MiniGameLab.launchGame(game.id, {
      oneShot: true,
      awardCoins: true,
      isStoreRun: true,
      exitLabel: "← Shop",
      backLabel: "🛒 Back to Shop",
      onComplete: (exitInfo) => {
        if (exitInfo && exitInfo.cancelledMapSelect) {
          state.coins += ARCADE_PASS_COST;
          saveState();
          renderTopBar();
          renderShop();
        }
        switchTab("hangar", { skipHistory: true });
      }
    });
  }

  function renderTestLabGate() {
    const lockedBox = $("testlab-locked-box");
    const unlockedBox = $("testlab-unlocked-box");
    const statusEl = $("testlab-pin-status");
    const gateHeading = document.querySelector("#parent-testlab-gate h2");
    if (lockedBox) lockedBox.classList.toggle("hidden", testLabUnlocked);
    if (unlockedBox) unlockedBox.classList.toggle("hidden", !testLabUnlocked);
    if (gateHeading) {
      gateHeading.textContent = testLabUnlocked
        ? "🔓 Parent Mini-Game Test Lab"
        : "🔒 Parent Mini-Game Test Lab";
    }
    if (statusEl && !testLabUnlocked && statusEl.dataset.err !== "1") {
      statusEl.textContent = "";
    }
  }

  function renderBonusPickerButtons(containerEl) {
    if (!containerEl || !window.MiniGameLab) return;
    const games = window.MiniGameLab.getGames({ excludeLabOnly: true });
    containerEl.innerHTML = "";
    games.forEach((g) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bonus-game-choice-btn";
      btn.innerHTML = `<span class="bonus-choice-ico" aria-hidden="true">${g.icon}</span><span class="bonus-choice-name">${escapeHtml(g.title)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        window.SoundFX.click();
        launchBonusGameById(g.id);
      });
      containerEl.appendChild(btn);
    });
  }

  function openBonusPickerModal() {
    const modal = $("bonus-picker-modal");
    const grid = $("bonus-picker-grid");
    if (!modal || !bonusPassAvailable) return;
    renderBonusPickerButtons(grid);
    modal.classList.remove("hidden");
  }

  function closeBonusPickerModal() {
    const modal = $("bonus-picker-modal");
    if (modal) modal.classList.add("hidden");
  }

  function launchBonusGameById(gameId) {
    clearTimeout(autoLaunchTimerId);
    autoLaunchTimerId = null;
    autoLaunchBonusPending = false;
    if (!bonusPassAvailable || !window.MiniGameLab) return;
    const games = window.MiniGameLab.getGames({ excludeLabOnly: true });
    const game = games.find((g) => g.id === gameId) || window.MiniGameLab.pickRandomGame();
    if (!game) return;
    bonusPassAvailable = false;
    if ($("summary-bonus-card")) $("summary-bonus-card").classList.add("hidden");
    closeBonusPickerModal();

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "tab-arcade-lab");
    });

    window.MiniGameLab.setContext({
      getKidId: () => root.activeKidId,
      getEquipped: () => state.equipped,
      onStartPlay: enterMiniGameStage,
      onExitPlay: leaveMiniGameStage,
      onAwardCoins: awardMiniGameCoins
    });

    window.MiniGameLab.launchGame(game.id, {
      oneShot: true,
      awardCoins: true,
      exitLabel: "← Math",
      backLabel: "🚀 Back to Math Missions",
      onComplete: (exitInfo) => {
        if (exitInfo && exitInfo.cancelledMapSelect) {
          bonusPassAvailable = true;
          return;
        }
        exitMissionToMenu({ skipHistory: true });
        switchTab("play", { skipHistory: true });
      }
    });
  }

  function startMission(opKey, subId, options) {
    clearTimeout(autoLaunchTimerId);
    autoLaunchTimerId = null;
    autoLaunchBonusPending = false;
    bonusPassAvailable = false;
    closeBonusPickerModal();
    if ($("summary-bonus-card")) $("summary-bonus-card").classList.add("hidden");
    if ($("summary-bonus-progress-card")) $("summary-bonus-progress-card").classList.add("hidden");
    window.SoundFX.click();
    const opts = options || {};
    const chillPractice = !!opts.chillPractice;
    const asteroidAttack = !!opts.asteroidAttack;
    const bossBattle = !!opts.bossBattle;
    const mode = opts.mode || "standard"; // "standard" | "mystery" | "scanner"
    const op = getLesson(opKey);
    const isAdaptive = subId === "__adaptive__";
    const sub = isAdaptive ? null : getSubLesson(opKey, subId);
    const totalQ = opts.count || parseInt($("round-length-select").value, 10) || 10;
    const subLevel = opts.subLevel || (sub ? sub.level : 1);
    const bossName = BOSS_NAMES[(Math.max(1, subLevel) - 1) % BOSS_NAMES.length];

    const baseTitle = asteroidAttack
      ? "Asteroid Attack ☄️"
      : bossBattle
      ? `Boss: ${bossName} 👾`
      : mode === "mystery"
      ? "Mystery Pod 🔍"
      : mode === "scanner"
      ? "Alien Scanner 👽"
      : isAdaptive
      ? "Adaptive Mix ⚡"
      : sub.title;
    const title = chillPractice ? `${baseTitle} (Quick Practice 🌱)` : baseTitle;

    mission = {
      opKey,
      opLabel: op.label,
      subId: isAdaptive ? "__adaptive__" : sub.id,
      subTitle: title,
      chillPractice,
      asteroidAttack,
      bossBattle,
      mode,
      bossName,
      subLevel,
      petHp: 100,
      bossHp: 100,
      bossChargePct: 0,
      bossAttackSec: Math.max(5.5, 8.2 - subLevel * 0.45),
      shields: 3,
      asteroidLimitSec: 9.5,
      asteroidStartMs: Date.now(),
      questions: isAdaptive ? buildAdaptiveQueue(opKey, totalQ) : buildQuestionQueue(sub, totalQ),
      index: 0,
      correct: 0,
      streak: 0,
      coinsEarned: 0,
      input: "",
      locked: false,
      currentExpected: null,
      currentExpectedBool: null,
      currentFullEq: "",
      startTimeMs: Date.now(),
      questionStartTimeMs: Date.now(),
      elapsedSec: 0,
      results: [],
      prevTotalCorrect: state.totalCorrect
    };

    try {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } catch (_) {
      window.scrollTo(0, 0);
    }
    syncAppViewportVars();
    document.documentElement.classList.add("in-mission-lock");
    document.body.classList.add("in-mission");
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => syncAppViewportVars());
    }
    setTimeout(syncAppViewportVars, 120);
    setTimeout(syncAppViewportVars, 300);
    setTimeout(syncAppViewportVars, 550);
    $("mission-select-view").classList.add("hidden");
    $("mission-summary-view").classList.add("hidden");
    pushScreenHistory("mission");

    clearInterval(timerInterval);
    clearInterval(asteroidInterval);
    clearInterval(bossInterval);

    if (asteroidAttack) {
      document.body.classList.add("in-arcade");
      $("mission-play-view").classList.add("hidden");
      $("asteroid-arcade-view").classList.remove("hidden");
      $("ast-op-label").textContent = op.label;
      $("ast-wave-total").textContent = mission.questions.length;
      $("ast-ship-svg").innerHTML = window.SVGRenderer.renderShip(state.equipped);
      $("ast-pet-svg").innerHTML = window.SVGRenderer.renderPet(state.equipped);
      renderAsteroidShields();
    } else {
      $("asteroid-arcade-view").classList.add("hidden");
      $("mission-play-view").classList.remove("hidden");
      $("play-lesson-label").textContent = `${op.label} • ${title}`;
      $("hud-pilot-badge").textContent = state.pilotName;
      $("hud-q-total").textContent = mission.questions.length;

      const showLayoutBar = mode === "standard";
      $("layout-mode-bar").classList.toggle("hidden", !showLayoutBar);
      $("numpad-grid").classList.toggle("hidden", mode === "scanner");
      $("answer-display").classList.toggle("hidden", mode === "scanner");
      $("scanner-pad").classList.toggle("hidden", mode !== "scanner");

      const needsSpecialKeys = mission.questions.some(
        (pq) =>
          (typeof pq.a === "string" && pq.a.includes("/")) ||
          (typeof pq.a === "number" && (pq.a < 0 || !Number.isInteger(pq.a))) ||
          String(pq.q).includes("/") ||
          String(pq.q).includes(".") ||
          String(pq.q).includes("(-") ||
          String(pq.q).trim().startsWith("-")
      );
      $("pad-special-row").classList.toggle("hidden", !needsSpecialKeys);

      if (bossBattle) {
        $("flight-track").classList.add("hidden");
        $("copilot-corner").classList.add("hidden");
        $("boss-battle-stage").classList.remove("hidden");
        $("boss-name-label").textContent = `👾 ${bossName}`;
        $("boss-pet-slot").innerHTML = window.SVGRenderer.renderPet(state.equipped);
        $("boss-monster-svg").innerHTML = window.SVGRenderer.renderBoss(subLevel);
        $("boss-attack-fx").textContent = "Answer fast to stun the Boss!";
        renderBossBars();
        startBossTimer();
      } else {
        $("boss-battle-stage").classList.add("hidden");
        $("flight-track").classList.remove("hidden");
        $("copilot-corner").classList.remove("hidden");
        $("play-ship-svg").innerHTML = window.SVGRenderer.renderShip(state.equipped);
        $("play-pet-svg").innerHTML = window.SVGRenderer.renderPet(state.equipped);
        renderLayoutModeBar();
        $("pet-speech").textContent =
          mode === "mystery"
            ? "Crack the Mystery Pod! Find ? 🔍"
            : mode === "scanner"
            ? "Alien Scanner ready! True or False? 👽"
            : chillPractice
            ? "Chill Practice! Take your time, no rush! 🌱"
            : "Ready for liftoff! You got this!";
      }

      if (chillPractice) {
        $("hud-timer").textContent = "No Timer 🌱";
      } else {
        $("hud-timer").textContent = "0.0s";
        timerInterval = setInterval(() => {
          if (!mission) return;
          mission.elapsedSec = (Date.now() - mission.startTimeMs) / 1000;
          $("hud-timer").textContent = `${mission.elapsedSec.toFixed(1)}s`;
        }, 100);
      }
    }

    showCurrentQuestion();
  }

  function parseMathPrompt(qText) {
    const m = String(qText || "").trim().match(/^(\d+)\s*([+\-−×÷])\s*(\d+)$/);
    if (!m) return null;
    return { left: m[1], op: m[2] === "-" ? "−" : m[2], right: m[3] };
  }

  function getLayoutPreference() {
    return state.problemLayout || "mix";
  }

  function renderLayoutModeBar() {
    const pref = getLayoutPreference();
    document.querySelectorAll(".layout-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.layout === pref);
    });
  }

  function pickQuestionLayout(q) {
    if (mission && mission.asteroidAttack) return "horizontal";
    const pref = getLayoutPreference();
    if (pref === "horizontal" || pref === "vertical") return pref;
    // "mix": favor vertical slightly more on 2+ digit problems (for carrying/borrowing)
    const parts = parseMathPrompt(q.q);
    const hasMultiDigit = parts && (parts.left.length >= 2 || parts.right.length >= 2);
    const verticalChance = hasMultiDigit ? 0.65 : 0.5;
    return Math.random() < verticalChance ? "vertical" : "horizontal";
  }

  function renderQuestionPrompt() {
    if (!mission) return;
    const q = mission.questions[mission.index];
    const promptEl = $("question-prompt");
    const ansEl = $("answer-display");

    if (mission.mode === "mystery" || mission.mode === "scanner") {
      promptEl.classList.remove("is-vertical");
      ansEl.classList.remove("vertical-aligned");
      promptEl.innerHTML = formatPromptHtml(mission.currentPromptText, false);
      return;
    }

    const strQ = String(q.q).trim();
    const isFracOnly = /^\d+\/\d+$/.test(strQ);
    const hasEquals = strQ.includes("=");
    if (isFracOnly || strQ.includes("/") || hasEquals) {
      promptEl.classList.remove("is-vertical");
      ansEl.classList.remove("vertical-aligned");
      const displayExpr = isFracOnly ? strQ : hasEquals ? strQ : `${strQ} = ?`;
      promptEl.innerHTML = formatPromptHtml(displayExpr, isFracOnly);
      return;
    }

    const parts = parseMathPrompt(q.q);

    if (mission.currentLayout === "vertical" && parts) {
      promptEl.classList.add("is-vertical");
      if (parts.op === "÷") {
        ansEl.classList.remove("vertical-aligned");
        promptEl.innerHTML = `
          <div class="stacked-division">
            <span class="div-divisor">${parts.right}</span>
            <span class="div-dividend">${parts.left}</span>
          </div>
        `;
      } else {
        ansEl.classList.add("vertical-aligned");
        promptEl.innerHTML = `
          <div class="stacked-math">
            <span class="stacked-top">${parts.left}</span>
            <span class="stacked-op">${parts.op}</span>
            <span class="stacked-bottom">${parts.right}</span>
          </div>
        `;
      }
    } else {
      promptEl.classList.remove("is-vertical");
      ansEl.classList.remove("vertical-aligned");
      promptEl.textContent = `${q.q} = ?`;
    }
  }

  function showCurrentQuestion() {
    const q = mission.questions[mission.index];
    mission.input = "";
    mission.locked = false;
    mission.questionStartTimeMs = Date.now();
    mission.currentLayout = pickQuestionLayout(q);

    if (mission.asteroidAttack) {
      $("ast-wave-num").textContent = mission.index + 1;
      $("ast-streak").textContent = mission.streak;
      $("ast-coins").textContent = mission.coinsEarned;
      const strQ = String(q.q).trim();
      const isFracOnly = /^\d+\/\d+$/.test(strQ);
      const hasEquals = strQ.includes("=");
      $("ast-prompt").innerHTML = formatPromptHtml(
        isFracOnly || hasEquals ? strQ : `${strQ} = ?`,
        isFracOnly
      );
      const astHint = $("ast-rule-hint");
      if (q.ruleHint) {
        astHint.textContent = q.ruleHint;
        astHint.classList.remove("hidden");
      } else {
        astHint.classList.add("hidden");
      }
      const astFb = $("ast-feedback");
      astFb.textContent = "Tap the asteroid with the right answer!";
      astFb.className = "ast-feedback";
      spawnAsteroidField();
      return;
    }

    const ruleBanner = $("question-rule-hint");
    if (ruleBanner) {
      if (q.ruleHint) {
        ruleBanner.textContent = q.ruleHint;
        ruleBanner.classList.remove("hidden");
      } else {
        ruleBanner.classList.add("hidden");
      }
    }

    if (mission.mode === "mystery") {
      const mObj = buildMysteryPrompt(q);
      mission.currentPromptText = mObj.text;
      mission.currentExpected = mObj.expected;
      mission.currentFullEq = mObj.fullEq;
    } else if (mission.mode === "scanner") {
      const sObj = buildScannerStatement(q);
      mission.currentPromptText = sObj.text;
      mission.currentExpectedBool = sObj.expectedBool;
      mission.currentFullEq = sObj.fullEq;
    } else {
      mission.currentExpected = q.a;
      mission.currentFullEq = String(q.q).includes("=") ? `${q.q} (x = ${q.a})` : `${q.q} = ${q.a}`;
    }

    $("hud-q-num").textContent = mission.index + 1;
    $("hud-streak").textContent = mission.streak;
    $("hud-coins").textContent = mission.coinsEarned;

    if (!mission.bossBattle) {
      const pct = Math.round((mission.index / mission.questions.length) * 100);
      $("flight-progress-bar").style.width = `${pct}%`;
      $("flight-craft").style.left = `${pct}%`;
    }

    renderQuestionPrompt();
    updateAnswerDisplay();
    const fb = $("feedback-banner");
    fb.textContent = "";
    fb.className = "feedback-banner";
  }

  function updateAnswerDisplay() {
    const disp = $("answer-display");
    if (!mission || mission.input === "") {
      disp.textContent = "?";
      disp.classList.add("empty");
    } else {
      disp.textContent = mission.input;
      disp.classList.remove("empty");
    }
  }

  function triggerPetReaction(animClass, targetEl) {
    const petEl = targetEl || $("play-pet-svg");
    if (!petEl) return;
    petEl.classList.remove("pet-jump", "pet-flip", "pet-encourage", "pet-typing");
    void petEl.offsetWidth;
    petEl.classList.add(animClass);
  }

  function handlePadInput(key) {
    if (!mission || mission.locked) return;
    if (key === "clear") {
      mission.input = "";
      updateAnswerDisplay();
      return;
    }
    if (key === "back") {
      mission.input = mission.input.slice(0, -1);
      updateAnswerDisplay();
      return;
    }
    if (key === "submit") {
      submitAnswer();
      return;
    }
    if (key === "-") {
      if (mission.input.startsWith("-")) {
        mission.input = mission.input.slice(1);
      } else if (mission.input.length < 7) {
        mission.input = "-" + mission.input;
      }
      window.SoundFX.click();
      updateAnswerDisplay();
      return;
    }
    if (key === "/") {
      if (/\d/.test(mission.input) && !mission.input.includes("/") && !mission.input.includes(".") && mission.input.length < 7) {
        mission.input += "/";
        window.SoundFX.click();
        updateAnswerDisplay();
      }
      return;
    }
    if (key === ".") {
      if (!mission.input.includes(".") && !mission.input.includes("/") && mission.input.length < 7) {
        mission.input = mission.input === "" || mission.input === "-" ? `${mission.input}0.` : `${mission.input}.`;
        window.SoundFX.click();
        updateAnswerDisplay();
      }
      return;
    }
    if (/^\d$/.test(key) && mission.input.length < 8) {
      mission.input += key;
      window.SoundFX.click();
      updateAnswerDisplay();
      triggerPetReaction("pet-typing");
      const cheerHints = [
        "Ooh, nice thinking! 💭",
        "You got this! 🚀",
        "Looking good! ⭐",
        "Tap LAUNCH when ready! 🎯"
      ];
      $("pet-speech").textContent = cheerHints[mission.input.length % cheerHints.length];
    }
  }

  function getModeMasteryDelta(isCorrect, isFast) {
    if (mission.mode === "scanner") {
      return isCorrect ? (isFast ? 8 : 5) : 5;
    }
    if (mission.mode === "mystery") {
      return isCorrect ? (isFast ? 13 : 8) : 7;
    }
    return isCorrect ? MASTERY_CORRECT_BASE + (isFast ? MASTERY_FAST_BONUS : 0) : MASTERY_WRONG_PENALTY;
  }

  function submitScannerAnswer(chosenBool) {
    if (!mission || mission.locked || mission.mode !== "scanner") return;
    evaluateAnswer(chosenBool === mission.currentExpectedBool, chosenBool ? "TRUE" : "FALSE");
  }

  function submitAnswer() {
    if (!mission || mission.locked || mission.input === "" || mission.mode === "scanner") return;
    if (mission.input === "-" || mission.input.endsWith("/") || mission.input.endsWith(".")) return;
    const raw = mission.input.trim();
    evaluateAnswer(isAnswerMatch(raw, mission.currentExpected), raw);
  }

  function evaluateAnswer(isCorrect, userDisplayVal) {
    mission.locked = true;

    const q = mission.questions[mission.index];
    const qTimeSec = Number(Math.max(0.2, (Date.now() - mission.questionStartTimeMs) / 1000).toFixed(1));

    const prevStat = state.questionStats[q.id] || {
      correct: 0,
      wrong: 0,
      bestTimeSec: null,
      lastTimeSec: null,
      masteryPoints: 0,
      lastWrong: false
    };
    prevStat.lastTimeSec = qTimeSec;
    state.totalAttempted += 1;

    const fb = $("feedback-banner");
    const qCard = $("question-card");
    const petTarget = mission.bossBattle ? $("boss-pet-slot") : $("play-pet-svg");

    if (isCorrect) {
      mission.correct += 1;
      mission.streak += 1;
      state.totalCorrect += 1;
      if (mission.streak > state.bestStreak) state.bestStreak = mission.streak;
      prevStat.correct += 1;
      prevStat.lastWrong = false;
      prevStat.bestTimeSec =
        typeof prevStat.bestTimeSec === "number" ? Math.min(prevStat.bestTimeSec, qTimeSec) : qTimeSec;

      const isFast = qTimeSec < 3.0;
      const gained = getModeMasteryDelta(true, isFast);
      prevStat.masteryPoints = Math.min(MASTERY_MAX, (prevStat.masteryPoints || 0) + gained);

      const bonus = mission.streak >= 3 ? 3 : 2;
      mission.coinsEarned += bonus;
      state.coins += bonus;

      window.SoundFX.correct(mission.streak);
      const speedTag = isFast ? "⚡ Fast!" : "";
      fb.textContent =
        mission.streak >= 3
          ? `Awesome (${qTimeSec}s ${speedTag})! 🔥 +${gained} Mastery (${prevStat.masteryPoints}/50) • +${bonus} 🪙`
          : `Good job (${qTimeSec}s ${speedTag})! +${gained} Mastery (${prevStat.masteryPoints}/50) • +${bonus} 🪙`;
      fb.className = "feedback-banner ok";

      if (mission.bossBattle) {
        const superDmg = mission.streak >= 3 ? 10 : 0;
        const dmg = (isFast ? 30 : 20) + superDmg;
        mission.bossHp = Math.max(0, mission.bossHp - dmg);
        mission.bossChargePct = 0; // stun/reset boss timer
        const bossEl = $("boss-monster-svg");
        if (bossEl) {
          bossEl.classList.remove("boss-hit");
          void bossEl.offsetWidth;
          bossEl.classList.add("boss-hit");
        }
        $("boss-attack-fx").textContent =
          superDmg > 0
            ? `⚡ PET SUPER! -${dmg} Boss HP!`
            : isFast
            ? `💥 CRIT HIT! -${dmg} Boss HP!`
            : `🎯 Direct Hit! -${dmg} Boss HP!`;
        renderBossBars();
      } else {
        const craftEl = $("flight-craft");
        if (craftEl) {
          craftEl.classList.remove("ship-firing");
          void craftEl.offsetWidth;
          craftEl.classList.add("ship-firing");
        }
      }

      if (mission.streak >= 3) {
        triggerPetReaction("pet-flip", petTarget);
        $("pet-speech").textContent = [
          `MEGA FLIP! ${mission.streak} in a row! 🌟`,
          `Unstoppable, ${state.pilotName}! 🔥`,
          `Woohoo! Super flip! 🐾`
        ][mission.streak % 3];
      } else {
        triggerPetReaction("pet-jump", petTarget);
        $("pet-speech").textContent = [
          "Good job! 🎉",
          "Awesome math! ⭐",
          "Way to go! 🚀",
          "Nice jump! 🐾"
        ][(mission.index + mission.correct) % 4];
      }
    } else {
      mission.streak = 0;
      prevStat.wrong += 1;
      prevStat.lastWrong = true;
      const lost = getModeMasteryDelta(false, false);
      prevStat.masteryPoints = Math.max(0, (prevStat.masteryPoints || 0) - lost);

      window.SoundFX.wrong();
      triggerPetReaction("pet-encourage", petTarget);
      qCard.classList.remove("shake");
      void qCard.offsetWidth;
      qCard.classList.add("shake");

      if (mission.bossBattle) {
        mission.petHp = Math.max(0, mission.petHp - 15);
        mission.bossChargePct = 0;
        const bossEl = $("boss-monster-svg");
        if (bossEl) {
          bossEl.classList.remove("boss-strike");
          void bossEl.offsetWidth;
          bossEl.classList.add("boss-strike");
        }
        $("boss-attack-fx").textContent = `💥 Boss counter-strike! -15 Pet HP!`;
        renderBossBars();
      }

      const rightLabel =
        mission.mode === "scanner"
          ? `${mission.currentPromptText} is ${mission.currentExpectedBool ? "TRUE" : "FALSE"} (${mission.currentFullEq})`
          : mission.mode === "mystery"
          ? `${mission.currentFullEq} (answer: ${mission.currentExpected})`
          : `${q.q} = ${q.a}`;

      fb.textContent = `Not quite — ${rightLabel} (-${lost} Mastery → ${prevStat.masteryPoints}/50)`;
      fb.className = "feedback-banner bad";
      $("pet-speech").textContent = `Nice try! ${mission.currentFullEq}. Keep going!`;
    }

    state.questionStats[q.id] = prevStat;
    mission.results.push({
      q: mission.mode === "standard" ? q.q : mission.currentPromptText,
      expected: mission.mode === "scanner" ? (mission.currentExpectedBool ? "TRUE" : "FALSE") : mission.currentExpected,
      given: userDisplayVal,
      isCorrect,
      timeSec: qTimeSec
    });
    saveState();
    renderTopBar();

    setTimeout(() => {
      if (!mission) return;
      if (mission.bossBattle && (mission.bossHp <= 0 || mission.petHp <= 0)) {
        finishMission();
        return;
      }
      mission.index += 1;
      if (mission.index >= mission.questions.length) {
        if (mission.bossBattle && mission.bossHp > 0 && mission.petHp > 0) {
          // Cycle sub-lesson questions until Boss or Pet hits 0 HP
          mission.questions.push(...buildQuestionQueue(getSubLesson(mission.opKey, mission.subId), 10));
          $("hud-q-total").textContent = mission.questions.length;
        } else {
          finishMission();
          return;
        }
      }
      showCurrentQuestion();
    }, isCorrect ? 600 : 1250);
  }

  function finishMission() {
    clearInterval(timerInterval);
    clearInterval(asteroidInterval);
    clearInterval(bossInterval);
    mission.elapsedSec = Math.max(0.5, (Date.now() - mission.startTimeMs) / 1000);
    const total = mission.results.length || mission.questions.length;
    $("flight-progress-bar").style.width = "100%";
    $("flight-craft").style.left = "100%";

    if (mission.asteroidAttack && mission.shields > 0 && mission.correct === mission.questions.length) {
      mission.coinsEarned += 10;
      state.coins += 10;
    }

    if (mission.bossBattle && mission.bossHp <= 0) {
      mission.coinsEarned += 15;
      state.coins += 15;
      state.bossWins = (state.bossWins || 0) + 1;
    }

    // Claim daily launch bonus once per calendar day per kid profile
    const dailyReward = checkAndAwardDailyBonus();
    if (dailyReward) {
      mission.coinsEarned += dailyReward.bonusCoins;
    }

    // Claim any newly reached Battle Pass tiers (coins, items, ships, pets) & sync badges
    const newlyUnlocked = claimEligibleBattlePassTiers();
    syncEarnedBadges(state);

    if (newlyUnlocked.length > 0) {
      window.SoundFX.unlock();
    } else {
      window.SoundFX.missionComplete();
    }

    const interval = Math.max(1, Math.min(200, Number(state.bonusProblemsInterval) || 20));
    state.bonusCorrectProgress = (state.bonusCorrectProgress || 0) + (mission.correct || 0);
    const beatMission = didBeatMission(mission, total);

    bonusPassAvailable = false;
    autoLaunchBonusPending = false;
    if (
      beatMission &&
      state.bonusCorrectProgress >= interval &&
      window.MiniGameLab &&
      window.MiniGameLab.getGames({ excludeLabOnly: true }).length > 0
    ) {
      bonusPassAvailable = true;
      state.bonusCorrectProgress = 0;
    }

    // Save leaderboard entry to shared family leaderboard
    root.sharedLeaderboard.push({
      id: `run_${Date.now()}`,
      profileId: root.activeKidId,
      name: state.pilotName,
      operation: mission.opKey,
      subLessonTitle: mission.subTitle,
      correct: mission.correct,
      total,
      elapsedSec: Number(mission.elapsedSec.toFixed(1)),
      chillPractice: !!mission.chillPractice,
      isNpc: false
    });
    // Keep top 60 local runs across both kids
    if (root.sharedLeaderboard.length > 60) {
      root.sharedLeaderboard = root.sharedLeaderboard.slice(-60);
    }
    saveState();
    renderTopBar();

    // Render summary
    document.documentElement.classList.remove("in-mission-lock");
    document.body.classList.remove("in-mission");
    document.body.classList.remove("in-arcade");
    window.scrollTo(0, 0);
    syncAppViewportVars();
    $("mission-play-view").classList.add("hidden");
    $("asteroid-arcade-view").classList.add("hidden");
    $("mission-summary-view").classList.remove("hidden");

    $("summary-pet-svg").innerHTML = window.SVGRenderer.renderPet(state.equipped);
    $("summary-heading").textContent = mission.asteroidAttack
      ? mission.shields <= 0
        ? "Shields Down! 🛡️"
        : "Asteroids Cleared! ☄️🌟"
      : mission.bossBattle
      ? mission.bossHp <= 0
        ? `${mission.bossName} Defeated! 🏆👾`
        : "Pet Needs Rest! 🛡️"
      : mission.correct === total
      ? "Perfect Mission! 🌟"
      : "Mission Complete! 🚀";
    $("summary-sub").textContent = `${mission.opLabel} • ${mission.subTitle}`;

    $("sum-correct").textContent = `${mission.correct} / ${total}`;
    $("sum-time").textContent = `${mission.elapsedSec.toFixed(1)}s`;
    const spc = mission.correct > 0 ? (mission.elapsedSec / mission.correct).toFixed(2) + "s" : "—";
    $("sum-speed").textContent = spc;
    $("sum-coins").textContent = `+${mission.coinsEarned} 🪙`;

    const unlockCallout = $("new-unlock-callout");
    if (newlyUnlocked.length > 0) {
      const names = newlyUnlocked.map((u) => `${u.icon} ${u.name} (${u.subtitle})`).join(" • ");
      unlockCallout.textContent = `🎉 BATTLE PASS UNLOCK! ${names}`;
      unlockCallout.classList.remove("hidden");
    } else {
      unlockCallout.classList.add("hidden");
    }

    // Queue Mystery Egg, Mystery Ship Crate, and Daily Launch Bonus reveals sequentially
    revealQueue = [];
    newlyUnlocked.forEach((tier) => {
      if (tier.kind === "pet") {
        const petObj = window.GAME_REWARDS.pets.find((p) => p.id === tier.id);
        if (petObj) revealQueue.push({ kind: "pet", obj: petObj });
      } else if (tier.kind === "ship") {
        const shipObj = window.GAME_REWARDS.ships.find((s) => s.id === tier.id);
        if (shipObj) revealQueue.push({ kind: "ship", obj: shipObj });
      }
    });
    if (dailyReward) {
      revealQueue.push({ kind: "daily", reward: dailyReward });
    }
    const hasModalReveal = revealQueue.length > 0;
    if (hasModalReveal) {
      playNextReveal();
    }

    const reviewList = $("summary-review-list");
    reviewList.innerHTML = mission.results
      .map(
        (r) => `
        <div class="review-item ${r.isCorrect ? "ok" : "bad"}">
          <span><strong>${escapeHtml(r.q)}</strong> = ${escapeHtml(r.expected)}</span>
          <span>${r.isCorrect ? `✓ ${r.timeSec}s` : `✗ (${escapeHtml(r.given)})`}</span>
        </div>`
      )
      .join("");

    renderSummaryVarietyNudge(mission, total, hasModalReveal);

    const bonusCard = $("summary-bonus-card");
    const bonusGrid = $("summary-bonus-grid");
    const progressCard = $("summary-bonus-progress-card");
    if (bonusCard && bonusPassAvailable) {
      $("summary-bonus-title").textContent = "🕹️ Pick a Mini-Game!";
      renderBonusPickerButtons(bonusGrid);
      if (state.autoPlayBonusGame) {
        $("summary-bonus-msg").textContent =
          "Auto-open is ON! Pick your bonus mini-game below (win up to 50 🪙)!";
        bonusCard.classList.remove("hidden");
        if (hasModalReveal) {
          autoLaunchBonusPending = true;
        } else {
          clearTimeout(autoLaunchTimerId);
          autoLaunchTimerId = setTimeout(() => {
            if (bonusPassAvailable && $("mission-summary-view") && !$("mission-summary-view").classList.contains("hidden")) {
              openBonusPickerModal();
            }
          }, 350);
        }
      } else {
        $("summary-bonus-msg").textContent =
          "Pick any mini-game below for 1 free run until you lose (earn up to 50 🪙) — then beat more math to earn your next pick!";
        bonusCard.classList.remove("hidden");
      }
      if (progressCard) progressCard.classList.add("hidden");
    } else {
      if (bonusCard) bonusCard.classList.add("hidden");
      if (progressCard) {
        const curProgress = Math.max(0, state.bonusCorrectProgress || 0);
        const pct = Math.min(100, Math.round((curProgress / interval) * 100));
        const remaining = Math.max(0, interval - curProgress);
        $("summary-bonus-progress-ratio").textContent = `${curProgress} / ${interval}`;
        $("summary-bonus-progress-fill").style.width = `${pct}%`;
        $("summary-bonus-progress-msg").textContent =
          remaining > 0
            ? `Solve ${remaining} more correct math problem${remaining === 1 ? "" : "s"} to earn a Bonus Mini-Game!`
            : "Bonus meter full! Beat any mission (50%+ / win) to unlock your Bonus Mini-Game!";
        progressCard.classList.remove("hidden");
      }
    }
  }

  function getOpMasterySummary(opKey) {
    const op = getLesson(opKey);
    const unlockedSubs = op.subLessons.filter((s) => !isSubLessonLocked(s.id));
    const lockedSubs = op.subLessons.filter((s) => isSubLessonLocked(s.id));
    let totalUnlockedFacts = 0;
    let masteredUnlockedFacts = 0;
    let highestLevelActive = 1;

    unlockedSubs.forEach((sub) => {
      let subMastered = 0;
      sub.problems.forEach((p) => {
        totalUnlockedFacts += 1;
        if (isProblemMastered(p.id)) {
          masteredUnlockedFacts += 1;
          subMastered += 1;
        }
      });
      if (subMastered > 0 && sub.level > highestLevelActive) {
        highestLevelActive = sub.level;
      }
    });

    const pct = totalUnlockedFacts > 0 ? Math.round((masteredUnlockedFacts / totalUnlockedFacts) * 100) : 0;
    return {
      opKey,
      label: op.label,
      unlockedCount: unlockedSubs.length,
      lockedCount: lockedSubs.length,
      pct,
      highestLevelActive
    };
  }

  function estimateGradeLabel(maxLevel) {
    if (maxLevel <= 2) return "1st–2nd Grade";
    if (maxLevel <= 5) return "2nd–3rd Grade";
    if (maxLevel <= 8) return "3rd–4th Grade";
    if (maxLevel <= 11) return "5th Grade";
    return "6th Grade+";
  }

  function renderSummaryVarietyNudge(completedMission, totalQ, hasBlockingModal) {
    const nudgeCard = $("summary-variety-nudge");
    const msgEl = $("summary-nudge-msg");
    const switchBtn = $("nudge-switch-btn");
    if (!nudgeCard || !msgEl || !switchBtn) return;

    missionsSinceVarietyNudge += 1;
    suggestedVarietyOp = null;

    if (hasBlockingModal || missionsSinceVarietyNudge < 3) {
      nudgeCard.classList.add("hidden");
      return;
    }

    const currSummary = getOpMasterySummary(completedMission.opKey);
    const accuracy = totalQ > 0 ? completedMission.correct / totalQ : 0;
    const spc = completedMission.correct > 0 ? completedMission.elapsedSec / completedMission.correct : 99;
    const isCrushingIt = currSummary.pct >= 70 || (accuracy >= 0.9 && spc <= 3.2);

    const kidRuns = root.sharedLeaderboard.filter((e) => !e.isNpc && e.profileId === root.activeKidId);
    const lastThree = kidRuns.slice(-3);
    const isSameOpStreak =
      lastThree.length >= 3 && lastThree.every((r) => r.operation === completedMission.opKey);

    if (!isCrushingIt && !isSameOpStreak) {
      nudgeCard.classList.add("hidden");
      return;
    }

    // Find other operations with unlocked lessons, preferring least mastered
    const altOps = OPS_ORDER.filter((k) => k !== completedMission.opKey)
      .map(getOpMasterySummary)
      .filter((s) => s.unlockedCount > 0)
      .sort((a, b) => a.pct - b.pct);

    const bestAlt = altOps[0] || null;
    const gradeLabel = estimateGradeLabel(
      Math.max(currSummary.highestLevelActive, completedMission.subLevel || 1)
    );

    if (bestAlt && bestAlt.pct < 75) {
      suggestedVarietyOp = bestAlt.opKey;
      msgEl.textContent = isCrushingIt
        ? `🌟 Awesome flying! Looks like you're operating around a ${gradeLabel} level and cruising in ${currSummary.label} — try ${bestAlt.label} next to keep growing!`
        : `🌈 Mix it up! You've done 3 ${currSummary.label} missions in a row — jump into ${bestAlt.label} to keep your skills balanced!`;
      switchBtn.textContent = `Try ${bestAlt.label} ▶`;
      nudgeCard.classList.remove("hidden");
      missionsSinceVarietyNudge = 0;
      return;
    }

    if (currSummary.lockedCount > 0 && isCrushingIt) {
      suggestedVarietyOp = completedMission.opKey;
      msgEl.textContent = `🚀 You're ready for something harder! You're flying at a ${gradeLabel} level in ${currSummary.label} — ask a parent to unlock a locked 🔒 challenge!`;
      switchBtn.textContent = `See ${currSummary.label} Lessons 🔓 ▶`;
      nudgeCard.classList.remove("hidden");
      missionsSinceVarietyNudge = 0;
      return;
    }

    nudgeCard.classList.add("hidden");
  }

  let hatchReadyToClose = false;
  let revealQueue = [];

  function playNextReveal() {
    if (!revealQueue || revealQueue.length === 0) {
      if (autoLaunchBonusPending && bonusPassAvailable) {
        autoLaunchBonusPending = false;
        openBonusPickerModal();
      }
      return;
    }
    const nextItem = revealQueue.shift();
    if (nextItem.kind === "pet") {
      triggerMysteryReveal("pet", nextItem.obj);
    } else if (nextItem.kind === "ship") {
      triggerMysteryReveal("ship", nextItem.obj);
    } else if (nextItem.kind === "daily") {
      showDailyBonusModal(nextItem.reward);
    }
  }

  function showDailyBonusModal(reward) {
    const modal = $("daily-bonus-modal");
    if (!modal || !reward) return;
    $("daily-bonus-coins").textContent = `+${reward.bonusCoins} 🪙`;
    $("daily-bonus-msg").textContent =
      `Awesome job today, ${state.pilotName}! Thanks for flying — come back tomorrow to grow your streak!`;
    $("daily-streak-badge").textContent =
      reward.dailyStreak === 1
        ? "🔥 Day 1 Streak Started!"
        : `🔥 ${reward.dailyStreak}-Day Launch Streak!`;
    modal.classList.remove("hidden");
    window.SoundFX.unlock();
  }

  function closeDailyBonusModal() {
    const modal = $("daily-bonus-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    playNextReveal();
  }

  function triggerMysteryReveal(kind, rewardObj) {
    const modal = $("egg-hatch-modal");
    const stage = $("hatch-stage");
    const title = $("hatch-title");
    const sub = $("hatch-subtitle");
    const closeBtn = $("hatch-close-btn");
    const tapHint = $("hatch-tap-hint");
    const isShip = kind === "ship";

    hatchReadyToClose = false;
    modal.classList.remove("hidden", "hatch-ready");
    closeBtn.classList.add("hidden");
    if (tapHint) tapHint.classList.add("hidden");
    stage.className = isShip ? "hatch-stage crate-shaking" : "hatch-stage egg-shaking";
    stage.innerHTML = isShip
      ? window.SVGRenderer.renderShipCrate(rewardObj.id, false)
      : window.SVGRenderer.renderEgg(rewardObj.id, false);
    title.textContent = isShip ? "Hey, Mystery Ship! 📦" : "A Mystery Egg Is Hatching! 🥚";
    sub.textContent = isShip ? "Unlocking hardware crate..." : "Keep watching...";

    setTimeout(() => {
      if (modal.classList.contains("hidden")) return;
      stage.innerHTML = isShip
        ? window.SVGRenderer.renderShipCrate(rewardObj.id, true)
        : window.SVGRenderer.renderEgg(rewardObj.id, true);
      title.textContent = isShip ? "Crate Powering Open! ⚡" : "It's Cracking Open! ✨";
      window.SoundFX.click();
    }, 850);

    setTimeout(() => {
      if (modal.classList.contains("hidden")) return;
      stage.className = isShip ? "hatch-stage ship-popped" : "hatch-stage pet-popped";
      stage.innerHTML = isShip
        ? window.SVGRenderer.renderShip({ ...state.equipped, shipId: rewardObj.id })
        : window.SVGRenderer.renderPet({ ...state.equipped, petId: rewardObj.id });
      title.textContent = isShip ? `🚀 Meet ${rewardObj.name}!` : `🎉 Meet ${rewardObj.name}!`;
      sub.textContent = isShip
        ? `${rewardObj.tagline} — Unlocked and ready to fly with ${state.pilotName}!`
        : `${rewardObj.tagline} — Hatched and ready to fly with ${state.pilotName}!`;
      closeBtn.textContent = isShip ? "Awesome! Take It Flying 🚀" : "Awesome! Take Them Flying 🚀";
      closeBtn.classList.remove("hidden");
      if (tapHint) tapHint.classList.remove("hidden");
      modal.classList.add("hatch-ready");
      hatchReadyToClose = true;
      window.SoundFX.unlock();
    }, 1750);
  }

  function closeEggHatchModal() {
    const modal = $("egg-hatch-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    hatchReadyToClose = false;
    modal.classList.add("hidden");
    modal.classList.remove("hatch-ready");
    playNextReveal();
  }

  function exitMissionToMenu(options) {
    const opts = options || {};
    clearInterval(timerInterval);
    clearInterval(asteroidInterval);
    clearInterval(bossInterval);
    clearTimeout(autoLaunchTimerId);
    autoLaunchTimerId = null;
    autoLaunchBonusPending = false;
    mission = null;
    bonusPassAvailable = false;
    closeBonusPickerModal();
    if ($("summary-bonus-card")) $("summary-bonus-card").classList.add("hidden");
    if ($("summary-bonus-progress-card")) $("summary-bonus-progress-card").classList.add("hidden");
    document.documentElement.classList.remove("in-mission-lock");
    document.body.classList.remove("in-mission");
    document.body.classList.remove("in-arcade");
    window.scrollTo(0, 0);
    syncAppViewportVars();
    $("mission-play-view").classList.add("hidden");
    $("asteroid-arcade-view").classList.add("hidden");
    $("mission-summary-view").classList.add("hidden");
    $("mission-select-view").classList.remove("hidden");
    if (!opts.skipHistory) ensureHomeHistory();
    renderPlayHome();
    flushSwUpdateNotice();
  }

  // ---------- Hangar & Customization ----------
  function getShowcaseEquipped() {
    if (!hangarPreview || !hangarPreview.key || !hangarPreview.item) {
      return { ...state.equipped };
    }
    return { ...state.equipped, [hangarPreview.key]: hangarPreview.item.id };
  }

  function triggerHangarWeaponPreview() {
    const fxSvg = $("hangar-weapon-fx");
    if (!fxSvg) return;
    const showcased = getShowcaseEquipped();
    const weapon =
      window.GAME_REWARDS.shipWeapons.find((w) => w.id === showcased.shipWeaponId) ||
      window.GAME_REWARDS.shipWeapons[0];
    const fx = renderWeaponAttackMarkup(weapon.id, 186, 60, 256, 60, weapon.color);
    fxSvg.setAttribute("viewBox", "0 0 260 120");
    fxSvg.innerHTML = fx.svgContent;
    fxSvg.classList.remove("hidden");
    setTimeout(() => {
      fxSvg.classList.add("hidden");
      fxSvg.innerHTML = "";
    }, fx.durationMs);
  }

  function attemptPurchaseAndEquip(item, equipKey) {
    if (!item || !item.cost) return false;
    if (state.coins >= item.cost) {
      state.coins -= item.cost;
      if (!state.unlockedItems.includes(item.id)) {
        state.unlockedItems.push(item.id);
      }
      if (equipKey) {
        state.equipped[equipKey] = item.id;
      }
      hangarPreview = null;
      window.SoundFX.unlock();
      saveState();
      renderTopBar();
      renderPlayHome();
      renderHangar();
      return true;
    }
    window.SoundFX.wrong();
    hangarPreview = { key: equipKey, item, shortCoinsMsg: `Need ${item.cost - state.coins} more 🪙 for ${item.name}!` };
    renderHangar();
    return false;
  }

  function renderHangar() {
    const rewards = window.GAME_REWARDS;
    const allShips = [...rewards.ships, ...(rewards.shopShips || [])];
    const allPets = [...rewards.pets, ...(rewards.shopPets || [])];
    const showcaseEquipped = getShowcaseEquipped();
    const shipObj = allShips.find((s) => s.id === showcaseEquipped.shipId) || rewards.ships[0];
    const petObj = allPets.find((p) => p.id === showcaseEquipped.petId) || rewards.pets[0];
    const paintObj = rewards.shipPaints.find((p) => p.id === showcaseEquipped.shipPaintId) || rewards.shipPaints[0];
    const weaponObj = rewards.shipWeapons.find((w) => w.id === showcaseEquipped.shipWeaponId) || rewards.shipWeapons[0];

    $("hangar-ship-preview").innerHTML = window.SVGRenderer.renderShip(showcaseEquipped);
    $("hangar-pet-preview").innerHTML = window.SVGRenderer.renderPet(showcaseEquipped);
    $("hangar-ship-name").textContent = shipObj.name;
    if ($("hangar-ship-loadout")) {
      $("hangar-ship-loadout").textContent = `${paintObj.name} • ${weaponObj.name}`;
    }
    $("hangar-pet-name").textContent = petObj.name;
    $("hangar-total-solved").textContent = state.totalCorrect;

    const moodVal = Math.max(0, Math.min(100, state.petHappiness ?? 65));
    const moodWord = moodVal >= 95 ? "Overjoyed!" : moodVal >= 75 ? "Super Happy!" : moodVal >= 45 ? "Happy" : "Hungry";
    if ($("hangar-pet-mood")) {
      $("hangar-pet-mood").textContent = `💖 Mood: ${moodVal}% (${moodWord})`;
    }

    // Preview banner + weapon test button inside sticky dock
    const previewBanner = $("hangar-preview-banner");
    const previewLabel = $("hangar-preview-label");
    const previewBuyBtn = $("hangar-preview-buy-btn");
    const previewResetBtn = $("hangar-preview-reset-btn");
    const testWeaponBtn = $("hangar-test-weapon-btn");
    const showTestWeapon =
      (activeCustomTab === "ship" && activeShipCategory === "shipWeaponId") ||
      (hangarPreview && hangarPreview.key === "shipWeaponId");

    if (testWeaponBtn) {
      testWeaponBtn.classList.toggle("hidden", !showTestWeapon);
    }

    if (previewBanner && previewLabel && previewBuyBtn && previewResetBtn) {
      if (hangarPreview && hangarPreview.item) {
        const pv = hangarPreview.item;
        previewBanner.classList.remove("hidden");
        previewLabel.textContent = hangarPreview.shortCoinsMsg
          ? hangarPreview.shortCoinsMsg
          : pv.bpExclusive
          ? `👁️ Previewing ${pv.name} — Battle Pass Tier ${pv.battlePassTier}`
          : pv.unlockAt
          ? `👁️ Previewing ${pv.name} — Unlocks at ${pv.unlockAt} ⭐`
          : `👁️ Previewing ${pv.name}`;
        if (pv.cost > 0 && !state.unlockedItems.includes(pv.id)) {
          previewBuyBtn.classList.remove("hidden");
          previewBuyBtn.textContent =
            state.coins >= pv.cost ? `Buy ${pv.cost} 🪙` : `Need ${pv.cost - state.coins} 🪙`;
        } else {
          previewBuyBtn.classList.add("hidden");
        }
        previewResetBtn.classList.remove("hidden");
      } else if (showTestWeapon) {
        previewBanner.classList.remove("hidden");
        previewLabel.textContent = `⚡ Active Weapon: ${weaponObj.name}`;
        previewBuyBtn.classList.add("hidden");
        previewResetBtn.classList.add("hidden");
      } else {
        previewBanner.classList.add("hidden");
      }
    }

    // Pilot Rank & Badges
    syncEarnedBadges(state);
    const rankBanner = $("hangar-rank-banner");
    const badgesGrid = $("hangar-badges-grid");
    if (rankBanner) {
      const { current, next } = getPilotRank(state.totalCorrect);
      const nextText = next
        ? `${next.minCorrect - state.totalCorrect} more ⭐ to ${next.icon} ${escapeHtml(next.title)}`
        : "Highest Galaxy Rank Reached! 🌟";
      rankBanner.innerHTML = `
        <div class="rank-title-group">
          <span class="rank-icon-big">${current.icon}</span>
          <div>
            <div style="font-weight:800; font-size:1.05rem;">Rank: ${escapeHtml(current.title)}</div>
            <div class="muted" style="font-size:0.8rem;">${nextText}</div>
          </div>
        </div>
        <span class="badge">${(state.earnedBadges || []).length}/${(rewards.badges || []).length} Badges</span>
      `;
    }
    if (badgesGrid && Array.isArray(rewards.badges)) {
      const earnedSet = new Set(state.earnedBadges || []);
      badgesGrid.innerHTML = rewards.badges
        .map((b) => {
          const got = earnedSet.has(b.id);
          return `
            <div class="badge-chip ${got ? "earned" : "locked"}">
              <span class="badge-chip-ico">${got ? b.icon : "🔒"}</span>
              <div>
                <div class="badge-chip-title">${escapeHtml(b.name)}</div>
                <div class="badge-chip-desc">${escapeHtml(b.desc)}</div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // Unlock Track (inside Ranks tab)
    const trackGrid = $("unlock-track-grid");
    trackGrid.innerHTML = "";
    getAllUnlockMilestones().forEach((item) => {
      const unlocked = isMilestoneUnlocked(item);
      const equipped =
        (item.kind === "ship" && state.equipped.shipId === item.id) ||
        (item.kind === "pet" && state.equipped.petId === item.id);

      const node = document.createElement("div");
      node.className = `track-node ${unlocked ? "unlocked" : "locked"}`;
      let previewSvg = "";
      let displayName = item.name;

      if (item.kind === "ship") {
        if (unlocked) {
          previewSvg = window.SVGRenderer.renderShip({ ...state.equipped, shipId: item.id });
        } else {
          previewSvg = window.SVGRenderer.renderShipCrate(item.id, false);
          displayName = "Mystery Ship";
        }
      } else if (unlocked) {
        previewSvg = window.SVGRenderer.renderPet({ ...state.equipped, petId: item.id });
      } else {
        previewSvg = window.SVGRenderer.renderEgg(item.id, false);
        displayName = "Mystery Egg";
      }

      node.innerHTML = `
        ${previewSvg}
        <div><strong>${displayName}</strong></div>
        <div class="muted" style="font-size:0.75rem;">${item.kind === "ship" ? (unlocked ? "Spaceship" : "Ship Crate") : unlocked ? "Space Pet" : "Pet Egg"}</div>
        <div style="margin-top:6px;">
          ${
            unlocked
              ? `<button class="pill-tab-btn ${equipped ? "active" : ""}" style="width:100%">${
                  equipped ? "Equipped ✓" : "Equip"
                }</button>`
              : `<span class="badge">${item.kind === "pet" ? `Hatch at ${item.unlockAt} ⭐` : `Open at ${item.unlockAt} ⭐`}</span>`
          }
        </div>
      `;

      if (unlocked) {
        node.querySelector("button").addEventListener("click", () => {
          window.SoundFX.click();
          if (item.kind === "ship") state.equipped.shipId = item.id;
          else state.equipped.petId = item.id;
          hangarPreview = null;
          saveState();
          renderHangar();
        });
      }
      trackGrid.appendChild(node);
    });

    const isRanks = activeCustomTab === "ranks";
    const ranksPanel = $("hangar-ranks-panel");
    const content = $("hangar-custom-content");
    const catPillsEl = $("hangar-category-pills");
    if (ranksPanel) ranksPanel.classList.toggle("hidden", !isRanks);
    if (content) content.classList.toggle("hidden", isRanks);

    if (isRanks) {
      if (catPillsEl) catPillsEl.classList.add("hidden");
      return;
    }

    content.innerHTML = "";

    // Care tab: Treats & Toys
    if (activeCustomTab === "treats") {
      if (catPillsEl) catPillsEl.classList.add("hidden");
      const triggerHangarPetJoy = (reactionText, moodGain) => {
        state.petHappiness = Math.min(100, (state.petHappiness ?? 65) + moodGain);
        state.petTreatsGiven = (state.petTreatsGiven || 0) + 1;
        syncEarnedBadges(state);
        saveState();
        renderTopBar();
        renderHangar();
        const bubble = $("hangar-pet-reaction");
        if (bubble) {
          bubble.textContent = reactionText;
          bubble.classList.remove("hidden");
        }
        triggerPetReaction("pet-flip", $("hangar-pet-preview"));
      };

      const treatsTitle = document.createElement("h4");
      treatsTitle.className = "custom-group-title";
      treatsTitle.textContent = "Space Pet Treats (Feed Anytime with Coins)";
      content.appendChild(treatsTitle);

      const treatsGrid = document.createElement("div");
      treatsGrid.className = "custom-options-grid";
      (rewards.petTreats || []).forEach((t) => {
        const btn = document.createElement("button");
        btn.className = "item-btn";
        btn.innerHTML = `
          <div><span>${t.icon} </span><strong>${escapeHtml(t.name)}</strong></div>
          <div class="muted" style="font-size:0.75rem;">+${t.moodGain}% Pet Mood</div>
          <div class="muted" style="font-size:0.8rem;">Feed: ${t.cost} 🪙</div>
        `;
        btn.addEventListener("click", () => {
          if (state.coins >= t.cost) {
            state.coins -= t.cost;
            window.SoundFX.unlock();
            triggerHangarPetJoy(`${t.icon} ${t.reaction}`, t.moodGain);
          } else {
            window.SoundFX.wrong();
            alert(`You need ${t.cost - state.coins} more Star Coins! Play more math missions to earn coins.`);
          }
        });
        treatsGrid.appendChild(btn);
      });
      content.appendChild(treatsGrid);

      const toysTitle = document.createElement("h4");
      toysTitle.className = "custom-group-title";
      toysTitle.textContent = "Hangar Toys (Unlock Once, Play Forever)";
      content.appendChild(toysTitle);

      const toysGrid = document.createElement("div");
      toysGrid.className = "custom-options-grid";
      (rewards.hangarToys || []).forEach((toy) => {
        const owned = state.unlockedItems.includes(toy.id);
        const btn = document.createElement("button");
        btn.className = `item-btn ${owned ? "equipped" : "locked-item"}`;
        btn.innerHTML = `
          <div><span>${toy.icon} </span><strong>${escapeHtml(toy.name)}</strong></div>
          <div class="muted" style="font-size:0.75rem;">+${toy.moodGain}% Mood when played</div>
          <div class="muted" style="font-size:0.8rem;">${owned ? "Owned — Tap to Play!" : `Buy: ${toy.cost} 🪙`}</div>
        `;
        btn.addEventListener("click", () => {
          if (owned) {
            window.SoundFX.click();
            triggerHangarPetJoy(`${toy.icon} ${toy.reaction}`, toy.moodGain);
          } else if (state.coins >= toy.cost) {
            state.coins -= toy.cost;
            state.unlockedItems.push(toy.id);
            window.SoundFX.unlock();
            triggerHangarPetJoy(`${toy.icon} Unlocked & played! ${toy.reaction}`, toy.moodGain);
          } else {
            window.SoundFX.wrong();
            alert(`You need ${toy.cost - state.coins} more Star Coins! Play more math missions to earn coins.`);
          }
        });
        toysGrid.appendChild(btn);
      });
      content.appendChild(toysGrid);
      return;
    }

    const bpTierMap = new Map(rewards.battlePass.map((t) => [t.id, t]));
    const renderGroupGrid = (sectionTitle, grp) => {
      const h = document.createElement("h4");
      h.className = "custom-group-title";
      h.textContent = sectionTitle;
      content.appendChild(h);

      const grid = document.createElement("div");
      grid.className = "custom-options-grid";

      grp.items.forEach((item) => {
        const isOwned = grp.isOwnedFn
          ? grp.isOwnedFn(item)
          : (!item.bpExclusive && item.cost === 0) || state.unlockedItems.includes(item.id);
        const isEquipped = state.equipped[grp.key] === item.id;
        const isPreviewing = hangarPreview && hangarPreview.key === grp.key && hangarPreview.item.id === item.id;

        let visualHeader = "";
        if (grp.renderSvgFn) {
          visualHeader = `<div class="item-shop-preview">${grp.renderSvgFn(item.id)}</div>`;
        } else {
          let prefix = "";
          if (Array.isArray(item.gradient) && item.gradient.length >= 2) {
            prefix = `<span class="swatch" style="background:linear-gradient(135deg,${item.gradient.join(",")})"></span>`;
          } else if (grp.swatchKey) {
            prefix = `<span class="swatch" style="background:${item[grp.swatchKey]}"></span>`;
          } else if (grp.trailSwatch) {
            prefix = `<span class="swatch" style="background:linear-gradient(135deg,${item.colors.join(",")})"></span>`;
          } else if (grp.symbolKey) {
            prefix = `<span>${item[grp.symbolKey]} </span>`;
          }
          visualHeader = `<div>${prefix}<strong>${escapeHtml(item.name)}</strong></div>`;
        }

        const matchedTierNum = bpTierMap.get(item.id)?.tier || item.battlePassTier;
        const nameLine = grp.renderSvgFn ? `<div><strong>${escapeHtml(item.name)}</strong></div>` : "";
        const statusLabel = isEquipped
          ? "Equipped ✓"
          : isOwned
          ? item.bpExclusive
            ? "BP Unlocked — Tap Equip"
            : "Owned — Tap Equip"
          : item.bpExclusive
          ? `🔒 Battle Pass Tier ${matchedTierNum}`
          : item.unlockAt > 0
          ? `🔒 Unlocks at ${item.unlockAt} ⭐`
          : typeof item.cost === "number" && item.cost > 0
          ? `Shop: ${item.cost} 🪙`
          : "Unlocked ✓";

        const card = document.createElement("div");
        card.className = `item-btn-card ${isEquipped ? "equipped" : ""} ${isPreviewing ? "previewing" : ""}`;
        card.innerHTML = `
          ${visualHeader}
          ${nameLine}
          ${item.desc ? `<div class="muted" style="font-size:0.74rem;">${escapeHtml(item.desc)}</div>` : ""}
          <div class="muted" style="font-size:0.78rem;">${statusLabel}</div>
          <div class="item-card-actions"></div>
        `;

        const actionsEl = card.querySelector(".item-card-actions");
        if (isOwned) {
          const equipBtn = document.createElement("button");
          equipBtn.type = "button";
          equipBtn.className = isEquipped ? "item-try-btn" : "item-buy-btn";
          equipBtn.textContent = isEquipped ? "Equipped ✓" : "Equip";
          equipBtn.addEventListener("click", () => {
            window.SoundFX.click();
            state.equipped[grp.key] = item.id;
            hangarPreview = null;
            saveState();
            renderHangar();
            if (grp.key === "shipWeaponId") triggerHangarWeaponPreview();
          });
          actionsEl.appendChild(equipBtn);
        } else {
          const tryBtn = document.createElement("button");
          tryBtn.type = "button";
          tryBtn.className = "item-try-btn";
          tryBtn.textContent = isPreviewing ? "Previewing 👁️" : "👁️ Try On";
          tryBtn.addEventListener("click", () => {
            window.SoundFX.click();
            hangarPreview = { key: grp.key, item };
            renderHangar();
            if (grp.key === "shipWeaponId") triggerHangarWeaponPreview();
          });
          actionsEl.appendChild(tryBtn);

          if (item.cost > 0) {
            const buyBtn = document.createElement("button");
            buyBtn.type = "button";
            const canAfford = state.coins >= item.cost;
            buyBtn.className = `item-buy-btn ${canAfford ? "" : "unaffordable"}`;
            buyBtn.textContent = `Buy ${item.cost} 🪙`;
            buyBtn.addEventListener("click", () => attemptPurchaseAndEquip(item, grp.key));
            actionsEl.appendChild(buyBtn);
          }
        }

        grid.appendChild(card);
      });

      content.appendChild(grid);
    };

    const isCatalogItemUnlocked = (item) => {
      if (state.unlockedItems.includes(item.id)) return true;
      const tier = bpTierMap.get(item.id);
      if (tier) return isMilestoneUnlocked(tier);
      return !(item.cost > 0) && !(item.unlockAt > 0);
    };
    const isShipUnlockedFn = isCatalogItemUnlocked;
    const isPetUnlockedFn = isCatalogItemUnlocked;

    const shipCatalog = [
      ...rewards.ships.map((s) => ({ ...s, unlockAt: bpTierMap.get(s.id)?.unlockAt || 0 })),
      ...(rewards.shopShips || [])
    ];
    const petCatalog = [
      ...rewards.pets.map((p) => ({ ...p, unlockAt: bpTierMap.get(p.id)?.unlockAt || 0 })),
      ...(rewards.shopPets || [])
    ];

    const renderCategoryPills = (pills, activeId, onSelect) => {
      if (!catPillsEl) return;
      catPillsEl.classList.remove("hidden");
      catPillsEl.innerHTML = "";
      pills.forEach((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `pill-tab-btn ${p.id === activeId ? "active" : ""}`;
        b.textContent = p.label;
        b.addEventListener("click", () => {
          window.SoundFX.click();
          onSelect(p.id);
          renderHangar();
        });
        catPillsEl.appendChild(b);
      });
    };

    if (activeCustomTab === "ship") {
      renderCategoryPills(
        [
          { id: "shipId", label: "🛸 Ships" },
          { id: "shipWeaponId", label: "⚡ Weapons" },
          { id: "shipPaintId", label: "🎨 Paint" },
          { id: "shipTrailId", label: "🔥 Trails" },
          { id: "shipDecalId", label: "⭐ Decals" }
        ],
        activeShipCategory,
        (nextId) => {
          activeShipCategory = nextId;
        }
      );

      if (activeShipCategory === "shipId") {
        renderGroupGrid("🛸 Spaceships (Equip, Try On, or Buy Shop Ships)", {
          key: "shipId",
          items: shipCatalog,
          isOwnedFn: isShipUnlockedFn,
          renderSvgFn: (id) => window.SVGRenderer.renderShip({ ...showcaseEquipped, shipId: id })
        });
      } else if (activeShipCategory === "shipWeaponId") {
        renderGroupGrid("⚡ Ship Weapons (Fires Unique Effects in Asteroid Attack!)", {
          key: "shipWeaponId",
          items: rewards.shipWeapons,
          swatchKey: "color"
        });
      } else if (activeShipCategory === "shipPaintId") {
        renderGroupGrid("🎨 Hull Paint Color", {
          key: "shipPaintId",
          items: rewards.shipPaints,
          swatchKey: "primary"
        });
      } else if (activeShipCategory === "shipTrailId") {
        renderGroupGrid("🔥 Engine Thruster Trail", {
          key: "shipTrailId",
          items: rewards.shipTrails,
          trailSwatch: true
        });
      } else {
        renderGroupGrid("⭐ Ship Decal Badge", {
          key: "shipDecalId",
          items: rewards.shipDecals,
          symbolKey: "symbol"
        });
      }
      return;
    }

    if (activeCustomTab === "pet") {
      renderCategoryPills(
        [
          { id: "petId", label: "🦊 Pets" },
          { id: "petSuitId", label: "👕 Suits" },
          { id: "petHatId", label: "👑 Hats" },
          { id: "petAnimId", label: "💫 Dances" },
          { id: "petAuraId", label: "✨ Auras" }
        ],
        activePetCategory,
        (nextId) => {
          activePetCategory = nextId;
        }
      );

      if (activePetCategory === "petId") {
        renderGroupGrid("🦊 Space Pets (Equip, Try On, or Buy Shop Pets)", {
          key: "petId",
          items: petCatalog,
          isOwnedFn: isPetUnlockedFn,
          renderSvgFn: (id) => window.SVGRenderer.renderPet({ ...showcaseEquipped, petId: id })
        });
      } else if (activePetCategory === "petSuitId") {
        renderGroupGrid("👕 Space Suit Color", {
          key: "petSuitId",
          items: rewards.petSuits,
          swatchKey: "color"
        });
      } else if (activePetCategory === "petHatId") {
        renderGroupGrid("👑 Hats & Holo-Visors", {
          key: "petHatId",
          items: rewards.petHats
        });
      } else if (activePetCategory === "petAnimId") {
        renderGroupGrid("💫 Pet Animations & Dances", {
          key: "petAnimId",
          items: rewards.petAnims
        });
      } else {
        renderGroupGrid("✨ Power Auras", {
          key: "petAuraId",
          items: rewards.petAuras,
          swatchKey: "color"
        });
      }
      return;
    }

    // Shop Tab: Coin-purchasable exclusives, mini-game passes & enhancements in one place
    renderCategoryPills(
      [
        { id: "all", label: "All Store" },
        { id: "arcade", label: "🕹️ Mini-Games (50 🪙)" },
        { id: "craft", label: "🛸 Ships & Pets" },
        { id: "shipGear", label: "⚡ Ship Gear" },
        { id: "petGear", label: "🦊 Pet Gear" }
      ],
      activeShopCategory,
      (nextId) => {
        activeShopCategory = nextId;
      }
    );

    if ((activeShopCategory === "all" || activeShopCategory === "arcade") && window.MiniGameLab) {
      const h3 = document.createElement("h3");
      h3.className = "hangar-group-title";
      h3.textContent = "🕹️ Arcade Passes (50 🪙 / Match — Win Up to 50 🪙 Back!)";
      content.appendChild(h3);

      const note = document.createElement("p");
      note.className = "shop-arcade-note";
      note.textContent = "Spend 50 Star Coins to jump straight into 1 run of any mini-game, or beat math missions to play free!";
      content.appendChild(note);

      const arcadeGrid = document.createElement("div");
      arcadeGrid.className = "hangar-grid";
      const games = window.MiniGameLab.getGames({ excludeLabOnly: true });
      games.forEach((g) => {
        const best = window.MiniGameLab.getBestScore(g.id, root.activeKidId);
        const canAfford = (state.coins || 0) >= ARCADE_PASS_COST;
        const card = document.createElement("div");
        card.className = "hangar-item";
        card.innerHTML = `
          <div class="hangar-thumb" style="font-size:2rem;">${g.icon}</div>
          <div class="item-name">${escapeHtml(g.title)}</div>
          <div class="item-status">🏆 Best: ${best} • Win up to 50 🪙</div>
          <div class="item-actions">
            <button type="button" class="item-buy-btn ${canAfford ? "" : "unaffordable"}">Play ${ARCADE_PASS_COST} 🪙</button>
          </div>
        `;
        card.querySelector(".item-buy-btn").addEventListener("click", () => startArcadePassFromStore(g));
        arcadeGrid.appendChild(card);
      });
      content.appendChild(arcadeGrid);
    }

    const shopOnly = (list) => list.filter((x) => !x.bpExclusive && x.cost > 0);
    if (activeShopCategory === "all" || activeShopCategory === "craft") {
      renderGroupGrid("🚀 Coin Shop Spaceships", {
        key: "shipId",
        items: rewards.shopShips || [],
        renderSvgFn: (id) => window.SVGRenderer.renderShip({ ...showcaseEquipped, shipId: id })
      });
      renderGroupGrid("🦊 Coin Shop Pets", {
        key: "petId",
        items: rewards.shopPets || [],
        renderSvgFn: (id) => window.SVGRenderer.renderPet({ ...showcaseEquipped, petId: id })
      });
    }
    if (activeShopCategory === "all" || activeShopCategory === "shipGear") {
      renderGroupGrid("⚡ Ship Weapons Shop", {
        key: "shipWeaponId",
        items: shopOnly(rewards.shipWeapons),
        swatchKey: "color"
      });
      renderGroupGrid("🎨 Paints, Trails & Decals Shop", {
        key: "shipPaintId",
        items: shopOnly(rewards.shipPaints),
        swatchKey: "primary"
      });
      renderGroupGrid("🔥 Engine Trails Shop", {
        key: "shipTrailId",
        items: shopOnly(rewards.shipTrails),
        trailSwatch: true
      });
      renderGroupGrid("⭐ Ship Decals Shop", {
        key: "shipDecalId",
        items: shopOnly(rewards.shipDecals),
        symbolKey: "symbol"
      });
    }
    if (activeShopCategory === "all" || activeShopCategory === "petGear") {
      renderGroupGrid("👕 Pet Suits Shop", {
        key: "petSuitId",
        items: shopOnly(rewards.petSuits),
        swatchKey: "color"
      });
      renderGroupGrid("👑 Hats & Visors Shop", {
        key: "petHatId",
        items: shopOnly(rewards.petHats)
      });
      renderGroupGrid("💫 Pet Dances & Auras Shop", {
        key: "petAnimId",
        items: shopOnly(rewards.petAnims)
      });
      renderGroupGrid("✨ Power Auras Shop", {
        key: "petAuraId",
        items: shopOnly(rewards.petAuras),
        swatchKey: "color"
      });
    }
  }

  // ---------- Parent Kid Manager & Lesson Tables Viewer ----------
  function renderKidsManager() {
    const container = $("kids-manager-list");
    if (!container) return;
    container.innerHTML = "";

    Object.entries(root.kids).forEach(([kidId, kid]) => {
      const isCurrent = kidId === root.activeKidId;
      const card = document.createElement("div");
      card.className = `kid-manage-card ${isCurrent ? "active-kid" : ""}`;
      const interval = Math.max(1, Math.min(200, Number(kid.bonusProblemsInterval) || 20));
      const progress = Math.max(0, Number(kid.bonusCorrectProgress) || 0);
      card.innerHTML = `
        <div style="width:100%;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <div><strong>${escapeHtml(kid.pilotName)}</strong> ${isCurrent ? '<span class="badge">Playing</span>' : ""}</div>
              <div class="muted" style="font-size:0.78rem;">${kid.totalCorrect} ⭐ • ${kid.coins} 🪙 • Game meter: ${progress}/${interval}</div>
            </div>
            <div class="kid-manage-actions">
              ${isCurrent ? "" : `<button class="pill-tab-btn select-kid-btn">Select</button>`}
              <button class="pill-tab-btn rename-kid-btn" title="Rename player">✏️</button>
            </div>
          </div>
          <div class="kid-bonus-settings">
            <label class="kid-interval-label">
              <span>Problems per Bonus Game:</span>
              <input type="number" class="kid-interval-input" min="1" max="200" value="${interval}" />
            </label>
            <label class="toggle-label" style="font-size:0.8rem;">
              <input type="checkbox" class="kid-autoplay-toggle" ${kid.autoPlayBonusGame ? "checked" : ""} />
              Auto-play bonus mini-game after math mission
            </label>
          </div>
        </div>
      `;

      const selBtn = card.querySelector(".select-kid-btn");
      if (selBtn) {
        selBtn.addEventListener("click", () => {
          window.SoundFX.click();
          switchKid(kidId);
        });
      }

      card.querySelector(".rename-kid-btn").addEventListener("click", () => {
        const next = prompt("Enter name for this player:", kid.pilotName);
        if (next && next.trim()) {
          const clean = window.GameStorage.sanitizePilotName(next, kid.pilotName);
          kid.pilotName = clean;
          root.sharedLeaderboard.forEach((entry) => {
            if (entry.profileId === kidId) entry.name = clean;
          });
          saveState();
          renderTopBar();
          renderKidsManager();
        }
      });

      const intervalInput = card.querySelector(".kid-interval-input");
      if (intervalInput) {
        intervalInput.addEventListener("change", () => {
          const parsed = Math.max(1, Math.min(200, parseInt(intervalInput.value, 10) || 20));
          intervalInput.value = parsed;
          kid.bonusProblemsInterval = parsed;
          saveState();
          renderKidsManager();
        });
      }

      const autoToggle = card.querySelector(".kid-autoplay-toggle");
      if (autoToggle) {
        autoToggle.addEventListener("change", () => {
          kid.autoPlayBonusGame = !!autoToggle.checked;
          saveState();
        });
      }

      container.appendChild(card);
    });
  }

  function renderLessonTables() {
    renderKidsManager();
    const opPills = $("tables-op-pills");
    opPills.innerHTML = "";
    OPS_ORDER.forEach((opKey) => {
      const op = getLesson(opKey);
      const btn = document.createElement("button");
      btn.className = `pill-tab-btn ${selectedTableOp === opKey ? "active" : ""}`;
      btn.textContent = `${op.symbol} ${op.label}`;
      btn.addEventListener("click", () => {
        selectedTableOp = opKey;
        selectedTableSubId = op.subLessons[0].id;
        renderLessonTables();
      });
      opPills.appendChild(btn);
    });

    const currentOp = getLesson(selectedTableOp);
    const subPills = $("tables-sub-pills");
    subPills.innerHTML = "";
    currentOp.subLessons.forEach((sub) => {
      const btn = document.createElement("button");
      btn.className = `pill-tab-btn ${selectedTableSubId === sub.id ? "active" : ""}`;
      btn.textContent = `L${sub.level}: ${sub.title}`;
      btn.addEventListener("click", () => {
        selectedTableSubId = sub.id;
        renderLessonTables();
      });
      subPills.appendChild(btn);
    });

    const sub = getSubLesson(selectedTableOp, selectedTableSubId);
    const masteredCount = getSubLessonMasteryCount(sub);
    const hideAnswers = $("hide-answers-toggle").checked;

    $("table-title").textContent = `${currentOp.label} — ${sub.title}`;
    $("table-desc").textContent = `${sub.description} (Mastery goal: ${sub.masteryTarget} of ${sub.problems.length} facts)`;
    $("table-mastery-badge").textContent = `${masteredCount} / ${sub.problems.length} mastered`;

    const tbody = $("qa-table-body");
    tbody.innerHTML = sub.problems
      .map((p, idx) => {
        const stat = state.questionStats[p.id] || {
          correct: 0,
          wrong: 0,
          bestTimeSec: null,
          masteryPoints: 0
        };
        const pts = getProblemMasteryPoints(p.id);
        const pct = Math.min(100, Math.round((pts / MASTERY_MAX) * 100));
        const mastered = pts >= MASTERY_MAX;
        const bestTimeLabel = getProblemBestTimeLabel(p);
        const diffLevel = p.difficulty || sub.level || 1;
        const diffStars = diffLevel <= 5 ? "★".repeat(diffLevel) + "☆".repeat(5 - diffLevel) : `L${diffLevel} ${"★".repeat(Math.min(8, diffLevel))}`;

        let statusTag = `<span class="status-tag status-new">New</span>`;
        if (mastered && typeof stat.bestTimeSec === "number" && stat.bestTimeSec <= 3.0) {
          statusTag = `<span class="status-tag status-mastered">Fast Master ⚡</span>`;
        } else if (mastered) {
          statusTag = `<span class="status-tag status-mastered">Mastered ★</span>`;
        } else if (pts >= 30) {
          statusTag = `<span class="status-tag status-practicing">Almost!</span>`;
        } else if (pts > 0 || stat.correct + stat.wrong > 0) {
          statusTag = `<span class="status-tag status-practicing">Learning</span>`;
        }

        return `
          <tr>
            <td>${idx + 1}</td>
            <td class="muted">${p.id}</td>
            <td class="qa-q">${p.q}</td>
            <td class="qa-a ${hideAnswers ? "blurred" : ""}">${p.a}</td>
            <td title="Difficulty ${diffLevel}/5" style="color:#fbbf24; white-space:nowrap;">${diffStars}</td>
            <td><strong>${bestTimeLabel}</strong></td>
            <td>
              <div class="mastery-cell">
                <span>${pts}/${MASTERY_MAX}</span>
                <div class="mastery-mini-bar"><div class="mastery-mini-fill" style="width:${pct}%"></div></div>
              </div>
            </td>
            <td>${stat.correct}✓ / ${stat.wrong}✗</td>
            <td>${statusTag}</td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Mini Leaderboard ----------
  function getCombinedLeaderboard(opFilter) {
    const all = [...window.GAME_REWARDS.starterLeaderboard, ...root.sharedLeaderboard].map((entry) => {
      const spc = entry.correct > 0 ? entry.elapsedSec / entry.correct : 999;
      return { ...entry, secPerCorrect: spc };
    });

    const filtered = opFilter && opFilter !== "all" ? all.filter((e) => e.operation === opFilter) : all;

    const bySpeed = [...filtered]
      .filter((e) => e.correct >= 3 && !e.chillPractice)
      .sort((a, b) => a.secPerCorrect - b.secPerCorrect || b.correct - a.correct);

    const byCorrect = [...filtered].sort(
      (a, b) => b.correct - a.correct || a.elapsedSec - b.elapsedSec
    );

    return { bySpeed, byCorrect };
  }

  function renderLeaderboardRows(items, mode) {
    if (items.length === 0) {
      return `<div class="muted" style="padding:8px;">No missions recorded yet for this filter. Play a round to claim #1!</div>`;
    }
    return items
      .slice(0, 8)
      .map((item, idx) => {
        const scoreLabel =
          mode === "speed"
            ? `${item.secPerCorrect.toFixed(2)}s / Q`
            : `${item.correct}/${item.total} (${item.elapsedSec}s)`;
        const isActiveKid = !item.isNpc && item.profileId === root.activeKidId;
        const kidProfile = !item.isNpc && item.profileId ? root.kids[item.profileId] : null;
        const rankStr = kidProfile
          ? (() => {
              const r = getPilotRank(kidProfile.totalCorrect).current;
              return `<span class="muted" style="font-size:0.76rem;">${r.icon} ${escapeHtml(r.title)}</span>`;
            })()
          : "";
        const badgeIcon = item.isNpc
          ? '<span class="muted">(Bot)</span>'
          : isActiveKid
          ? `${rankStr} ⭐ (Playing)`
          : `${rankStr} 🏅`;
        return `
          <div class="lb-row ${item.isNpc ? "" : "player-row"}">
            <div class="lb-rank">#${idx + 1}</div>
            <div class="lb-main">
              <div class="lb-name">${escapeHtml(item.name)} ${badgeIcon}</div>
              <div class="lb-sub">${escapeHtml(item.operation)} • ${escapeHtml(item.subLessonTitle)}</div>
            </div>
            <div class="lb-score">${scoreLabel}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderLeaderboard() {
    const familyGrid = $("lb-family-summary");
    if (familyGrid) {
      const sortedKids = Object.entries(root.kids).sort(
        ([, a], [, b]) => (b.totalCorrect || 0) - (a.totalCorrect || 0)
      );
      familyGrid.innerHTML = sortedKids
        .map(([kidId, kid]) => {
          const isCurrent = kidId === root.activeKidId;
          const rank = getPilotRank(kid.totalCorrect).current;
          const kidRuns = root.sharedLeaderboard.filter(
            (e) => e.profileId === kidId && e.correct >= 3 && !e.chillPractice
          );
          const bestSpc =
            kidRuns.length > 0
              ? `${Math.min(...kidRuns.map((e) => e.elapsedSec / Math.max(1, e.correct))).toFixed(2)}s/Q`
              : "—";
          return `
            <div class="lb-family-card ${isCurrent ? "active-kid" : ""}">
              <div class="lb-family-top">
                <strong>${escapeHtml(kid.pilotName)} ${isCurrent ? '<span class="badge">Playing</span>' : ""}</strong>
                <span class="rank-mini-pill">${rank.icon} ${escapeHtml(rank.title)}</span>
              </div>
              <div class="lb-family-stats">
                <span>⭐ ${kid.totalCorrect || 0} solved</span>
                <span>⚡ Best: ${bestSpc}</span>
                <span>🔥 Streak: ${kid.bestStreak || 0}</span>
                <span>☀️ ${kid.dailyStreak || 0}d</span>
              </div>
            </div>
          `;
        })
        .join("");
    }

    const filter = $("lb-op-filter").value;
    const { bySpeed, byCorrect } = getCombinedLeaderboard(filter);
    $("lb-speed-list").innerHTML = renderLeaderboardRows(bySpeed, "speed");
    $("lb-correct-list").innerHTML = renderLeaderboardRows(byCorrect, "correct");
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.SoundFX.click();
        if (mission) exitMissionToMenu({ skipHistory: true });
        if (window.MiniGameLab && window.MiniGameLab.isPlaying()) {
          window.MiniGameLab.exitToLab({ skipHistory: true });
        }
        switchTab(btn.dataset.tab);
      });
    });

    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.SoundFX.click();
        switchTab(btn.dataset.jumpTab);
      });
    });

    $("add-kid-btn").addEventListener("click", () => {
      const suggested = `Kid ${Object.keys(root.kids).length + 1}`;
      const entered = prompt("Enter name for new player:", suggested);
      if (entered === null) return;
      window.SoundFX.click();
      const { id } = window.GameStorage.addKid(root, entered);
      state = root.kids[id];
      renderTopBar();
      renderKidsManager();
      renderPlayHome();
    });

    $("mute-btn").addEventListener("click", () => {
      root.muted = !root.muted;
      window.SoundFX.setMuted(root.muted);
      saveState();
      renderTopBar();
    });

    $("settings-tables-btn").addEventListener("click", () => {
      window.SoundFX.click();
      if (mission) exitMissionToMenu({ skipHistory: true });
      if (window.MiniGameLab && window.MiniGameLab.isPlaying()) {
        window.MiniGameLab.exitToLab({ skipHistory: true });
      }
      if (getActiveTabName() === "tables") {
        switchTab("play");
      } else {
        switchTab("tables");
      }
    });

    function unlockTestLabWithPin() {
      const pinInput = $("testlab-pin-input");
      const statusEl = $("testlab-pin-status");
      const entered = pinInput ? pinInput.value.trim() : "";
      let encoded = "";
      try {
        encoded = typeof btoa === "function" ? btoa(entered) : "";
      } catch (e) {
        encoded = "";
      }
      if (encoded === PARENT_TESTLAB_PIN_B64) {
        testLabUnlocked = true;
        if (pinInput) pinInput.value = "";
        if (statusEl) {
          statusEl.dataset.err = "0";
          statusEl.textContent = "Parent PIN verified! Open the Mini-Game Test Lab anytime while here.";
        }
        window.SoundFX.unlock();
        renderTestLabGate();
      } else {
        testLabUnlocked = false;
        if (statusEl) {
          statusEl.dataset.err = "1";
          statusEl.textContent = "Incorrect PIN. Try again!";
        }
        window.SoundFX.wrong();
      }
    }

    if ($("testlab-unlock-btn")) {
      $("testlab-unlock-btn").addEventListener("click", unlockTestLabWithPin);
    }
    if ($("testlab-pin-input")) {
      $("testlab-pin-input").addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          unlockTestLabWithPin();
        }
      });
    }
    if ($("testlab-open-btn")) {
      $("testlab-open-btn").addEventListener("click", () => {
        window.SoundFX.click();
        if (testLabUnlocked) switchTab("arcade-lab");
      });
    }
    if ($("testlab-lock-btn")) {
      $("testlab-lock-btn").addEventListener("click", () => {
        window.SoundFX.click();
        testLabUnlocked = false;
        renderTestLabGate();
      });
    }
    if ($("lab-back-settings-btn")) {
      $("lab-back-settings-btn").addEventListener("click", () => {
        window.SoundFX.click();
        switchTab("tables");
      });
    }

    function setTransferStatus(msg, isOk) {
      const box = $("help-transfer-status");
      if (!box) return;
      box.textContent = msg;
      box.className = `help-transfer-status ${isOk ? "ok" : "err"}`;
    }

    function refreshHelpExportPreview() {
      const scopeEl = $("help-export-scope");
      const modeEl = $("help-import-mode");
      if (scopeEl && scopeEl.options[0]) {
        scopeEl.options[0].textContent = `Active Kid (${state.pilotName})`;
      }
      if (modeEl && modeEl.options[1]) {
        modeEl.options[1].textContent = `Replace active kid (${state.pilotName})`;
      }
      const outEl = $("help-export-text");
      if (outEl && scopeEl) {
        outEl.value = window.GameStorage.exportSaveCode(root, scopeEl.value);
      }
    }

    function openHelpModal() {
      const statusBox = $("help-transfer-status");
      if (statusBox) statusBox.className = "help-transfer-status hidden";
      refreshHelpExportPreview();
      $("help-modal").classList.remove("hidden");
    }

    function closeHelpModal() {
      $("help-modal").classList.add("hidden");
    }

    $("help-info-btn").addEventListener("click", () => {
      window.SoundFX.click();
      openHelpModal();
    });

    $("help-close-btn").addEventListener("click", () => {
      window.SoundFX.click();
      closeHelpModal();
    });

    $("help-modal").addEventListener("click", (e) => {
      if (e.target === $("help-modal")) {
        closeHelpModal();
      }
    });

    $("help-export-scope").addEventListener("change", () => {
      window.SoundFX.click();
      refreshHelpExportPreview();
    });

    $("help-export-btn").addEventListener("click", () => {
      window.SoundFX.click();
      refreshHelpExportPreview();
      setTransferStatus("Save code generated! Copy and paste it on your other device.", true);
    });

    $("help-copy-btn").addEventListener("click", () => {
      window.SoundFX.click();
      const outEl = $("help-export-text");
      if (!outEl.value.trim()) refreshHelpExportPreview();
      const code = outEl.value;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(code).then(
          () => setTransferStatus("Save code copied to clipboard!", true),
          () => {
            outEl.focus();
            outEl.select();
            try {
              document.execCommand("copy");
              setTransferStatus("Save code copied to clipboard!", true);
            } catch (e) {
              setTransferStatus("Selected save code — tap Copy manually.", true);
            }
          }
        );
      } else {
        outEl.focus();
        outEl.select();
        try {
          document.execCommand("copy");
          setTransferStatus("Save code copied to clipboard!", true);
        } catch (e) {
          setTransferStatus("Selected save code — tap Copy manually.", true);
        }
      }
    });

    $("help-import-btn").addEventListener("click", () => {
      const rawCode = $("help-import-text").value;
      const mode = $("help-import-mode").value;
      const res = window.GameStorage.importSaveCode(root, rawCode, mode);
      if (!res.ok) {
        window.SoundFX.wrong();
        setTransferStatus(res.error, false);
        return;
      }

      window.SoundFX.click();
      state = root.kids[root.activeKidId];
      syncDefaultLockedSubLessons();
      claimEligibleBattlePassTiers();
      saveState();
      renderTopBar();
      renderPlayHome();
      renderHangar();
      renderLeaderboard();
      renderLessonTables();
      refreshHelpExportPreview();
      $("help-import-text").value = "";
      setTransferStatus(
        `Imported ${res.count} player(s): ${res.names.join(", ")} (format v${res.schemaVersion}).`,
        true
      );
    });

    document.querySelectorAll(".layout-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.SoundFX.click();
        state.problemLayout = btn.dataset.layout;
        saveState();
        renderLayoutModeBar();
        if (mission && !mission.asteroidAttack) {
          mission.currentLayout = pickQuestionLayout(mission.questions[mission.index]);
          renderQuestionPrompt();
        }
      });
    });

    document.querySelectorAll(".pad-btn").forEach((btn) => {
      btn.addEventListener("click", () => handlePadInput(btn.dataset.key));
    });

    document.addEventListener("keydown", (e) => {
      const dailyModal = $("daily-bonus-modal");
      if (dailyModal && !dailyModal.classList.contains("hidden")) {
        if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
          e.preventDefault();
          window.SoundFX.click();
          closeDailyBonusModal();
        }
        return;
      }
      const hatchModal = $("egg-hatch-modal");
      if (hatchModal && !hatchModal.classList.contains("hidden")) {
        if (hatchReadyToClose && (e.key === "Enter" || e.key === " " || e.key === "Escape")) {
          e.preventDefault();
          window.SoundFX.click();
          closeEggHatchModal();
        }
        return;
      }
      const helpModal = $("help-modal");
      if (helpModal && !helpModal.classList.contains("hidden")) {
        if (e.key === "Escape") closeHelpModal();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) {
        return;
      }
      if (!mission || mission.asteroidAttack) return;
      if (mission.mode === "scanner") {
        if (e.key === "t" || e.key === "T" || e.key === "ArrowLeft") submitScannerAnswer(true);
        else if (e.key === "f" || e.key === "F" || e.key === "ArrowRight") submitScannerAnswer(false);
        return;
      }
      if (/^\d$/.test(e.key)) handlePadInput(e.key);
      else if (e.key === "-") handlePadInput("-");
      else if (e.key === "/") {
        e.preventDefault();
        handlePadInput("/");
      }
      else if (e.key === ".") handlePadInput(".");
      else if (e.key === "Backspace") handlePadInput("back");
      else if (e.key === "Escape") handlePadInput("clear");
      else if (e.key === "Enter") {
        e.preventDefault();
        handlePadInput("submit");
      }
    });

    $("scan-true-btn").addEventListener("click", () => {
      submitScannerAnswer(true);
    });
    $("scan-false-btn").addEventListener("click", () => {
      submitScannerAnswer(false);
    });

    $("quit-mission-btn").addEventListener("click", () => exitMissionToMenu());
    $("ast-exit-btn").addEventListener("click", () => exitMissionToMenu());
    $("back-menu-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      exitMissionToMenu();
    });
    $("play-again-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!mission) return;
      startMission(mission.opKey, mission.subId, {
        chillPractice: mission.chillPractice,
        asteroidAttack: mission.asteroidAttack,
        bossBattle: mission.bossBattle,
        subLevel: mission.subLevel,
        mode: mission.mode,
        count: mission.questions.length
      });
    });
    $("go-hangar-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      exitMissionToMenu();
      switchTab("hangar");
    });

    $("nudge-switch-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      window.SoundFX.click();
      if (suggestedVarietyOp && OPS_ORDER.includes(suggestedVarietyOp)) {
        selectedOp = suggestedVarietyOp;
      }
      exitMissionToMenu();
    });

    $("nudge-dismiss-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      window.SoundFX.click();
      $("summary-variety-nudge").classList.add("hidden");
    });

    if ($("bonus-picker-later-btn")) {
      $("bonus-picker-later-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        window.SoundFX.click();
        closeBonusPickerModal();
      });
    }

    $("mission-summary-view").addEventListener("click", (e) => {
      if (e.target && e.target.closest("button, a, .summary-nudge-card, .summary-bonus-card")) return;
      const blockingOpen = ["daily-bonus-modal", "egg-hatch-modal", "bonus-picker-modal", "help-modal", "exit-confirm-modal"].some(
        (id) => $(id) && !$(id).classList.contains("hidden")
      );
      if (blockingOpen) return;
      window.SoundFX.click();
      exitMissionToMenu();
    });

    document.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.SoundFX.click();
        activeCustomTab = btn.dataset.custom;
        document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderHangar();
      });
    });

    if ($("hangar-preview-reset-btn")) {
      $("hangar-preview-reset-btn").addEventListener("click", () => {
        window.SoundFX.click();
        hangarPreview = null;
        renderHangar();
      });
    }

    if ($("hangar-preview-buy-btn")) {
      $("hangar-preview-buy-btn").addEventListener("click", () => {
        if (hangarPreview && hangarPreview.item) {
          attemptPurchaseAndEquip(hangarPreview.item, hangarPreview.key);
        }
      });
    }

    if ($("hangar-test-weapon-btn")) {
      $("hangar-test-weapon-btn").addEventListener("click", () => {
        window.SoundFX.click();
        triggerHangarWeaponPreview();
      });
    }

    $("bp-scroll-left").addEventListener("click", () => {
      $("battle-pass-scroll").scrollBy({ left: -280, behavior: "smooth" });
    });
    $("bp-scroll-right").addEventListener("click", () => {
      $("battle-pass-scroll").scrollBy({ left: 280, behavior: "smooth" });
    });

    $("operation-select").addEventListener("change", (e) => {
      window.SoundFX.click();
      selectedOp = e.target.value;
      renderQuickPlayBanner();
      renderSubLessons();
    });

    function launchRandomMode(modeOptions) {
      if (!hasUnlockedSubLesson(selectedOp)) {
        window.SoundFX.wrong();
        const opLabel = getLesson(selectedOp).label;
        alert(`All ${opLabel} sub-lessons are locked! Tap 🔒 on at least one sub-lesson below to unlock it for random games.`);
        return;
      }
      startMission(selectedOp, "__adaptive__", modeOptions);
    }

    $("quick-play-btn").addEventListener("click", () => {
      launchRandomMode({});
    });

    $("asteroid-play-btn").addEventListener("click", () => {
      launchRandomMode({ asteroidAttack: true, count: 15 });
    });

    $("mystery-play-btn").addEventListener("click", () => {
      launchRandomMode({ mode: "mystery" });
    });

    $("scanner-play-btn").addEventListener("click", () => {
      launchRandomMode({ mode: "scanner" });
    });

    $("hide-answers-toggle").addEventListener("change", renderLessonTables);
    $("practice-from-table-btn").addEventListener("click", () => {
      switchTab("play");
      selectedOp = selectedTableOp;
      renderPlayHome();
      startMission(selectedTableOp, selectedTableSubId);
    });

    $("daily-bonus-modal").addEventListener("click", () => {
      window.SoundFX.click();
      closeDailyBonusModal();
    });

    $("egg-hatch-modal").addEventListener("click", (e) => {
      if (!hatchReadyToClose && e.target !== $("hatch-close-btn")) return;
      window.SoundFX.click();
      closeEggHatchModal();
    });

    $("exit-stay-btn").addEventListener("click", () => {
      window.SoundFX.click();
      $("exit-confirm-modal").classList.add("hidden");
      ensureHomeHistory();
    });

    $("exit-leave-btn").addEventListener("click", () => {
      $("exit-confirm-modal").classList.add("hidden");
      window.close();
      try {
        window.history.go(-1);
      } catch (e) {
        // Ignore
      }
      document.body.innerHTML =
        '<div style="display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:system-ui,sans-serif;"><div><div style="font-size:3rem;">👋🚀</div><h2>Thanks for playing Math Galaxy!</h2><p style="color:#94a3b8;">All progress is saved. You can close this tab now.</p></div></div>';
    });

    window.addEventListener("popstate", (e) => {
      const helpModal = $("help-modal");
      if (helpModal && !helpModal.classList.contains("hidden")) {
        helpModal.classList.add("hidden");
        ensureHomeHistory();
        return;
      }

      const dailyModal = $("daily-bonus-modal");
      if (dailyModal && !dailyModal.classList.contains("hidden")) {
        closeDailyBonusModal();
        ensureHomeHistory();
        return;
      }
      const hatchModal = $("egg-hatch-modal");
      if (!hatchModal.classList.contains("hidden")) {
        hatchModal.classList.add("hidden");
      }

      const bonusModal = $("bonus-picker-modal");
      if (bonusModal && !bonusModal.classList.contains("hidden")) {
        closeBonusPickerModal();
        ensureHomeHistory();
        return;
      }

      const exitModal = $("exit-confirm-modal");
      if (!exitModal.classList.contains("hidden")) {
        exitModal.classList.add("hidden");
        ensureHomeHistory();
        return;
      }

      if (window.MiniGameLab && window.MiniGameLab.isPlaying()) {
        const res = window.MiniGameLab.exitToLab({ skipHistory: true });
        if (res && res.wasOneShot) {
          ensureHomeHistory();
        } else {
          pushScreenHistory("arcade-lab");
        }
        return;
      }

      // If currently anywhere other than the main Play Home screen, return to main Play Home
      if (!isOnMainPlayHome()) {
        exitMissionToMenu({ skipHistory: true });
        switchTab("play", { skipHistory: true });
        ensureHomeHistory();
        return;
      }

      // Already on main Play Home and hit Back into the guard state -> ask to exit
      if (!e.state || e.state.screen === "guard") {
        exitModal.classList.remove("hidden");
      }
    });

    $("lb-op-filter").addEventListener("change", renderLeaderboard);
    $("reset-progress-btn").addEventListener("click", () => {
      if (
        confirm(
          `Reset solved progress, unlocks, coins, and leaderboard scores for ${state.pilotName}? (Other players' saves will not be affected.)`
        )
      ) {
        state = window.GameStorage.resetActiveKid(root);
        syncDefaultLockedSubLessons();
        saveState();
        renderTopBar();
        renderLeaderboard();
        renderPlayHome();
      }
    });
  }

  function isAnyActivePlay() {
    return Boolean(mission || (window.MiniGameLab && window.MiniGameLab.isPlaying()));
  }

  function showSwUpdateNotice() {
    swUpdatePending = true;
    const toast = $("sw-update-toast");
    if (!toast || isAnyActivePlay()) return;
    toast.classList.remove("hidden");
  }

  function flushSwUpdateNotice() {
    if (!swUpdatePending || isAnyActivePlay()) return;
    const toast = $("sw-update-toast");
    if (toast) toast.classList.remove("hidden");
  }

  function initServiceWorker() {
    if ($("sw-refresh-btn")) {
      $("sw-refresh-btn").addEventListener("click", () => {
        window.location.reload();
      });
    }
    if ($("sw-dismiss-btn")) {
      $("sw-dismiss-btn").addEventListener("click", () => {
        swUpdatePending = false;
        const toast = $("sw-update-toast");
        if (toast) toast.classList.add("hidden");
      });
    }
    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      window.location &&
      String(window.location.protocol || "").startsWith("http")
    ) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("./sw.js")
          .then((reg) => {
            reg.addEventListener("updatefound", () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener("statechange", () => {
                if (installing.state === "installed" && navigator.serviceWorker.controller) {
                  showSwUpdateNotice();
                }
              });
            });
          })
          .catch(() => {});
      });
    }
  }

  // ---------- Boot ----------
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.lock === "function") {
    window.screen.orientation.lock("portrait").catch(() => {});
  }
  syncAppViewportVars();
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", syncAppViewportVars);
    window.visualViewport.addEventListener("scroll", syncAppViewportVars);
  }
  window.addEventListener("resize", syncAppViewportVars);
  window.addEventListener("orientationchange", () => setTimeout(syncAppViewportVars, 120));
  syncDefaultLockedSubLessons();
  claimEligibleBattlePassTiers();
  saveState();
  initHistoryNavigation();
  bindEvents();
  initServiceWorker();
  renderTopBar();
  renderPlayHome();
})();
