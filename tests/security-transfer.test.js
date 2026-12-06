const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT_DIR, createAppSandbox, runRepoScript } = require("./helpers/sandbox");

function loadStorage() {
  const { sandbox, makeMemoryStorage } = createAppSandbox();
  runRepoScript(sandbox, path.join("js", "storage.js"));
  return { sandbox, makeMemoryStorage, GS: sandbox.window.GameStorage };
}

test("sanitizePilotName strips control chars, trims, bounds length, and falls back safely", () => {
  const { GS } = loadStorage();
  assert(GS, "GameStorage must load");
  const hugeName = "A".repeat(50000);
  assert.equal(GS.sanitizePilotName(hugeName, "Kid 1").length, 18);
  assert.equal(GS.sanitizePilotName("  \u0000Corbin\n\t  ", "Kid 1"), "Corbin");
  assert.equal(GS.sanitizePilotName("   ", "Kid 1"), "Kid 1");
});

test("MGQ1 export/import preserves locked sub-lessons, stats, and multi-kid profiles", () => {
  const { sandbox, makeMemoryStorage, GS } = loadStorage();
  const sourceRoot = GS.loadRoot();
  sourceRoot.kids.kid_1.pilotName = "Corbin 🚀";
  sourceRoot.kids.kid_1.coins = 250;
  sourceRoot.kids.kid_1.totalCorrect = 42;
  sourceRoot.kids.kid_1.lockedSubLessons = ["add-fractions-raw", "add-negative-numbers"];
  sourceRoot.kids.kid_1.questionStats = {
    add1_01: { correct: 4, wrong: 1, bestTimeSec: 1.8, lastTimeSec: 2.1, masteryPoints: 50, lastWrong: false }
  };
  GS.saveRoot(sourceRoot);

  const codeOne = GS.exportSaveCode(sourceRoot, "active");
  assert(codeOne.startsWith("MGQ1:"), "Export should carry MGQ1: schema prefix");
  assert(!codeOne.includes("Corbin"), "MGQ1 Base64 payload should be encoded");

  sandbox.localStorage = makeMemoryStorage();
  sandbox.window.localStorage = sandbox.localStorage;
  const destRoot = GS.loadRoot();
  const impRes = GS.importSaveCode(destRoot, codeOne, "merge");
  assert.equal(impRes.ok, true);
  assert.equal(impRes.count, 1);
  assert.equal(impRes.schemaVersion, 1);
  assert.equal(destRoot.kids[destRoot.activeKidId].pilotName, "Corbin 🚀");
  assert.equal(destRoot.kids[destRoot.activeKidId].coins, 250);
  assert.deepEqual([...destRoot.kids[destRoot.activeKidId].lockedSubLessons], ["add-fractions-raw", "add-negative-numbers"]);
  assert.equal(destRoot.kids[destRoot.activeKidId].questionStats.add1_01.masteryPoints, 50);

  sourceRoot.kids.kid_2.pilotName = "Jacky";
  const impAll = GS.importSaveCode(destRoot, GS.exportSaveCode(sourceRoot, "all"), "merge");
  assert.equal(impAll.ok, true);
  assert.equal(impAll.count, 2);

  const replaceRes = GS.importSaveCode(destRoot, codeOne, "replace_active");
  assert.equal(replaceRes.ok, true);
});

test("MGQ1 import blocks malformed input, oversized strings, prototype pollution, and stat overflow", () => {
  const { sandbox, GS } = loadStorage();
  const destRoot = GS.loadRoot();

  assert.equal(GS.importSaveCode(destRoot, "", "merge").ok, false);
  assert.equal(GS.importSaveCode(destRoot, "X".repeat(500001), "merge").ok, false);
  assert.equal(GS.importSaveCode(destRoot, "MGQ1:!!!notbase64!!!", "merge").ok, false);

  const evilPayload = JSON.stringify({
    schemaVersion: 1,
    app: "math-galaxy",
    kids: [
      {
        __proto__: { polluted: true },
        pilotName: "<img src=x onerror=alert(1)>",
        coins: 999999999999,
        totalCorrect: -50,
        lockedSubLessons: ["ok-lesson", "<script>alert(1)</script>"],
        questionStats: {
          __proto__: { evil: 1 },
          "bad<script>": { c: 1, w: 0, m: 50 },
          add1_01: { c: 2, w: 0, m: 9999 }
        }
      }
    ]
  });
  const evilCode = "MGQ1:" + sandbox.btoa(evilPayload);
  const evilRes = GS.importSaveCode(destRoot, evilCode, "merge");
  assert.equal(evilRes.ok, true);
  assert.equal(({}).polluted, undefined, "Prototype pollution must be blocked");

  const importedEvilKid = destRoot.kids[destRoot.activeKidId];
  assert(importedEvilKid.pilotName.length <= 18);
  assert.equal(importedEvilKid.coins, 10000000);
  assert.equal(importedEvilKid.totalCorrect, 0);
  assert.deepEqual([...importedEvilKid.lockedSubLessons], ["ok-lesson"]);
  assert.equal(importedEvilKid.questionStats["bad<script>"], undefined);
  assert.equal(importedEvilKid.questionStats.add1_01.masteryPoints, 50);
});

test("index.html declares offline CSP meta tag and Help modal elements", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
  assert(indexHtml.includes('http-equiv="Content-Security-Policy"'));
  assert(indexHtml.includes("connect-src 'none'"));
  assert(indexHtml.includes('id="help-modal"'));
  assert(indexHtml.includes('id="help-info-btn"'));
});
