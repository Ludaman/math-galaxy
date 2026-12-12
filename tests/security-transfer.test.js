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
  sourceRoot.kids.kid_1.autoPlayBonusGame = true;
  sourceRoot.kids.kid_1.bonusProblemsInterval = 15;
  sourceRoot.kids.kid_1.bonusCorrectProgress = 7;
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
  assert.equal(destRoot.kids[destRoot.activeKidId].autoPlayBonusGame, true);
  assert.equal(destRoot.kids[destRoot.activeKidId].bonusProblemsInterval, 15);
  assert.equal(destRoot.kids[destRoot.activeKidId].bonusCorrectProgress, 7);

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

test("index.html declares strict same-origin CSP meta tag and Help modal elements", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
  assert(indexHtml.includes('http-equiv="Content-Security-Policy"'));
  assert(indexHtml.includes("connect-src 'self'"));
  assert(indexHtml.includes("worker-src 'self'"));
  assert(!indexHtml.includes("https://*"), "CSP must not allow wildcard external origins");
  assert(indexHtml.includes('id="help-modal"'));
  assert(indexHtml.includes('id="help-info-btn"'));
});

test("sw.js carries forward unchanged versioned assets and serves cache-first offline", async () => {
  const vm = require("node:vm");
  const swCode = fs.readFileSync(path.join(ROOT_DIR, "sw.js"), "utf8");

  const listeners = {};
  const cacheStore = new Map();
  const makeCacheObj = (map) => ({
    match: async (req) => {
      const url = typeof req === "string" ? req : req.url;
      return map.get(url) || undefined;
    },
    put: async (req, resp) => {
      const url = typeof req === "string" ? req : req.url;
      map.set(url, resp);
    }
  });

  // Seed older v1.3.0 cache with unchanged data/js/manifest assets (rewards.js/svg-renderer.js now bumped to v1.4.0/v1.5.0)
  const origin = "https://ludaman.github.io/math-galaxy/";
  const oldMap = new Map();
  const makeResp = (body) => ({ ok: true, status: 200, body, clone() { return makeResp(body); } });
  const carriedPaths = [
    "manifest.json?v=1.2.3",
    "data/addition.js?v=1.2.0",
    "data/subtraction.js?v=1.2.0",
    "data/multiplication.js?v=1.2.0",
    "data/division.js?v=1.2.0",
    "data/rewards.js?v=1.2.6",
    "js/sound.js?v=1.2.0",
    "js/svg-renderer.js?v=1.4.0",
    "js/storage.js?v=1.2.0"
  ];
  for (const p of carriedPaths) {
    oldMap.set(new URL("./" + p, origin).href, makeResp("cached:" + p));
  }
  cacheStore.set("math-galaxy-v1.3.0", oldMap);

  const fetchedUrls = [];
  const sandbox = {
    URL,
    Promise,
    caches: {
      keys: async () => [...cacheStore.keys()],
      open: async (name) => {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        return makeCacheObj(cacheStore.get(name));
      },
      delete: async (name) => cacheStore.delete(name)
    },
    fetch: async (req) => {
      const u = typeof req === "string" ? req : req.url;
      fetchedUrls.push(u);
      return makeResp("net:" + u);
    },
    self: {
      location: { href: origin + "sw.js", origin: "https://ludaman.github.io" },
      addEventListener: (type, fn) => { listeners[type] = fn; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} }
    }
  };
  sandbox.self.window = sandbox.self;
  vm.createContext(sandbox);
  vm.runInContext(swCode, sandbox, { filename: "sw.js" });

  // Run install -> unchanged assets copied locally, only shell + bumped + new minigame files fetched
  let installPromise;
  listeners.install({ waitUntil: (p) => { installPromise = p; } });
  await installPromise;
  assert.equal(fetchedUrls.length, 19, `Expected only 19 changed/new/shell fetches, got ${fetchedUrls.length}`);

  // Run activate -> old v1.3.0 cache deleted
  let activatePromise;
  listeners.activate({ waitUntil: (p) => { activatePromise = p; } });
  await activatePromise;
  assert.equal(cacheStore.has("math-galaxy-v1.3.0"), false);

  // Run fetch -> cached same-origin request returns with ZERO network fetches
  const priorFetches = fetchedUrls.length;
  let respondedPromise = null;
  listeners.fetch({
    request: { method: "GET", url: origin + "data/addition.js?v=1.2.0", mode: "same-origin" },
    respondWith: (p) => { respondedPromise = p; }
  });
  const hit = await respondedPromise;
  assert.equal(hit.body, "cached:data/addition.js?v=1.2.0");
  assert.equal(fetchedUrls.length, priorFetches);

  // Cross-origin & sw.js are ignored
  let crossResponded = false;
  listeners.fetch({
    request: { method: "GET", url: "https://example.com/evil.js" },
    respondWith: () => { crossResponded = true; }
  });
  assert.equal(crossResponded, false);

  let swResponded = false;
  listeners.fetch({
    request: { method: "GET", url: origin + "sw.js" },
    respondWith: () => { swResponded = true; }
  });
  assert.equal(swResponded, false);
});
