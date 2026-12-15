const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { ROOT_DIR, createAppSandbox, runRepoScript } = require("./helpers/sandbox");

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

function loadAppTestExports(options = {}) {
  const { sandbox } = createAppSandbox();
  if (options.stubTimers) {
    sandbox.setTimeout = () => 0;
  }
  sandbox.requestAnimationFrame = () => 0;
  sandbox.cancelAnimationFrame = () => {};
  for (const f of ["addition.js", "subtraction.js", "multiplication.js", "division.js", "rewards.js"]) {
    runRepoScript(sandbox, path.join("data", f));
  }
  runRepoScript(sandbox, path.join("js", "storage.js"));
  runRepoScript(sandbox, path.join("js", "svg-renderer.js"));
  if (options.withMiniGames) {
    for (const mf of [
      "lab.js",
      "pet-jump.js",
      "solar-duel.js",
      "thruster-dash.js",
      "brick-breaker.js",
      "orbit-hopper.js",
      "alien-squadron.js",
      "comet-catcher.js",
      "star-trail.js",
      "warp-lanes.js",
      "black-hole.js",
      "crash-junction.js",
      "pet-racer.js",
      "demolition-derby.js"
    ]) {
      runRepoScript(sandbox, path.join("js", "minigames", mf));
    }
  }

  let appCode = fs.readFileSync(path.join(ROOT_DIR, "js", "app.js"), "utf8");
  const bootMarker = "// ---------- Boot ----------";
  const bootIdx = appCode.indexOf(bootMarker);
  assert(bootIdx !== -1, "Boot marker not found in js/app.js");
  appCode =
    appCode.slice(0, bootIdx) +
    "\n  window.__testExports = { isAnswerMatch, generateDistractors, buildMysteryPrompt, buildScannerStatement, getPilotRank, syncEarnedBadges, checkAndAwardDailyBonus, renderSummaryVarietyNudge, playNextReveal, isSubLessonLocked, toggleSubLessonLock, syncDefaultLockedSubLessons, getOpMasterySummary, renderWeaponAttackMarkup, getWeaponImpactPlan, syncAppViewportVars, getShowcaseEquipped, startMission, finishMission, launchBonusGameById, getMission: () => mission, hasBonusPassAvailable: () => bonusPassAvailable, setHangarPreview: (p) => { hangarPreview = p; }, getRevealQueue: () => revealQueue, pushRevealQueue: (items) => { revealQueue = items.slice(); }, root, state, setMissionsSinceNudge: (n) => { missionsSinceVarietyNudge = n; }, getSuggestedVarietyOp: () => suggestedVarietyOp };\n})();\n";
  vm.runInContext(appCode, sandbox, { filename: "js/app.js" });

  return {
    sandbox,
    lessons: sandbox.window.MATH_LESSONS,
    exp: sandbox.window.__testExports
  };
}

function checkProblemMath(sub, p, errors) {
  const q = String(p.q).trim();
  const a = p.a;

  // 1. Simplify fractions
  if (sub.id.startsWith("div-simplify-fractions")) {
    const m = q.match(/^(\d+)\/(\d+)$/);
    if (!m) return errors.push(`[${sub.id}] ${p.id}: bad simplify prompt "${q}"`);
    const n = parseInt(m[1], 10);
    const d = parseInt(m[2], 10);
    const g = gcd(n, d);
    const expected = d / g === 1 ? String(n / g) : `${n / g}/${d / g}`;
    if (a !== expected || g === 1) {
      errors.push(`[${sub.id}] ${p.id}: "${q}" expected "${expected}" got ${JSON.stringify(a)}`);
    }
    return;
  }

  // 2. Fraction arithmetic (+, -, ×, ÷), including unlike denominators & mixed whole/fraction
  if (q.includes("/")) {
    const fm = q.match(/^(\d+\/\d+|\d+)\s*([+\-×÷])\s*(\d+\/\d+|\d+)$/);
    if (!fm) return errors.push(`[${sub.id}] ${p.id}: unrecognized fraction expr "${q}"`);
    const parseFrac = (tok) => (tok.includes("/") ? tok.split("/").map(Number) : [Number(tok), 1]);
    const [n1, d1] = parseFrac(fm[1]);
    const sym = fm[2];
    const [n2, d2] = parseFrac(fm[3]);

    if (sub.id.endsWith("-raw")) {
      const rawN = sym === "+" ? n1 + n2 : n1 - n2;
      const expected = `${rawN}/${d1}`;
      if (a !== expected) errors.push(`[${sub.id}] ${p.id}: raw "${q}" expected "${expected}" got "${a}"`);
      return;
    }

    let rn;
    let rd;
    if (sym === "+") {
      rn = n1 * d2 + n2 * d1;
      rd = d1 * d2;
    } else if (sym === "-") {
      rn = n1 * d2 - n2 * d1;
      rd = d1 * d2;
    } else if (sym === "×") {
      rn = n1 * n2;
      rd = d1 * d2;
    } else if (sym === "÷") {
      rn = n1 * d2;
      rd = d1 * n2;
    }
    const g = gcd(rn, rd);
    const sn = rn / g;
    const sd = rd / g;
    const expected = sd === 1 ? String(sn) : `${sn}/${sd}`;
    if (a !== expected || typeof a !== "string") {
      errors.push(`[${sub.id}] ${p.id}: fraction "${q}" expected "${expected}" got ${JSON.stringify(a)}`);
    }
    return;
  }

  // 3. Exponents
  if (sub.id === "mul-exponents") {
    const em = q.match(/^(\d+)([¹²³⁴⁵])$/);
    if (!em) return errors.push(`[${sub.id}] ${p.id}: bad exponent prompt "${q}"`);
    const expMap = { "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5 };
    const expected = Math.pow(parseInt(em[1], 10), expMap[em[2]]);
    if (a !== expected) errors.push(`[${sub.id}] ${p.id}: "${q}" expected ${expected} got ${a}`);
    return;
  }

  // 4. Order of operations
  if (sub.id === "mul-order-of-operations") {
    const jsExpr = q.replace(/×/g, "*").replace(/÷/g, "/");
    const expected = vm.runInNewContext(jsExpr);
    if (Math.abs(expected - a) > 1e-9 || typeof a !== "number") {
      errors.push(`[${sub.id}] ${p.id}: "${q}" expected ${expected} got ${a}`);
    }
    return;
  }

  // 5. One-step algebra
  if (sub.id.endsWith("-one-step-algebra")) {
    const [lhsRaw, rhsRaw] = q.split("=").map((s) => s.trim());
    const rhs = Number(rhsRaw);
    const expr = lhsRaw
      .replace(/(\d)x/g, "$1*x")
      .replace(/×/g, "*")
      .replace(/÷/g, "/");
    const valAtA = vm.runInNewContext(expr, { x: a });
    if (Math.abs(valAtA - rhs) > 1e-9 || typeof a !== "number") {
      errors.push(`[${sub.id}] ${p.id}: algebra "${q}" with x=${a} evaluated to ${valAtA}, expected ${rhs}`);
    }
    return;
  }

  // 6. Standard integer or decimal binary expressions
  const bm = q.match(/^(\(?-?\d+(?:\.\d+)?\)?)\s*([+\-×÷])\s*(\(?-?\d+(?:\.\d+)?\)?)$/);
  if (!bm) {
    errors.push(`[${sub.id}] ${p.id}: unrecognized question "${q}"`);
    return;
  }
  const left = parseFloat(bm[1].replace(/[()]/g, ""));
  const sym = bm[2];
  const right = parseFloat(bm[3].replace(/[()]/g, ""));
  let expected;
  if (sym === "+") expected = left + right;
  else if (sym === "-") expected = left - right;
  else if (sym === "×") expected = left * right;
  else if (sym === "÷") expected = left / right;

  if (typeof a !== "number" || Math.abs(expected - a) > 1e-6) {
    errors.push(`[${sub.id}] ${p.id}: "${q}" expected ${expected} got ${JSON.stringify(a)}`);
  }
}

const { sandbox, lessons, exp } = loadAppTestExports();
const opKeys = ["addition", "subtraction", "multiplication", "division"];

test("All curriculum sub-lessons and problems have valid metadata, unique IDs, and exact math answers", () => {
  let totalSubLessons = 0;
  let totalProblems = 0;
  let defaultLockedCount = 0;
  const seenIds = new Set();
  const errors = [];

  for (const opKey of opKeys) {
    for (const sub of lessons[opKey].subLessons) {
      totalSubLessons++;
      if (sub.defaultLocked) defaultLockedCount++;
      if (sub.level >= 9 && !sub.ruleHint) {
        errors.push(`[${sub.id}] Level ${sub.level} missing ruleHint`);
      }
      for (const p of sub.problems) {
        totalProblems++;
        if (!p.id || seenIds.has(p.id)) errors.push(`[${sub.id}] Duplicate/missing id: ${p.id}`);
        else seenIds.add(p.id);
        if (typeof p.difficulty !== "number" || p.bestTime !== "N/A") {
          errors.push(`[${sub.id}] ${p.id}: invalid metadata`);
        }
        checkProblemMath(sub, p, errors);
      }
    }
  }

  assert.equal(totalSubLessons, 54);
  assert.equal(totalProblems, 1096);
  assert.equal(defaultLockedCount, 34);
  assert.deepEqual(errors, []);
});

test("isAnswerMatch enforces strict simplified fractions and numeric tolerance on decimals/negatives", () => {
  assert.equal(exp.isAnswerMatch("2/4", "2/4"), true);
  assert.equal(exp.isAnswerMatch("1/2", "2/4"), false);
  assert.equal(exp.isAnswerMatch("0.5", 0.5), true);
  assert.equal(exp.isAnswerMatch(".5", 0.5), true);
  assert.equal(exp.isAnswerMatch("3.80", 3.8), true);
  assert.equal(exp.isAnswerMatch("-0.25", -0.25), true);
  assert.equal(exp.isAnswerMatch("-6", -6), true);
  assert.equal(exp.isAnswerMatch(".", 0), false);
});

test("Distractor, Mystery Pod, and Alien Scanner generators succeed across all 1096 problems", () => {
  const errors = [];
  for (const opKey of opKeys) {
    for (const sub of lessons[opKey].subLessons) {
      for (const p of sub.problems) {
        for (let iter = 0; iter < 3; iter++) {
          const dist = exp.generateDistractors(p, 3);
          const distSet = new Set(dist.map(String));
          if (dist.length !== 3 || distSet.size !== 3 || distSet.has(String(p.a))) {
            errors.push(`[${sub.id}] ${p.id}: invalid distractors ${JSON.stringify(dist)} for ${p.a}`);
            break;
          }
          const myst = exp.buildMysteryPrompt(p);
          if (!myst || !myst.text || myst.expected === undefined || myst.expected === null || myst.expected === "") {
            errors.push(`[${sub.id}] ${p.id}: invalid mystery ${JSON.stringify(myst)}`);
            break;
          }
          const scan = exp.buildScannerStatement(p);
          if (!scan || !scan.text || typeof scan.expectedBool !== "boolean") {
            errors.push(`[${sub.id}] ${p.id}: invalid scanner ${JSON.stringify(scan)}`);
            break;
          }
        }
      }
    }
  }
  assert.deepEqual(errors, []);
});

test("Pilot Ranks, Daily Bonus dedup, Badges, and MGQ1 active profile transfer preserve progression", () => {
  assert.equal(exp.getPilotRank(0).current.id, "rank-cadet");
  assert.equal(exp.getPilotRank(45).current.id, "rank-pilot");
  assert.equal(exp.getPilotRank(250).current.id, "rank-commander");

  const daily1 = exp.checkAndAwardDailyBonus();
  assert(daily1 && daily1.bonusCoins === 15 && daily1.dailyStreak === 1);
  const daily2 = exp.checkAndAwardDailyBonus();
  assert.equal(daily2, null);

  exp.state.petTreatsGiven = 5;
  exp.state.bossWins = 1;
  exp.state.bestStreak = 12;
  const badges = exp.syncEarnedBadges(exp.state);
  assert(badges.includes("badge-pet-pal"));
  assert(badges.includes("badge-boss-slayer"));
  assert(badges.includes("badge-streak-10"));

  const exported = sandbox.window.GameStorage.exportSaveCode(exp.root, "active");
  const freshRoot = sandbox.window.GameStorage.loadRoot();
  const impRes = sandbox.window.GameStorage.importSaveCode(freshRoot, exported, "replace_active");
  assert.equal(impRes.ok, true);
  assert.equal(freshRoot.kids[freshRoot.activeKidId].dailyStreak, 1);
  assert.equal(freshRoot.kids[freshRoot.activeKidId].petTreatsGiven, 5);
  assert(freshRoot.kids[freshRoot.activeKidId].earnedBadges.includes("badge-pet-pal"));
});

test("Variety nudge triggers only when pacing/streak criteria match and suggests unlocked lower-mastery skills", () => {
  const { sandbox, exp } = loadAppTestExports();
  const doc = sandbox.document;
  const nudgeCard = doc.getElementById("summary-variety-nudge");
  const switchBtn = doc.getElementById("nudge-switch-btn");

  // 1. Suppressed before 3 missions
  exp.setMissionsSinceNudge(1);
  exp.renderSummaryVarietyNudge({ opKey: "addition", correct: 5, elapsedSec: 8, subLevel: 1 }, 5, false);
  assert.equal(nudgeCard.classList.contains("hidden"), true);

  // 2. Suppressed when reveal modal is blocking
  exp.setMissionsSinceNudge(2);
  exp.renderSummaryVarietyNudge({ opKey: "addition", correct: 5, elapsedSec: 8, subLevel: 1 }, 5, true);
  assert.equal(nudgeCard.classList.contains("hidden"), true);

  // 3. Triggers on high accuracy + speed once mission cooldown is reached
  exp.setMissionsSinceNudge(2);
  exp.renderSummaryVarietyNudge({ opKey: "addition", correct: 10, elapsedSec: 18, subLevel: 2 }, 10, false);
  assert.equal(nudgeCard.classList.contains("hidden"), false);
  assert.notEqual(exp.getSuggestedVarietyOp(), null);
  assert(switchBtn.textContent.includes("▶"));
});

test("revealQueue plays Pet Egg, Ship Crate, and Daily Bonus sequentially without dropping items", () => {
  const { sandbox, exp } = loadAppTestExports({ stubTimers: true });
  const R = sandbox.window.GAME_REWARDS;
  const doc = sandbox.document;

  exp.pushRevealQueue([
    { kind: "pet", obj: R.pets[0] },
    { kind: "ship", obj: R.ships[0] },
    { kind: "daily", reward: { bonusCoins: 15, dailyStreak: 2 } }
  ]);

  // Item 1: Pet egg
  exp.playNextReveal();
  assert.equal(doc.getElementById("egg-hatch-modal").classList.contains("hidden"), false);
  assert.equal(doc.getElementById("hatch-title").textContent, "A Mystery Egg Is Hatching! 🥚");
  assert(doc.getElementById("hatch-stage").innerHTML.includes("egg-svg"));
  assert.equal(exp.getRevealQueue().length, 2);

  // Item 2: Ship crate
  exp.playNextReveal();
  assert.equal(doc.getElementById("hatch-title").textContent, "Hey, Mystery Ship! 📦");
  assert(doc.getElementById("hatch-stage").innerHTML.includes("crate-svg"));
  assert.equal(exp.getRevealQueue().length, 1);

  // Item 3: Daily bonus
  exp.playNextReveal();
  assert.equal(doc.getElementById("daily-bonus-modal").classList.contains("hidden"), false);
  assert.equal(doc.getElementById("daily-bonus-coins").textContent, "+15 🪙");
  assert.equal(exp.getRevealQueue().length, 0);
});

test("Sub-lesson lock toggles persist cleanly and op mastery summary updates", () => {
  const { exp } = loadAppTestExports();
  exp.syncDefaultLockedSubLessons();
  const sampleLocked = "add-fractions-raw";
  assert.equal(exp.isSubLessonLocked(sampleLocked), true);

  exp.toggleSubLessonLock(sampleLocked);
  assert.equal(exp.isSubLessonLocked(sampleLocked), false);

  exp.toggleSubLessonLock(sampleLocked);
  assert.equal(exp.isSubLessonLocked(sampleLocked), true);

  const summary = exp.getOpMasterySummary("addition");
  assert.equal(summary.label, "Addition");
  assert(summary.unlockedCount >= 1 && summary.lockedCount >= 1);
});

test("Asteroid Attack renders distinct weapon animations and Hangar preview swaps loadout cleanly", () => {
  const { sandbox, exp } = loadAppTestExports();
  const R = sandbox.window.GAME_REWARDS;
  const seenSvgs = new Set();

  for (const w of R.shipWeapons) {
    const fx = exp.renderWeaponAttackMarkup(w.id, 180, 320, 90, 120, w.color);
    assert(fx.svgContent && fx.svgContent.trim().length > 20, `Missing SVG fx for ${w.id}`);
    assert(fx.impactEmoji && fx.impactEmoji.length > 0, `Missing impact emoji for ${w.id}`);
    assert(!seenSvgs.has(fx.svgContent), `Duplicate weapon animation SVG for ${w.id}`);
    seenSvgs.add(fx.svgContent);
  }

  const missilesFx = exp.renderWeaponAttackMarkup("weapon-missiles", 180, 320, 90, 120, "#f43f5e");
  assert(missilesFx.svgContent.includes("ast-fx-projectile"));
  const bombFx = exp.renderWeaponAttackMarkup("weapon-nova-bomb", 180, 320, 90, 120, "#a855f7");
  assert(bombFx.svgContent.includes("ast-fx-shockwave"));
  const comboFx = exp.renderWeaponAttackMarkup("weapon-rocket-bomb", 180, 320, 90, 120, "#f43f5e");
  assert(comboFx.svgContent.includes("ast-fx-projectile") && comboFx.svgContent.includes("ast-fx-shockwave"));
  const laserBombFx = exp.renderWeaponAttackMarkup("weapon-laser-bomb", 180, 320, 90, 120, "#22d3ee");
  assert(laserBombFx.svgContent.includes("<line") && laserBombFx.svgContent.includes("ast-fx-shockwave"));
  const ionFx = exp.renderWeaponAttackMarkup("weapon-ion", 180, 320, 90, 120, "#fde047");
  assert(ionFx.svgContent.includes("ast-fx-lightning") && ionFx.svgContent.includes("<polyline"));

  // Every weapon defines distinct impact behavior plan for correct hits and misses
  const hitBehaviors = new Set();
  for (const w of R.shipWeapons) {
    const hitPlan = exp.getWeaponImpactPlan(w, true);
    assert(hitPlan && hitPlan.targetClass && hitPlan.impactEmoji, `Missing hit plan for ${w.id}`);
    hitBehaviors.add(hitPlan.behavior);
  }
  for (const expectedBehavior of ["kinetic", "vaporize", "blastAway", "wormhole", "melt", "magnet", "multiExplode"]) {
    assert(hitBehaviors.has(expectedBehavior), `Missing impactBehavior: ${expectedBehavior}`);
  }

  // Missile blastAway backfires on wrong rock tap; magnet pulls target & repels decoys; multiExplode staggers decoys
  const missileObj = R.shipWeapons.find((w) => w.id === "weapon-missiles");
  const missileMiss = exp.getWeaponImpactPlan(missileObj, false);
  assert.equal(missileMiss.targetClass, "ast-impact-backfire");
  assert.equal(missileMiss.boomOnShip, true);

  const magnetHit = exp.getWeaponImpactPlan(R.shipWeapons.find((w) => w.id === "weapon-ion"), true);
  assert.equal(magnetHit.targetClass, "ast-impact-magnet-pull");
  assert.equal(magnetHit.decoyClass, "ast-impact-repel");

  const chainHit = exp.getWeaponImpactPlan(R.shipWeapons.find((w) => w.id === "weapon-rocket-bomb"), true);
  assert.equal(chainHit.decoyClass, "ast-impact-chain");
  assert(chainHit.staggerMs > 0);

  const baseEquipped = exp.getShowcaseEquipped();
  assert.equal(baseEquipped.shipWeaponId, exp.state.equipped.shipWeaponId);
  exp.setHangarPreview({ key: "shipWeaponId", item: R.shipWeapons[4] });
  assert.equal(exp.getShowcaseEquipped().shipWeaponId, R.shipWeapons[4].id);
  exp.setHangarPreview(null);
  assert.equal(exp.getShowcaseEquipped().shipWeaponId, exp.state.equipped.shipWeaponId);

  // Starter ship & pet must have unlockAt === 0 and not expose undefined shop cost
  assert.equal(R.ships[0].unlockAt, 0);
  assert.equal(R.pets[0].unlockAt, 0);
  assert.equal(R.ships[0].cost, undefined);
  assert.equal(R.pets[0].cost, undefined);
});

test("syncAppViewportVars sets --app-vh and --app-vtop from visualViewport cleanly", () => {
  const { sandbox, exp } = loadAppTestExports();
  const props = {};
  sandbox.document.documentElement.style = {
    setProperty: (k, v) => { props[k] = v; }
  };
  sandbox.window.visualViewport = { height: 612.4, offsetTop: 18.2 };
  exp.syncAppViewportVars();
  assert.equal(props["--app-vh"], "612px");
  assert.equal(props["--app-vtop"], "18px");

  sandbox.window.visualViewport = null;
  sandbox.window.innerHeight = 740;
  exp.syncAppViewportVars();
  assert.equal(props["--app-vh"], "740px");
  assert.equal(props["--app-vtop"], "0px");
});

test("finishMission renders summary view, rewards, bonus meter, and bonus pass cleanly after Quick Play", () => {
  const { sandbox, exp } = loadAppTestExports({ stubTimers: true, withMiniGames: true });
  sandbox.document.getElementById("round-length-select").value = "10";
  exp.state.bonusProblemsInterval = 20;
  exp.state.bonusCorrectProgress = 0;

  // Mission 1: 10/10 correct -> shows summary + 10 / 20 bonus meter
  exp.startMission("addition", "__adaptive__", { count: 10 });
  const m1 = exp.getMission();
  m1.correct = 10;
  m1.coinsEarned = 20;
  m1.results = m1.questions.map((q) => ({ q: q.q, expected: q.a, given: q.a, isCorrect: true, timeSec: "1.2" }));
  exp.finishMission();

  assert.equal(sandbox.document.getElementById("mission-play-view").classList.contains("hidden"), true);
  assert.equal(sandbox.document.getElementById("mission-summary-view").classList.contains("hidden"), false);
  assert.equal(exp.state.bonusCorrectProgress, 10);
  assert.equal(exp.hasBonusPassAvailable(), false);
  assert.equal(sandbox.document.getElementById("summary-bonus-progress-card").classList.contains("hidden"), false);
  assert.equal(sandbox.document.getElementById("summary-bonus-progress-ratio").textContent, "10 / 20");
  assert.equal(sandbox.document.getElementById("summary-bonus-card").classList.contains("hidden"), true);

  // Mission 2: another 10/10 correct -> hits 20 / 20 -> resets progress & renders all 8 mini-game choice buttons
  const bonusGrid = sandbox.document.getElementById("summary-bonus-grid");
  bonusGrid.children = [];
  exp.startMission("addition", "__adaptive__", { count: 10 });
  const m2 = exp.getMission();
  m2.correct = 10;
  m2.coinsEarned = 20;
  m2.results = m2.questions.map((q) => ({ q: q.q, expected: q.a, given: q.a, isCorrect: true, timeSec: "1.1" }));
  exp.finishMission();

  assert.equal(exp.state.bonusCorrectProgress, 0);
  assert.equal(exp.hasBonusPassAvailable(), true);
  assert.equal(sandbox.document.getElementById("summary-bonus-card").classList.contains("hidden"), false);
  assert.equal(bonusGrid.children.length, 12, "Should offer all 12 kid-rotation mini-game choice buttons (including Pet Racer & Demolition Derby, excluding Lab-only Crash Junction)");
  const offeredMarkup = bonusGrid.children.map((btn) => btn.innerHTML).join(" ");
  assert(!offeredMarkup.includes("Crash Junction"), "Lab-only crash-junction must not appear in after-math bonus rotation");
  assert(offeredMarkup.includes("Pet Racer"), "Pet Racer 3D must appear in after-math bonus rotation");
  assert(offeredMarkup.includes("Demolition Derby"), "Demolition Derby 3D must appear in after-math bonus rotation");
});
