// LocalStorage persistence supporting dynamic kid profiles + shared leaderboard

window.GameStorage = (function () {
  const PROFILES_KEY = "math_galaxy_profiles_v1";
  const LEGACY_KEY = "math_galaxy_save_v1";
  const SAVE_SCHEMA_VERSION = 1;
  const EXPORT_PREFIX = "MGQ1:";
  const MAX_IMPORT_CHARS = 500000;
  const MAX_KIDS_COUNT = 20;
  const MAX_STATS_ENTRIES = 3000;
  const MAX_LEADERBOARD_ENTRIES = 100;
  const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const ALLOWED_LAYOUTS = new Set(["mix", "mixed", "horizontal", "vertical"]);

  function sanitizeText(raw, maxLen, fallback) {
    if (raw === null || raw === undefined) return fallback || "";
    const cleaned = String(raw)
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);
    return cleaned || (fallback || "");
  }

  function sanitizePilotName(raw, fallback) {
    return sanitizeText(raw, 18, fallback || "Kid 1");
  }

  function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function sanitizeStringArray(arr, maxItems, maxItemLen, safeRegex) {
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < arr.length && out.length < maxItems; i++) {
      if (typeof arr[i] !== "string") continue;
      const val = arr[i].trim().slice(0, maxItemLen);
      if (!val || FORBIDDEN_KEYS.has(val)) continue;
      if (safeRegex && !safeRegex.test(val)) continue;
      if (!seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    }
    return out;
  }

  function defaultKidState(name) {
    return {
      pilotName: sanitizePilotName(name, "Kid 1"),
      coins: 20, // starter coins so players can try customizing quickly
      totalCorrect: 0,
      totalAttempted: 0,
      bestStreak: 0,
      dailyStreak: 0,
      lastDailyBonusDate: "",
      petHappiness: 65,
      petTreatsGiven: 0,
      bossWins: 0,
      earnedBadges: [],
      problemLayout: "mix",
      unlockedItems: [
        "paint-cobalt",
        "trail-classic",
        "decal-star",
        "weapon-none",
        "suit-sky",
        "hat-none",
        "aura-none",
        "anim-dance"
      ],
      equipped: {
        shipId: "comet-cruiser",
        shipPaintId: "paint-cobalt",
        shipTrailId: "trail-classic",
        shipDecalId: "decal-star",
        shipWeaponId: "weapon-none",
        petId: "astro-pup",
        petSuitId: "suit-sky",
        petHatId: "hat-none",
        petAuraId: "aura-none",
        petAnimId: "anim-dance"
      },
      // { [problemId]: { correct: number, wrong: number, bestTimeSec: number|null, lastTimeSec: number|null, masteryPoints: number, lastWrong: boolean } }
      questionStats: {},
      // Battle pass tier numbers already claimed
      claimedPassTiers: [],
      // Sub-lesson IDs excluded from Quick Play random modes (Quick Play, Mystery Pod, Alien Scanner, Asteroid Attack)
      lockedSubLessons: [],
      // Tracks which defaultLocked sub-lessons have already been initialized for this profile
      seenDefaultLocks: [],
      // Bonus mini-game settings & progress after math missions
      autoPlayBonusGame: false,
      bonusProblemsInterval: 20,
      bonusCorrectProgress: 0
    };
  }

  function normalizeQuestionStats(rawStats) {
    const out = {};
    if (!rawStats || typeof rawStats !== "object" || Array.isArray(rawStats)) return out;
    let count = 0;
    for (const [id, st] of Object.entries(rawStats)) {
      if (count >= MAX_STATS_ENTRIES) break;
      if (FORBIDDEN_KEYS.has(id) || !/^[a-z0-9_-]{1,40}$/i.test(id)) continue;
      if (!st || typeof st !== "object" || Array.isArray(st)) continue;
      // Support both verbose keys and compact v1 export keys (c, w, b, l, m, lw)
      const correct = clampInt(st.correct !== undefined ? st.correct : st.c, 0, 100000, 0);
      const wrong = clampInt(st.wrong !== undefined ? st.wrong : st.w, 0, 100000, 0);
      const rawMastery = st.masteryPoints !== undefined ? st.masteryPoints : st.m;
      const pts =
        typeof rawMastery === "number" && Number.isFinite(rawMastery)
          ? Math.max(0, Math.min(50, Math.round(rawMastery)))
          : Math.max(0, Math.min(50, correct * 12 - wrong * 10));
      const rawBest = st.bestTimeSec !== undefined ? st.bestTimeSec : st.b;
      const rawLast = st.lastTimeSec !== undefined ? st.lastTimeSec : st.l;
      const bestTimeSec =
        typeof rawBest === "number" && Number.isFinite(rawBest) && rawBest >= 0 && rawBest <= 3600
          ? Number(rawBest.toFixed(1))
          : null;
      const lastTimeSec =
        typeof rawLast === "number" && Number.isFinite(rawLast) && rawLast >= 0 && rawLast <= 3600
          ? Number(rawLast.toFixed(1))
          : null;
      const lastWrong = !!(st.lastWrong !== undefined ? st.lastWrong : st.lw);

      out[id] = {
        correct,
        wrong,
        bestTimeSec,
        lastTimeSec,
        masteryPoints: pts,
        lastWrong
      };
      count++;
    }
    return out;
  }

  function normalizeEquipped(rawEquipped, baseEquipped) {
    const out = { ...baseEquipped };
    if (!rawEquipped || typeof rawEquipped !== "object" || Array.isArray(rawEquipped)) return out;
    for (const key of Object.keys(baseEquipped)) {
      const val = rawEquipped[key];
      if (typeof val === "string" && /^[a-z0-9_-]{1,40}$/i.test(val.trim())) {
        out[key] = val.trim();
      }
    }
    return out;
  }

  function normalizeKid(raw, fallbackName) {
    const base = defaultKidState(fallbackName);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
    const name = sanitizePilotName(raw.pilotName, fallbackName || "Kid 1");
    const idRegex = /^[a-z0-9_-]{1,48}$/i;
    const claimedPassTiers = Array.isArray(raw.claimedPassTiers)
      ? Array.from(
          new Set(
            raw.claimedPassTiers
              .map((t) => clampInt(t, 1, 500, -1))
              .filter((t) => t > 0)
          )
        ).slice(0, 200)
      : [];

    const lastDailyBonusDate =
      typeof raw.lastDailyBonusDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastDailyBonusDate.trim())
        ? raw.lastDailyBonusDate.trim()
        : "";

    return {
      pilotName: name,
      coins: clampInt(raw.coins, 0, 10000000, base.coins),
      totalCorrect: clampInt(raw.totalCorrect, 0, 10000000, 0),
      totalAttempted: clampInt(raw.totalAttempted, 0, 10000000, 0),
      bestStreak: clampInt(raw.bestStreak, 0, 100000, 0),
      dailyStreak: clampInt(raw.dailyStreak, 0, 10000, 0),
      lastDailyBonusDate,
      petHappiness: clampInt(raw.petHappiness, 0, 100, base.petHappiness),
      petTreatsGiven: clampInt(raw.petTreatsGiven, 0, 100000, 0),
      bossWins: clampInt(raw.bossWins, 0, 100000, 0),
      earnedBadges: sanitizeStringArray(raw.earnedBadges, 100, 48, idRegex),
      problemLayout: ALLOWED_LAYOUTS.has(raw.problemLayout) ? raw.problemLayout : "mix",
      equipped: normalizeEquipped(raw.equipped, base.equipped),
      unlockedItems: Array.from(
        new Set([...base.unlockedItems, ...sanitizeStringArray(raw.unlockedItems, 300, 48, idRegex)])
      ),
      claimedPassTiers,
      lockedSubLessons: sanitizeStringArray(raw.lockedSubLessons, 300, 48, idRegex),
      seenDefaultLocks: sanitizeStringArray(raw.seenDefaultLocks, 300, 48, idRegex),
      questionStats: normalizeQuestionStats(raw.questionStats),
      autoPlayBonusGame: Boolean(raw.autoPlayBonusGame),
      bonusProblemsInterval: clampInt(raw.bonusProblemsInterval, 1, 200, 20),
      bonusCorrectProgress: clampInt(raw.bonusCorrectProgress, 0, 500, 0)
    };
  }

  function sanitizeLeaderboard(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    for (let i = 0; i < rawList.length && out.length < MAX_LEADERBOARD_ENTRIES; i++) {
      const entry = rawList[i];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      out.push({
        profileId: sanitizeText(entry.profileId, 32, "kid_1"),
        name: sanitizePilotName(entry.name, "Player"),
        operation: sanitizeText(entry.operation, 24, "addition"),
        subLessonTitle: sanitizeText(entry.subLessonTitle, 48, "Mission"),
        correct: clampInt(entry.correct, 0, 500, 0),
        total: clampInt(entry.total, 1, 500, 10),
        elapsedSec: Math.max(0.1, Math.min(3600, Number(entry.elapsedSec) || 10)),
        secPerCorrect: Math.max(0.05, Math.min(600, Number(entry.secPerCorrect) || 5)),
        isNpc: !!entry.isNpc,
        ts: clampInt(entry.ts, 0, Number.MAX_SAFE_INTEGER, Date.now())
      });
    }
    return out;
  }

  function defaultRoot() {
    return {
      activeKidId: "kid_1",
      muted: false,
      kids: {
        kid_1: defaultKidState("Kid 1"),
        kid_2: defaultKidState("Kid 2")
      },
      sharedLeaderboard: []
    };
  }

  function loadRoot() {
    try {
      const rawProfiles = localStorage.getItem(PROFILES_KEY);
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles);
        const kidsRaw = parsed && parsed.kids && typeof parsed.kids === "object" ? parsed.kids : {};
        const kids = {};
        const rawEntries = Object.entries(kidsRaw);
        if (rawEntries.length === 0) {
          kids.kid_1 = defaultKidState("Kid 1");
          kids.kid_2 = defaultKidState("Kid 2");
        } else {
          rawEntries.slice(0, MAX_KIDS_COUNT).forEach(([id, rawKid], idx) => {
            if (FORBIDDEN_KEYS.has(id) || !/^[a-z0-9_-]{1,32}$/i.test(id)) return;
            kids[id] = normalizeKid(rawKid, `Kid ${idx + 1}`);
          });
          if (Object.keys(kids).length === 0) {
            kids.kid_1 = defaultKidState("Kid 1");
            kids.kid_2 = defaultKidState("Kid 2");
          }
        }
        const validIds = Object.keys(kids);
        const activeId = validIds.includes(parsed.activeKidId) ? parsed.activeKidId : validIds[0];
        return {
          activeKidId: activeId,
          muted: !!parsed.muted,
          kids,
          sharedLeaderboard: sanitizeLeaderboard(parsed.sharedLeaderboard)
        };
      }

      // Migrate any legacy single-player save into Kid 1 so existing progress isn't lost
      const rawLegacy = localStorage.getItem(LEGACY_KEY);
      if (rawLegacy) {
        const legacy = JSON.parse(rawLegacy);
        const root = defaultRoot();
        const migratedName =
          legacy.pilotName && legacy.pilotName !== "Space Kid"
            ? sanitizePilotName(legacy.pilotName, "Kid 1")
            : "Kid 1";
        root.kids.kid_1 = normalizeKid({ ...legacy, pilotName: migratedName }, "Kid 1");
        root.muted = !!legacy.muted;
        if (Array.isArray(legacy.leaderboard)) {
          root.sharedLeaderboard = sanitizeLeaderboard(
            legacy.leaderboard.map((entry) => ({
              ...entry,
              profileId: "kid_1",
              name: migratedName
            }))
          );
        }
        saveRoot(root);
        return root;
      }

      return defaultRoot();
    } catch (e) {
      return defaultRoot();
    }
  }

  function saveRoot(root) {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(root));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function addKid(root, customName) {
    if (Object.keys(root.kids).length >= MAX_KIDS_COUNT) {
      return { id: root.activeKidId, kid: root.kids[root.activeKidId], limitReached: true };
    }
    const count = Object.keys(root.kids).length + 1;
    let nextNum = count;
    while (root.kids[`kid_${nextNum}`]) nextNum += 1;
    const id = `kid_${nextNum}`;
    const name = sanitizePilotName(customName, `Kid ${nextNum}`);
    root.kids[id] = defaultKidState(name);
    root.activeKidId = id;
    saveRoot(root);
    return { id, kid: root.kids[id] };
  }

  function resetActiveKid(root) {
    const id = root.activeKidId;
    const keepName = root.kids[id] ? sanitizePilotName(root.kids[id].pilotName, "Kid 1") : "Kid 1";
    root.kids[id] = defaultKidState(keepName);
    root.sharedLeaderboard = root.sharedLeaderboard.filter((entry) => entry.profileId !== id);
    saveRoot(root);
    return root.kids[id];
  }

  function encodeUtf8Base64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function decodeUtf8Base64(b64) {
    const cleanB64 = String(b64).replace(/\s+/g, "");
    const binary = atob(cleanB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function compactStatsForExport(stats) {
    const out = {};
    if (!stats || typeof stats !== "object") return out;
    for (const [id, st] of Object.entries(stats)) {
      if (!st || FORBIDDEN_KEYS.has(id)) continue;
      const item = {
        c: clampInt(st.correct, 0, 100000, 0),
        w: clampInt(st.wrong, 0, 100000, 0),
        m: clampInt(st.masteryPoints, 0, 50, 0)
      };
      if (typeof st.bestTimeSec === "number") item.b = Number(st.bestTimeSec.toFixed(1));
      if (typeof st.lastTimeSec === "number") item.l = Number(st.lastTimeSec.toFixed(1));
      if (st.lastWrong) item.lw = true;
      out[id] = item;
    }
    return out;
  }

  function serializeKidForExport(kidId, kid) {
    return {
      id: kidId,
      pilotName: sanitizePilotName(kid.pilotName, "Kid 1"),
      coins: clampInt(kid.coins, 0, 10000000, 0),
      totalCorrect: clampInt(kid.totalCorrect, 0, 10000000, 0),
      totalAttempted: clampInt(kid.totalAttempted, 0, 10000000, 0),
      bestStreak: clampInt(kid.bestStreak, 0, 100000, 0),
      dailyStreak: clampInt(kid.dailyStreak, 0, 10000, 0),
      lastDailyBonusDate: typeof kid.lastDailyBonusDate === "string" ? kid.lastDailyBonusDate : "",
      petHappiness: clampInt(kid.petHappiness, 0, 100, 65),
      petTreatsGiven: clampInt(kid.petTreatsGiven, 0, 100000, 0),
      bossWins: clampInt(kid.bossWins, 0, 100000, 0),
      earnedBadges: Array.isArray(kid.earnedBadges) ? kid.earnedBadges : [],
      problemLayout: ALLOWED_LAYOUTS.has(kid.problemLayout) ? kid.problemLayout : "mix",
      unlockedItems: Array.isArray(kid.unlockedItems) ? kid.unlockedItems : [],
      equipped: kid.equipped || {},
      claimedPassTiers: Array.isArray(kid.claimedPassTiers) ? kid.claimedPassTiers : [],
      lockedSubLessons: Array.isArray(kid.lockedSubLessons) ? kid.lockedSubLessons : [],
      seenDefaultLocks: Array.isArray(kid.seenDefaultLocks) ? kid.seenDefaultLocks : [],
      questionStats: compactStatsForExport(kid.questionStats),
      autoPlayBonusGame: Boolean(kid.autoPlayBonusGame),
      bonusProblemsInterval: clampInt(kid.bonusProblemsInterval, 1, 200, 20),
      bonusCorrectProgress: clampInt(kid.bonusCorrectProgress, 0, 500, 0)
    };
  }

  function exportSaveCode(root, scope) {
    const entries =
      scope === "all"
        ? Object.entries(root.kids)
        : [[root.activeKidId, root.kids[root.activeKidId]]];
    const kidsList = entries
      .filter(([, kid]) => !!kid)
      .map(([kidId, kid]) => serializeKidForExport(kidId, kid));

    const payload = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      app: "math-galaxy",
      exportedAt: new Date().toISOString(),
      kids: kidsList
    };

    const json = JSON.stringify(payload);
    return EXPORT_PREFIX + encodeUtf8Base64(json);
  }

  function importSaveCode(root, rawText, mode) {
    if (typeof rawText !== "string") {
      return { ok: false, error: "Please paste a valid save code." };
    }
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { ok: false, error: "Paste a save code first before importing." };
    }
    if (trimmed.length > MAX_IMPORT_CHARS) {
      return { ok: false, error: "Save code is too large to import safely." };
    }

    let jsonText = "";
    try {
      const prefixMatch = trimmed.match(/^MGQ(\d+):([\s\S]+)$/i);
      if (prefixMatch) {
        jsonText = decodeUtf8Base64(prefixMatch[2]);
      } else if (trimmed.startsWith("{")) {
        jsonText = trimmed;
      } else {
        jsonText = decodeUtf8Base64(trimmed);
      }
    } catch (e) {
      return { ok: false, error: "Could not decode save code. Check that the full text was copied." };
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { ok: false, error: "Save code contains invalid data and could not be read." };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Unrecognized save format." };
    }

    const version = Number(parsed.schemaVersion);
    if (!Number.isInteger(version) || version < 1) {
      return { ok: false, error: "Missing or invalid save version number." };
    }
    if (parsed.app && parsed.app !== "math-galaxy") {
      return { ok: false, error: "This save code is not from Math Galaxy." };
    }

    // Backwards-compatible support: either `kids: [...]` array or single `kid: {...}` object
    let rawKids = [];
    if (Array.isArray(parsed.kids)) {
      rawKids = parsed.kids;
    } else if (parsed.kid && typeof parsed.kid === "object") {
      rawKids = [parsed.kid];
    }

    if (rawKids.length === 0 || rawKids.length > MAX_KIDS_COUNT) {
      return { ok: false, error: "No valid player profiles found in this save code." };
    }

    const importedNames = [];
    let lastUpdatedId = root.activeKidId;

    if (mode === "replace_active" && rawKids.length === 1) {
      const normalized = normalizeKid(rawKids[0], root.kids[root.activeKidId]?.pilotName || "Kid 1");
      root.kids[root.activeKidId] = normalized;
      lastUpdatedId = root.activeKidId;
      importedNames.push(normalized.pilotName);
    } else {
      rawKids.forEach((rawKid, idx) => {
        const normalized = normalizeKid(rawKid, `Kid ${idx + 1}`);
        const lowerTarget = normalized.pilotName.toLowerCase();
        const existingEntry = Object.entries(root.kids).find(
          ([, k]) => k.pilotName.toLowerCase() === lowerTarget
        );
        if (existingEntry) {
          root.kids[existingEntry[0]] = normalized;
          lastUpdatedId = existingEntry[0];
        } else if (Object.keys(root.kids).length < MAX_KIDS_COUNT) {
          let nextNum = Object.keys(root.kids).length + 1;
          while (root.kids[`kid_${nextNum}`]) nextNum += 1;
          const newId = `kid_${nextNum}`;
          root.kids[newId] = normalized;
          lastUpdatedId = newId;
        }
        importedNames.push(normalized.pilotName);
      });
    }

    if (importedNames.length === 0) {
      return { ok: false, error: "Profile limit reached; could not add new players." };
    }

    root.activeKidId = lastUpdatedId;
    saveRoot(root);
    return {
      ok: true,
      count: importedNames.length,
      names: importedNames,
      schemaVersion: version
    };
  }

  return {
    SAVE_SCHEMA_VERSION,
    sanitizePilotName,
    loadRoot,
    saveRoot,
    addKid,
    resetActiveKid,
    exportSaveCode,
    importSaveCode
  };
})();
