// Compact deterministic text-level parser, serializer & built-in campaigns for Gate Blitz
window.GATE_BLITZ_LEVELS = (function () {
  const STORAGE_KEY = "math_galaxy_gate_blitz_custom_v1";

  const ENEMY_TYPES = {
    grunt: { id: "grunt", label: "Scout Blob", icon: "🟢", color: "#4ade80", speed: 82, hpMult: 1.0, radius: 14, breachCost: 1 },
    sprinter: { id: "sprinter", label: "Dart Raider", icon: "🟡", color: "#facc15", speed: 128, hpMult: 0.72, radius: 12, breachCost: 1 },
    zigzag: { id: "zigzag", label: "Warp Weaver", icon: "🔷", color: "#38bdf8", speed: 94, hpMult: 1.15, radius: 14, breachCost: 1 },
    shield: { id: "shield", label: "Armored Tank", icon: "🛡️", color: "#a855f7", speed: 58, hpMult: 2.7, radius: 19, breachCost: 2 },
    boss: { id: "boss", label: "Dreadnought", icon: "👹", color: "#ef4444", speed: 36, hpMult: 7.5, radius: 30, breachCost: 5 }
  };

  const WEAPON_CATALOG = [
    { id: "blaster", label: "Pulse Blaster", icon: "🔫", color: "#38bdf8" },
    { id: "twin-pulse", label: "Twin Pulse", icon: "⚡", color: "#60a5fa" },
    { id: "tri-laser", label: "Tri-Beam Laser", icon: "🔦", color: "#fb7185" },
    { id: "gatling", label: "Hyper Gatling", icon: "🔥", color: "#facc15" },
    { id: "plasma-cannon", label: "Plasma Cannon", icon: "🔮", color: "#c084fc" },
    { id: "tesla-bolt", label: "Tesla Arc", icon: "🌩️", color: "#2dd4bf" }
  ];

  // Compact plain-text level files (< 800 bytes each) for predictable, deterministically beatable layouts
  const BUILTIN_LEVEL_TEXTS = [
`# LEVEL: level-1 | Bridge Ambush | 🌉 | seed=101 | Pick boost gates, crack weapon crates & beat the Dreadnought!
@0.0  GATE   L  +2
@0.0  SUB    R  -2
@1.6  WAVE   grunt    C   n=4  hp=10
@3.4  BOX    L  hp=18    drop=weapon:twin-pulse
@3.4  BOX    R  hp=20    drop=none
@5.5  HP     mult=1.4
@6.0  GATE   L  x2
@6.0  SUB    R  -3
@7.8  WAVE   sprinter R   n=5  hp=12
@10.2 BOX    C  hp=48    drop=weapon:tri-laser
@12.2 WAVE   zigzag   L   n=4  hp=22
@14.4 HP     mult=1.9
@14.8 GATE   R  +4
@14.8 SUB    L  -4
@16.6 WAVE   shield   C   n=2  hp=58
@19.2 WEAPON R  plasma-cannon  hp=38
@21.5 WAVE   grunt    L   n=5  hp=24
@24.0 WAVE   boss     C   n=1  hp=220`,

`# LEVEL: level-2 | Crate Gauntlet | 📦 | seed=202 | Focus fire to smash heavy armored boxes and unlock Gatling firepower!
@0.0  BOX    L  hp=16    drop=squad:+2
@0.0  SUB    R  -3
@1.8  WAVE   sprinter C   n=4  hp=12
@3.8  GATE   L  x2
@3.8  BOX    R  hp=34    drop=weapon:gatling
@6.0  WAVE   zigzag   C   n=5  hp=20
@8.4  HP     mult=1.6
@8.8  BOX    L  hp=65    drop=weapon:tesla-bolt
@8.8  BOX    R  hp=65    drop=none
@11.4 WAVE   shield   L   n=2  hp=55
@11.8 GATE   R  +5
@14.0 SUB    C  /2
@14.0 GATE   L  x2
@16.2 WAVE   sprinter R   n=6  hp=22
@18.5 HP     mult=2.2
@19.0 WEAPON C  plasma-cannon  hp=55
@21.5 WAVE   zigzag   R   n=5  hp=34
@24.2 WAVE   shield   C   n=3  hp=85
@27.2 WAVE   boss     C   n=1  hp=340`,

`# LEVEL: level-3 | Dreadnought Siege | 🛸 | seed=303 | Tough division gates & rising HP checkpoints test your lane routing!
@0.0  GATE   L  +3
@0.0  SUB    R  -3
@1.6  WAVE   grunt    C   n=5  hp=14
@3.6  BOX    L  hp=30    drop=weapon:twin-pulse
@3.6  SUB    R  -4
@5.8  HP     mult=1.5
@6.2  WAVE   sprinter L   n=6  hp=18
@8.6  GATE   R  x2
@8.6  BOX    C  hp=55    drop=weapon:tri-laser
@11.0 WAVE   zigzag   C   n=5  hp=28
@13.5 HP     mult=2.1
@13.8 SUB    L  /2
@13.8 GATE   R  +6
@16.0 BOX    R  hp=90    drop=weapon:plasma-cannon
@18.5 WAVE   shield   L   n=3  hp=80
@21.2 HP     mult=2.7
@21.6 GATE   L  x2
@21.6 SUB    C  -6
@24.0 WEAPON R  tesla-bolt  hp=70
@26.5 WAVE   sprinter C   n=7  hp=32
@29.2 WAVE   shield   R   n=3  hp=110
@32.0 WAVE   boss     C   n=1  hp=480`
  ];

  function createSeededRng(seedVal) {
    let s = (Math.floor(Number(seedVal)) || 101) >>> 0;
    return function nextRand() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeLane(raw) {
    const up = String(raw || "C").trim().toUpperCase();
    if (up === "L" || up === "LEFT") return "L";
    if (up === "R" || up === "RIGHT") return "R";
    return "C";
  }

  function parseMathOp(expr) {
    const clean = String(expr || "+2").trim().replace(/\s+/g, "");
    const m = clean.match(/^([+\-*xX\/÷])(\d+(?:\.\d+)?)$/);
    if (!m) return { op: "+", val: 2, label: "+2" };
    let op = m[1];
    if (op === "x" || op === "X") op = "*";
    if (op === "÷") op = "/";
    const val = Math.max(1, Number(m[2]) || 2);
    const sym = op === "*" ? "×" : op === "/" ? "÷" : op;
    return { op, val, label: `${sym}${val}` };
  }

  function parseKvTokens(tokens) {
    const out = {};
    for (let i = 0; i < tokens.length; i++) {
      const idx = tokens[i].indexOf("=");
      if (idx > 0) {
        out[tokens[i].slice(0, idx).toLowerCase()] = tokens[i].slice(idx + 1);
      }
    }
    return out;
  }

  function parseLevelText(rawText) {
    const lines = String(rawText || "").split(/\r?\n/);
    const level = {
      id: "custom-level",
      title: "Custom Mission",
      icon: "🛠️",
      seed: 101,
      desc: "Custom level built in Gate Blitz Level Builder.",
      events: []
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith("#")) {
        const headerMatch = line.match(/^#\s*LEVEL\s*:\s*(.+)$/i);
        if (headerMatch) {
          const parts = headerMatch[1].split("|").map((p) => p.trim());
          if (parts[0]) level.id = parts[0].replace(/[^a-zA-Z0-9_-]/g, "-");
          if (parts[1]) level.title = parts[1].slice(0, 40);
          if (parts[2]) level.icon = parts[2].slice(0, 6);
          if (parts[3]) {
            const sm = parts[3].match(/seed\s*=\s*(\d+)/i);
            if (sm) level.seed = Math.max(1, parseInt(sm[1], 10));
          }
          if (parts[4]) level.desc = parts[4].slice(0, 120);
        }
        continue;
      }

      if (!line.startsWith("@")) continue;
      const parts = line.split(/\s+/);
      const t = Math.max(0, Number(parts[0].slice(1)) || 0);
      const kind = String(parts[1] || "").toUpperCase();
      const kv = parseKvTokens(parts.slice(2));

      if (kind === "GATE" || kind === "SUB") {
        const lane = normalizeLane(parts[2]);
        const math = parseMathOp(parts[3] || (kind === "SUB" ? "-2" : "+2"));
        level.events.push({
          t,
          kind: kind === "SUB" || math.op === "-" || math.op === "/" ? "sub" : "gate",
          lane,
          op: math.op,
          val: math.val
        });
      } else if (kind === "BOX") {
        const lane = normalizeLane(parts[2]);
        level.events.push({
          t,
          kind: "box",
          lane,
          hp: Math.max(5, Number(kv.hp) || 25),
          drop: kv.drop || "none"
        });
      } else if (kind === "WEAPON") {
        const lane = normalizeLane(parts[2]);
        const weaponId = WEAPON_CATALOG.some((w) => w.id === parts[3]) ? parts[3] : "twin-pulse";
        level.events.push({
          t,
          kind: "weapon",
          lane,
          weaponId,
          hp: Math.max(5, Number(kv.hp) || 30)
        });
      } else if (kind === "WAVE") {
        const enemyType = ENEMY_TYPES[parts[2]] ? parts[2] : "grunt";
        const lane = normalizeLane(parts[3]);
        level.events.push({
          t,
          kind: "wave",
          enemyType,
          lane,
          count: Math.max(1, Math.min(20, Math.round(Number(kv.n) || 4))),
          hp: Math.max(4, Number(kv.hp) || 15)
        });
      } else if (kind === "HP") {
        level.events.push({
          t,
          kind: "hp",
          mult: Math.max(0.5, Math.min(20, Number(kv.mult) || 1.5))
        });
      }
    }

    level.events.sort((a, b) => a.t - b.t);
    return level;
  }

  function serializeLevelText(levelObj) {
    const lv = levelObj || {};
    const id = String(lv.id || "custom-level").replace(/[^a-zA-Z0-9_-]/g, "-");
    const title = String(lv.title || "Custom Mission").replace(/\|/g, "-").slice(0, 40);
    const icon = String(lv.icon || "🛠️").replace(/\|/g, "").slice(0, 6);
    const seed = Math.max(1, Math.round(Number(lv.seed) || 101));
    const desc = String(lv.desc || "Built in Gate Blitz Level Builder").replace(/\|/g, "-").slice(0, 120);
    const header = `# LEVEL: ${id} | ${title} | ${icon} | seed=${seed} | ${desc}`;

    const events = Array.isArray(lv.events) ? lv.events.slice().sort((a, b) => a.t - b.t) : [];
    const lines = [header];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const tStr = `@${Number(ev.t || 0).toFixed(1)}`;
      const lane = normalizeLane(ev.lane);
      if (ev.kind === "gate" || ev.kind === "sub") {
        const tag = ev.kind === "sub" ? "SUB" : "GATE";
        const sym = ev.op === "*" ? "x" : ev.op === "/" ? "/" : ev.op === "-" ? "-" : "+";
        lines.push(`${tStr}  ${tag.padEnd(6)} ${lane}  ${sym}${ev.val}`);
      } else if (ev.kind === "box") {
        lines.push(`${tStr}  BOX    ${lane}  hp=${Math.round(ev.hp || 25)}  drop=${ev.drop || "none"}`);
      } else if (ev.kind === "weapon") {
        lines.push(`${tStr}  WEAPON ${lane}  ${ev.weaponId || "twin-pulse"}  hp=${Math.round(ev.hp || 30)}`);
      } else if (ev.kind === "wave") {
        lines.push(`${tStr}  WAVE   ${String(ev.enemyType || "grunt").padEnd(8)} ${lane}  n=${ev.count || 4}  hp=${Math.round(ev.hp || 15)}`);
      } else if (ev.kind === "hp") {
        lines.push(`${tStr}  HP     mult=${Number(ev.mult || 1.5).toFixed(2)}`);
      }
    }
    return lines.join("\n");
  }

  function estimateLevelStats(levelObj) {
    const events = (levelObj && Array.isArray(levelObj.events) ? levelObj.events : []).slice().sort((a, b) => a.t - b.t);
    let hpMult = 1;
    let totalHp = 0;
    let maxDuration = 0;
    let estSquad = 1;
    let weaponCount = 0;
    let enemyCount = 0;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      maxDuration = Math.max(maxDuration, Number(ev.t) || 0);
      if (ev.kind === "hp") {
        hpMult = Math.max(1, Number(ev.mult) || 1);
      } else if (ev.kind === "wave") {
        const cnt = Number(ev.count) || 1;
        enemyCount += cnt;
        totalHp += cnt * (Number(ev.hp) || 10) * hpMult;
      } else if (ev.kind === "box") {
        totalHp += Number(ev.hp) || 20;
        if (String(ev.drop || "").startsWith("weapon:")) weaponCount += 1;
      } else if (ev.kind === "weapon") {
        totalHp += Number(ev.hp) || 25;
        weaponCount += 1;
      } else if (ev.kind === "gate") {
        if (ev.op === "*") estSquad = Math.min(28, estSquad * (ev.val || 2));
        else estSquad = Math.min(28, estSquad + (ev.val || 2));
      }
    }

    return {
      durationSec: Math.round(maxDuration + 8),
      totalHp: Math.round(totalHp),
      peakHpMult: Number(hpMult.toFixed(2)),
      estPeakSquad: Math.round(estSquad),
      enemyCount,
      weaponCount,
      byteSize: serializeLevelText(levelObj).length
    };
  }

  function getBuiltinLevels() {
    return BUILTIN_LEVEL_TEXTS.map((txt) => parseLevelText(txt));
  }

  function loadCustomLevels() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item) => (typeof item === "string" ? parseLevelText(item) : parseLevelText(serializeLevelText(item))));
    } catch (_err) {
      return [];
    }
  }

  function saveCustomLevel(levelObj) {
    const parsed = typeof levelObj === "string" ? parseLevelText(levelObj) : levelObj;
    const text = serializeLevelText(parsed);
    const list = loadCustomLevels().filter((l) => l.id !== parsed.id);
    list.unshift(parseLevelText(text));
    const trimmed = list.slice(0, 12);
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed.map(serializeLevelText)));
      }
    } catch (_err) {
      // Ignore storage quota issues gracefully
    }
    return trimmed;
  }

  function deleteCustomLevel(levelId) {
    const list = loadCustomLevels().filter((l) => l.id !== levelId);
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list.map(serializeLevelText)));
      }
    } catch (_err) {
      // Ignore storage issues
    }
    return list;
  }

  return {
    ENEMY_TYPES,
    WEAPON_CATALOG,
    BUILTIN_LEVEL_TEXTS,
    getBuiltinLevels,
    parseLevelText,
    serializeLevelText,
    estimateLevelStats,
    loadCustomLevels,
    saveCustomLevel,
    deleteCustomLevel,
    createSeededRng
  };
})();
