// Mini-Game 15: Gate Blitz (Deterministic Lane Shooter + Interactive Level Builder - Test Lab Only)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "gate-blitz",
  title: "Gate Blitz",
  icon: "🚧",
  tagline: "Slide left/right & auto-fire forward through multiplier gates, crates, weapon drops & 5 scaling enemy types — plus a Level Builder!",
  controlsHint: "Touch & Slide Left/Right Anywhere (or A/D / Arrows) • Auto-Shoots Forward",
  labOnly: true,
  timeMode: "min",
  scenarios: [
    { id: "level-1", icon: "🌉", label: "L1: Bridge Ambush", desc: "Learn boost gates, weapon crates & face the Dreadnought!" },
    { id: "level-2", icon: "📦", label: "L2: Crate Gauntlet", desc: "Heavy shoot-through crates guarding Gatling & Tesla firepower!" },
    { id: "level-3", icon: "🛸", label: "L3: Dreadnought Siege", desc: "Tough division traps & rising enemy HP checkpoints!" },
    { id: "builder", icon: "🛠️", label: "Level Builder", desc: "Design, save locally, playtest & export custom levels as compact text!" }
  ],
  create(ctx, api, extraOpts) {
    const LEVELS = window.GATE_BLITZ_LEVELS;
    const ENEMY_TYPES = LEVELS ? LEVELS.ENEMY_TYPES : {};
    const WEAPONS = {
      blaster: { id: "blaster", name: "Pulse Blaster", icon: "🔫", color: "#38bdf8", rate: 0.58, dmg: 5.0, speed: 520, kind: "single" },
      "twin-pulse": { id: "twin-pulse", name: "Twin Pulse", icon: "⚡", color: "#60a5fa", rate: 0.52, dmg: 4.2, speed: 540, kind: "twin" },
      "tri-laser": { id: "tri-laser", name: "Tri-Beam", icon: "🔦", color: "#fb7185", rate: 0.56, dmg: 4.8, speed: 580, kind: "tri", pierce: 1 },
      gatling: { id: "gatling", name: "Hyper Gatling", icon: "🔥", color: "#facc15", rate: 0.24, dmg: 3.4, speed: 600, kind: "rapid" },
      "plasma-cannon": { id: "plasma-cannon", name: "Plasma Cannon", icon: "🔮", color: "#c084fc", rate: 0.78, dmg: 14.0, speed: 430, kind: "plasma", aoe: 58 },
      "tesla-bolt": { id: "tesla-bolt", name: "Tesla Arc", icon: "🌩️", color: "#2dd4bf", rate: 0.62, dmg: 8.5, speed: 540, kind: "tesla", chains: 2 }
    };

    const BRIDGE_SCROLL_SPEED = 92;
    const GATE_SPEED = 90;
    const BOX_SPEED = 80;
    const keys = { left: false, right: false };

    let w = 380;
    let h = 540;
    let stars = api.createStars(65);
    let mode = "play"; // "play" | "builder"
    let activeLevel = null;
    let builderLevel = null;
    let cameFromBuilder = false;
    let rng = LEVELS ? LEVELS.createSeededRng(101) : Math.random;

    let player = null;
    let bullets = [];
    let enemies = [];
    let gates = [];
    let boxes = [];
    let drops = [];
    let particles = [];
    let debris = [];
    let shockwaves = [];
    let muzzleFlashes = [];
    let zaps = [];
    let floatTexts = [];
    let scrollY = 0;
    let elapsed = 0;
    let shakeTime = 0;
    let nextEventIdx = 0;
    let currentHpMult = 1;
    let fireCooldown = 0;
    let score = 0;
    let kills = 0;
    let cratesBroken = 0;
    let pointerActive = false;
    let targetX = null;
    let lastSoundAt = 0;
    let over = false;
    let builderOverlay = null;
    let wizardBackdrop = null;
    let builderScrollTime = 0;
    let builderDrag = null;
    let editBtnRect = null;
    let restartBtnRect = null;

    const BUILDER_PX_PER_SEC = 74;

    const toSvgStamp = (wPx, hPx, body) => {
      if (typeof Image === "undefined") return null;
      const img = new Image();
      img.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${wPx}" height="${hPx}" viewBox="0 0 ${wPx} ${hPx}">${body}</svg>`
        );
      return img;
    };

    const ALIEN_STAMPS = (function buildGateAlienStamps() {
      if (typeof Image === "undefined") return null;
      const mkPair = (fn) => [toSvgStamp(96, 96, fn(0)), toSvgStamp(96, 96, fn(1))];
      return {
        grunt: mkPair((f) => {
          const s = f === 0 ? -4 : 4;
          return `
            <defs><radialGradient id="ag" cx="40%" cy="30%" r="68%"><stop offset="0%" stop-color="#bbf7d0"/><stop offset="58%" stop-color="#22c55e"/><stop offset="100%" stop-color="#14532d"/></radialGradient></defs>
            <path d="M32 66 Q24 82 ${20 + s} 87 M64 66 Q72 82 ${76 - s} 87" stroke="#15803d" stroke-width="7" stroke-linecap="round" fill="none"/>
            <path d="M34 26 Q24 10 ${20 - s} 8 M62 26 Q72 10 ${76 + s} 8" stroke="#86efac" stroke-width="4" stroke-linecap="round" fill="none"/>
            <circle cx="${20 - s}" cy="8" r="4.5" fill="#fde047"/><circle cx="${76 + s}" cy="8" r="4.5" fill="#fde047"/>
            <ellipse cx="48" cy="49" rx="28" ry="26" fill="url(#ag)" stroke="#dcfce7" stroke-width="2.5"/>
            <ellipse cx="38" cy="36" rx="10" ry="5" fill="#ffffff" opacity="0.28" transform="rotate(-16 38 36)"/>
            <ellipse cx="37" cy="45" rx="7" ry="8" fill="#020617" stroke="#fef08a" stroke-width="1.5"/>
            <ellipse cx="59" cy="45" rx="7" ry="8" fill="#020617" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="39" cy="44" r="2.6" fill="#fef08a"/><circle cx="61" cy="44" r="2.6" fill="#fef08a"/>
            <path d="M34 60 Q48 67 62 60" stroke="#052e16" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            <polygon points="39,61 43,67 46,62" fill="#ffffff"/><polygon points="50,62 53,67 57,61" fill="#ffffff"/>
          `;
        }),
        sprinter: mkPair((f) => {
          const rot = f === 0 ? 15 : -10;
          return `
            <defs><linearGradient id="as" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient></defs>
            <ellipse cx="21" cy="44" rx="18" ry="8" fill="#fef9c3" opacity="0.6" transform="rotate(${-22 + rot} 21 44)"/>
            <ellipse cx="75" cy="44" rx="18" ry="8" fill="#fef9c3" opacity="0.6" transform="rotate(${22 - rot} 75 44)"/>
            <ellipse cx="48" cy="48" rx="18" ry="28" fill="url(#as)" stroke="#fef9c3" stroke-width="2.5"/>
            <path d="M34 40 L62 40 M35 55 L61 55" stroke="#78350f" stroke-width="2.5"/>
            <path d="M38 72 L30 88 M58 72 L66 88" stroke="#fde047" stroke-width="4.5" stroke-linecap="round"/>
            <circle cx="40" cy="54" r="5" fill="#dc2626" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="56" cy="54" r="5" fill="#dc2626" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="41" cy="53" r="1.8" fill="#ffffff"/><circle cx="57" cy="53" r="1.8" fill="#ffffff"/>
          `;
        }),
        zigzag: mkPair((f) => {
          const sway = f === 0 ? -5 : 5;
          return `
            <defs><radialGradient id="az" cx="45%" cy="30%" r="65%"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#0c4a6e"/></radialGradient></defs>
            <path d="M32 56 Q${24 + sway} 75 28 88 M48 58 Q${48 - sway} 78 48 90 M64 56 Q${72 + sway} 75 68 88" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round" fill="none"/>
            <path d="M22 54 C22 18 74 18 74 54 L66 62 L30 62 Z" fill="url(#az)" stroke="#bae6fd" stroke-width="2.4"/>
            <circle cx="48" cy="40" r="11" fill="#0f172a" stroke="#7dd3fc" stroke-width="2"/>
            <circle cx="48" cy="40" r="5" fill="#f43f5e"/><circle cx="46" cy="38" r="2" fill="#ffffff"/>
          `;
        }),
        shield: mkPair((f) => {
          const st = f === 0 ? 3 : -3;
          return `
            <defs><linearGradient id="ash" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#d8b4fe"/><stop offset="55%" stop-color="#7e22ce"/><stop offset="100%" stop-color="#3b0764"/></linearGradient></defs>
            <rect x="24" y="${66 + st}" width="16" height="16" rx="5" fill="#581c87" stroke="#d8b4fe" stroke-width="2"/>
            <rect x="56" y="${66 - st}" width="16" height="16" rx="5" fill="#581c87" stroke="#d8b4fe" stroke-width="2"/>
            <polygon points="28,32 10,12 34,22" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
            <polygon points="68,32 86,12 62,22" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
            <rect x="16" y="24" width="64" height="50" rx="15" fill="url(#ash)" stroke="#e9d5ff" stroke-width="2.8"/>
            <path d="M26 36 L70 36 L64 49 L32 49 Z" fill="#1e1b4b" stroke="#f0abfc" stroke-width="1.5"/>
            <ellipse cx="38" cy="42" rx="5" ry="3" fill="#f43f5e"/><ellipse cx="58" cy="42" rx="5" ry="3" fill="#f43f5e"/>
            <circle cx="48" cy="60" r="6" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>
          `;
        }),
        boss: mkPair((f) => {
          const glow = f === 0 ? "#ef4444" : "#f97316";
          return `
            <defs><radialGradient id="ab" cx="45%" cy="32%" r="65%"><stop offset="0%" stop-color="#fca5a5"/><stop offset="50%" stop-color="#dc2626"/><stop offset="100%" stop-color="#450a0a"/></radialGradient></defs>
            <polygon points="26,28 6,6 38,18" fill="#fef2f2" stroke="#fca5a5" stroke-width="2"/>
            <polygon points="70,28 90,6 58,18" fill="#fef2f2" stroke="#fca5a5" stroke-width="2"/>
            <circle cx="48" cy="50" r="35" fill="url(#ab)" stroke="#fecaca" stroke-width="3"/>
            <path d="M24 38 Q48 26 72 38" stroke="#7f1d1d" stroke-width="4" fill="none"/>
            <circle cx="34" cy="45" r="5.5" fill="#fef08a" stroke="#450a0a" stroke-width="1.5"/>
            <circle cx="62" cy="45" r="5.5" fill="#fef08a" stroke="#450a0a" stroke-width="1.5"/>
            <circle cx="48" cy="34" r="4.5" fill="${glow}" stroke="#fef08a" stroke-width="1.5"/>
            <path d="M30 62 Q48 74 66 62 Z" fill="#1e1b4b"/>
            <polygon points="34,63 39,71 43,63" fill="#ffffff"/><polygon points="45,64 48,72 51,64" fill="#ffffff"/><polygon points="53,63 57,71 62,63" fill="#ffffff"/>
          `;
        })
      };
    })();

    // Pre-baked 2.5D extruded roadblock scenery props (drop shadow + front thickness + metallic/glass sheen)
    const PROP_STAMPS = (function buildPropStamps() {
      if (typeof Image === "undefined") return null;
      return {
        barrel: toSvgStamp(128, 80, `
          <defs><linearGradient id="pb" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#991b1b"/><stop offset="40%" stop-color="#ef4444"/><stop offset="100%" stop-color="#7f1d1d"/></linearGradient></defs>
          <ellipse cx="42" cy="52" rx="22" ry="18" fill="#020617" opacity="0.55"/>
          <ellipse cx="86" cy="52" rx="22" ry="18" fill="#020617" opacity="0.55"/>
          <rect x="22" y="24" width="40" height="36" rx="10" fill="url(#pb)" stroke="#fca5a5" stroke-width="2.5"/>
          <rect x="66" y="24" width="40" height="36" rx="10" fill="url(#pb)" stroke="#fca5a5" stroke-width="2.5"/>
          <ellipse cx="42" cy="24" rx="20" ry="8" fill="#f87171" stroke="#fecaca" stroke-width="2"/>
          <ellipse cx="86" cy="24" rx="20" ry="8" fill="#f87171" stroke="#fecaca" stroke-width="2"/>
          <rect x="23" y="38" width="38" height="7" fill="#facc15"/><rect x="67" y="38" width="38" height="7" fill="#facc15"/>
          <circle cx="48" cy="24" r="3" fill="#334155"/><circle cx="92" cy="24" r="3" fill="#334155"/>
        `),
        fence: toSvgStamp(128, 72, `
          <rect x="10" y="42" width="108" height="18" rx="4" fill="#020617" opacity="0.45"/>
          <rect x="10" y="20" width="108" height="28" rx="4" fill="#78350f" stroke="#451a03" stroke-width="2"/>
          <polygon points="16,20 34,20 26,48 8,48" fill="#facc15"/><polygon points="48,20 66,20 58,48 40,48" fill="#facc15"/>
          <polygon points="80,20 98,20 90,48 72,48" fill="#facc15"/><polygon points="108,20 118,20 114,48 100,48" fill="#facc15"/>
          <rect x="10" y="14" width="14" height="44" rx="3" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
          <rect x="104" y="14" width="14" height="44" rx="3" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
          <circle cx="17" cy="18" r="4" fill="#f97316"/><circle cx="111" cy="18" r="4" fill="#f97316"/>
        `),
        wall: toSvgStamp(128, 76, `
          <defs><linearGradient id="pw" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#94a3b8"/><stop offset="60%" stop-color="#64748b"/><stop offset="100%" stop-color="#334155"/></linearGradient></defs>
          <rect x="8" y="42" width="112" height="24" rx="4" fill="#1e293b" stroke="#475569" stroke-width="2"/>
          <rect x="8" y="16" width="112" height="32" rx="4" fill="url(#pw)" stroke="#cbd5e1" stroke-width="2.2"/>
          <path d="M8 32 H120 M42 16 V32 M84 16 V32 M26 32 V48 M64 32 V48 M102 32 V48" stroke="#334155" stroke-width="2.5"/>
          <path d="M54 20 L62 29 L58 40" stroke="#0f172a" stroke-width="2" fill="none"/>
        `),
        car: toSvgStamp(136, 84, `
          <defs><linearGradient id="pc" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fb923c"/><stop offset="65%" stop-color="#c2410c"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient></defs>
          <rect x="14" y="46" width="108" height="26" rx="8" fill="#020617" opacity="0.55"/>
          <rect x="20" y="10" width="18" height="10" rx="3" fill="#0f172a"/><rect x="98" y="10" width="18" height="10" rx="3" fill="#0f172a"/>
          <rect x="20" y="54" width="18" height="10" rx="3" fill="#0f172a"/><rect x="98" y="54" width="18" height="10" rx="3" fill="#0f172a"/>
          <rect x="14" y="16" width="108" height="44" rx="10" fill="url(#pc)" stroke="#fed7aa" stroke-width="2.4"/>
          <rect x="34" y="21" width="52" height="32" rx="6" fill="#9a3412" stroke="#fdba74" stroke-width="1.5"/>
          <polygon points="82,23 98,25 98,51 82,53" fill="#38bdf8" stroke="#0f172a" stroke-width="1.5"/>
          <path d="M84 27 L94 38 L88 47" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.8"/>
          <rect x="115" y="20" width="7" height="10" rx="2" fill="#fef08a"/><rect x="115" y="46" width="7" height="10" rx="2" fill="#fef08a"/>
        `),
        bus: toSvgStamp(144, 88, `
          <defs><linearGradient id="pbu" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fde047"/><stop offset="65%" stop-color="#ca8a04"/><stop offset="100%" stop-color="#713f12"/></linearGradient></defs>
          <rect x="10" y="48" width="124" height="28" rx="8" fill="#020617" opacity="0.58"/>
          <rect x="20" y="10" width="20" height="10" rx="3" fill="#0f172a"/><rect x="102" y="10" width="20" height="10" rx="3" fill="#0f172a"/>
          <rect x="20" y="58" width="20" height="10" rx="3" fill="#0f172a"/><rect x="102" y="58" width="20" height="10" rx="3" fill="#0f172a"/>
          <rect x="10" y="15" width="124" height="49" rx="9" fill="url(#pbu)" stroke="#fef9c3" stroke-width="2.5"/>
          <rect x="22" y="20" width="18" height="10" rx="2" fill="#1e293b"/><rect x="46" y="20" width="18" height="10" rx="2" fill="#1e293b"/><rect x="70" y="20" width="18" height="10" rx="2" fill="#1e293b"/>
          <rect x="98" y="21" width="22" height="36" rx="4" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/>
          <rect x="34" y="34" width="16" height="16" rx="3" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
          <rect x="62" y="34" width="16" height="16" rx="3" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
        `),
        gate: toSvgStamp(128, 76, `
          <rect x="10" y="18" width="108" height="40" rx="6" fill="#1e293b" stroke="#94a3b8" stroke-width="2.6"/>
          <path d="M26 18 V58 M42 18 V58 M58 18 V58 M74 18 V58 M90 18 V58 M106 18 V58" stroke="#64748b" stroke-width="3"/>
          <rect x="44" y="26" width="40" height="24" rx="5" fill="#334155" stroke="#38bdf8" stroke-width="2"/>
          <circle cx="20" cy="24" r="4" fill="#ef4444"/><circle cx="108" cy="24" r="4" fill="#ef4444"/>
        `),
        "weapon-crate": toSvgStamp(120, 80, `
          <defs><linearGradient id="pwc" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#6d28d9"/><stop offset="65%" stop-color="#312e81"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient></defs>
          <rect x="16" y="44" width="88" height="24" rx="8" fill="#020617" opacity="0.55"/>
          <rect x="14" y="14" width="92" height="48" rx="10" fill="url(#pwc)" stroke="#c084fc" stroke-width="2.8"/>
          <rect x="24" y="22" width="72" height="32" rx="6" fill="#1e1b4b" stroke="#a855f7" stroke-width="1.5"/>
          <rect x="20" y="34" width="12" height="8" rx="2" fill="#38bdf8"/><rect x="88" y="34" width="12" height="8" rx="2" fill="#38bdf8"/>
        `)
      };
    })();

    function cloneLevel(lv) {
      return LEVELS.parseLevelText(LEVELS.serializeLevelText(lv));
    }

    function createBlankCustomLevel() {
      return {
        id: "custom-level-1",
        title: "My Custom Level",
        icon: "🛠️",
        seed: 101,
        desc: "Custom level built on the Gate Blitz bridge.",
        events: []
      };
    }

    function resolveInitialLevel() {
      const opts = (api.getLaunchOpts && api.getLaunchOpts()) || extraOpts || {};
      const builtins = LEVELS.getBuiltinLevels();
      const custom = LEVELS.loadCustomLevels();
      if (opts.customLevel) {
        return { level: cloneLevel(opts.customLevel), isBuilder: false };
      }
      if (opts.scenarioId === "builder") {
        const draft = LEVELS.loadBuilderDraft ? LEVELS.loadBuilderDraft() : null;
        return { level: draft || createBlankCustomLevel(), isBuilder: true };
      }
      const all = [...builtins, ...custom];
      const matched = opts.scenarioId ? all.find((l) => l.id === opts.scenarioId) : null;
      return { level: cloneLevel(matched || builtins[0]), isBuilder: false };
    }

    function getBridgeGeom() {
      const margin = Math.max(16, Math.round(w * 0.055));
      const bridgeW = w - margin * 2;
      const laneW = bridgeW / 3;
      return { margin, bridgeW, laneW, leftX: margin, rightX: w - margin };
    }

    function laneToX(lane) {
      const g = getBridgeGeom();
      if (lane === "L") return g.leftX + g.laneW * 0.5;
      if (lane === "R") return g.leftX + g.laneW * 2.5;
      return g.leftX + g.laneW * 1.5;
    }

    function xToLane(px) {
      const g = getBridgeGeom();
      if (px < g.leftX + g.laneW) return "L";
      if (px > g.leftX + g.laneW * 2) return "R";
      return "C";
    }

    function getHorizonY() {
      return 54;
    }

    function getDepthScale(screenY) {
      const hy = getHorizonY();
      const baseY = mode === "builder" ? getBuilderBaselineY() : (player ? player.y : Math.max(200, h - 78));
      const tY = Math.max(0, Math.min(1.12, (screenY - hy) / Math.max(120, baseY - hy)));
      return 0.54 + 0.46 * tY;
    }

    function projectX(worldX, screenY) {
      return w * 0.5 + (worldX - w * 0.5) * getDepthScale(screenY);
    }

    function unprojectX(screenX, screenY) {
      return w * 0.5 + (screenX - w * 0.5) / Math.max(0.35, getDepthScale(screenY));
    }

    function getBuilderBaselineY() {
      return Math.max(210, h - 102);
    }

    function builderTimeToY(t) {
      return getBuilderBaselineY() - (t - builderScrollTime) * BUILDER_PX_PER_SEC;
    }

    function builderYToTime(y) {
      const raw = builderScrollTime + (getBuilderBaselineY() - y) / BUILDER_PX_PER_SEC;
      return Math.max(0, Math.min(60, Math.round(raw * 2) / 2));
    }

    function startLevel(lvObj, fromBuilder) {
      activeLevel = cloneLevel(lvObj);
      cameFromBuilder = Boolean(fromBuilder);
      mode = "play";
      hideBuilderDom();

      rng = LEVELS.createSeededRng(activeLevel.seed || 101);
      player = {
        x: w * 0.5,
        y: Math.max(200, h - 78),
        r: 18,
        squad: 1,
        weaponId: "blaster",
        invuln: 0,
        bob: 0
      };
      bullets = [];
      enemies = [];
      gates = [];
      boxes = [];
      drops = [];
      particles = [];
      debris = [];
      shockwaves = [];
      muzzleFlashes = [];
      zaps = [];
      floatTexts = [];
      scrollY = 0;
      elapsed = 0;
      shakeTime = 0;
      nextEventIdx = 0;
      currentHpMult = 1;
      fireCooldown = 0.08;
      score = 0;
      kills = 0;
      cratesBroken = 0;
      pointerActive = false;
      targetX = null;
      lastSoundAt = 0;
      over = false;
      if (cameFromBuilder) {
        editBtnRect = { x: w - 76, y: 58, w: 64, h: 24 };
        restartBtnRect = { x: w - 154, y: 58, w: 72, h: 24 };
      } else {
        editBtnRect = null;
        restartBtnRect = null;
      }

      api.setScore(0);
    }

    function closeWizardModal() {
      if (wizardBackdrop && wizardBackdrop.parentNode) {
        wizardBackdrop.parentNode.removeChild(wizardBackdrop);
      }
      wizardBackdrop = null;
    }

    function hideBuilderDom() {
      closeWizardModal();
      if (builderOverlay && builderOverlay.parentNode) {
        builderOverlay.parentNode.removeChild(builderOverlay);
      }
      builderOverlay = null;
    }

    function openBuilderMode() {
      mode = "builder";
      over = false;
      editBtnRect = null;
      restartBtnRect = null;
      const container = api.getContainer ? api.getContainer() : null;
      if (!container) return;
      renderBuilderDom(container);
    }

    function refreshBuilderHudSummary() {
      if (!builderOverlay || !builderLevel) return;
      const titleBadge = builderOverlay.querySelector("#gb-builder-title-badge");
      if (titleBadge) {
        titleBadge.textContent = `🛠️ ${builderLevel.title} (${builderLevel.events.length})`;
      }
      const scrubber = builderOverlay.querySelector("#gb-time-scrubber");
      if (scrubber) scrubber.value = String(builderScrollTime);
      const timeLabel = builderOverlay.querySelector("#gb-time-readout");
      if (timeLabel) timeLabel.textContent = `@${builderScrollTime.toFixed(1)}s`;
    }

    function openPlaceWizard(initLane, initTime) {
      const container = api.getContainer ? api.getContainer() : null;
      if (!container || !builderLevel) return;
      closeWizardModal();

      let lane = initLane || "C";
      let evTime = Math.max(0, Number(initTime) || 0);
      let step = "category"; // "category" | "math-op" | "math-val" | "scenery" | "bonus" | "enemy" | "hp"
      let chosenMathOp = "*";
      let chosenProp = "barrel";
      let chosenDrop = "none";
      let chosenBonus = "weapon:twin-pulse";
      let chosenEnemy = "grunt";

      const backdrop = document.createElement("div");
      backdrop.className = "gb-wizard-backdrop";
      container.appendChild(backdrop);
      wizardBackdrop = backdrop;

      const laneName = () => (lane === "L" ? "Left Lane" : lane === "R" ? "Right Lane" : "Center Lane");

      const finishPlace = (evObj) => {
        builderLevel.events.push(evObj);
        builderLevel.events.sort((a, b) => a.t - b.t);
        if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
        closeWizardModal();
        refreshBuilderHudSummary();
      };

      const renderStep = () => {
        const headHtml = `
          <div class="gb-wizard-head">
            <div>
              <h4>📍 ${laneName()} • @${evTime.toFixed(1)}s</h4>
              <div class="gb-wiz-chips" style="margin-top:4px;">
                <button type="button" class="gb-wiz-chip" data-tadj="-0.5">-0.5s</button>
                <button type="button" class="gb-wiz-chip" data-tadj="0.5">+0.5s</button>
                <button type="button" class="gb-wiz-chip ${lane === "L" ? "active" : ""}" data-lane="L">L</button>
                <button type="button" class="gb-wiz-chip ${lane === "C" ? "active" : ""}" data-lane="C">C</button>
                <button type="button" class="gb-wiz-chip ${lane === "R" ? "active" : ""}" data-lane="R">R</button>
              </div>
            </div>
            <button type="button" class="ghost-btn" id="gb-wiz-close">✕</button>
          </div>
        `;

        let bodyHtml = "";
        if (step === "category") {
          bodyHtml = `
            <div><strong>What do you want to place here?</strong></div>
            <div class="gb-wizard-grid">
              <button type="button" class="gb-wiz-tile" id="gb-pick-math">🟢🔴 Math Barrier<small>Multiply, Divide, Add, Subtract</small></button>
              <button type="button" class="gb-wiz-tile" id="gb-pick-scenery">🚧 Shoot Barrier<small>Barrels, Fence, Wall, Car, Bus</small></button>
              <button type="button" class="gb-wiz-tile" id="gb-pick-bonus">🔫 Gun / Army Bonus<small>New Weapons or +Army Pods</small></button>
              <button type="button" class="gb-wiz-tile" id="gb-pick-enemy">👾 Enemy Aliens<small>5 Alien Types, Qty &amp; Health</small></button>
            </div>
            <button type="button" class="gb-wiz-chip" id="gb-pick-hp">📈 Add Enemy HP Checkpoint (Scale Future Waves)</button>
          `;
        } else if (step === "math-op") {
          bodyHtml = `
            <div><strong>Pick Math Barrier Type:</strong></div>
            <div class="gb-wizard-grid">
              <button type="button" class="gb-wiz-tile" data-mop="*">✖️ Multiply (×)<small>Grow army fast</small></button>
              <button type="button" class="gb-wiz-tile" data-mop="+">➕ Add (+)<small>Add army units</small></button>
              <button type="button" class="gb-wiz-tile" data-mop="-">➖ Subtract (−)<small>Hazard: lose units</small></button>
              <button type="button" class="gb-wiz-tile" data-mop="/">➗ Divide (÷)<small>Hazard: split army</small></button>
            </div>
            <div><button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button></div>
          `;
        } else if (step === "math-val") {
          const sym = chosenMathOp === "*" ? "×" : chosenMathOp === "/" ? "÷" : chosenMathOp === "-" ? "−" : "+";
          const presets = chosenMathOp === "*" || chosenMathOp === "/" ? [2, 3, 4, 5] : [2, 3, 4, 6, 8, 10];
          bodyHtml = `
            <div><strong>Choose ${sym} Value:</strong></div>
            <div class="gb-wiz-chips">
              ${presets.map((v) => `<button type="button" class="gb-wiz-chip" data-mval="${v}">${sym}${v}</button>`).join("")}
            </div>
            <div class="gb-builder-top-actions">
              <label>Custom: <input id="gb-wiz-mcustom" type="number" min="1" max="50" value="${presets[0]}" style="width:66px;" /></label>
              <button type="button" class="primary-btn" id="gb-wiz-place-math">✅ Place ${sym} Barrier</button>
              <button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button>
            </div>
          `;
        } else if (step === "scenery") {
          bodyHtml = `
            <div><strong>1. Pick Scenery Obstacle:</strong></div>
            <div class="gb-wiz-chips">
              ${(LEVELS.PROP_CATALOG || []).map((p) => `<button type="button" class="gb-wiz-chip ${chosenProp === p.id ? "active" : ""}" data-sprop="${p.id}">${p.icon} ${p.label}</button>`).join("")}
            </div>
            <div><strong>2. Barrier Health (HP):</strong></div>
            <div class="gb-wiz-chips">
              ${[15, 30, 50, 80, 120].map((v) => `<button type="button" class="gb-wiz-chip" data-shp="${v}">${v} HP</button>`).join("")}
              <input id="gb-wiz-scenery-hp" type="number" min="5" max="1000" value="35" style="width:68px;" />
            </div>
            <div><strong>3. Hidden Reward Inside (Optional):</strong></div>
            <select id="gb-wiz-scenery-drop">
              <option value="none" ${chosenDrop === "none" ? "selected" : ""}>No Drop</option>
              <option value="squad:+2" ${chosenDrop === "squad:+2" ? "selected" : ""}>👥 +2 Army</option>
              <option value="squad:+4" ${chosenDrop === "squad:+4" ? "selected" : ""}>👥 +4 Army</option>
              ${LEVELS.WEAPON_CATALOG.filter((wp) => wp.id !== "blaster").map((wp) => `<option value="weapon:${wp.id}" ${chosenDrop === `weapon:${wp.id}` ? "selected" : ""}>${wp.icon} ${wp.label}</option>`).join("")}
            </select>
            <div class="gb-builder-top-actions">
              <button type="button" class="primary-btn" id="gb-wiz-place-scenery">✅ Place Barrier</button>
              <button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button>
            </div>
          `;
        } else if (step === "bonus") {
          const bonusOpts = [
            ...LEVELS.WEAPON_CATALOG.filter((wp) => wp.id !== "blaster").map((wp) => ({ val: `weapon:${wp.id}`, label: `${wp.icon} ${wp.label}` })),
            { val: "squad:+2", label: "👥 +2 Army" },
            { val: "squad:+4", label: "👥 +4 Army" }
          ];
          bodyHtml = `
            <div><strong>1. Pick Weapon / Bonus Reward:</strong></div>
            <div class="gb-wiz-chips">
              ${bonusOpts.map((b) => `<button type="button" class="gb-wiz-chip ${chosenBonus === b.val ? "active" : ""}" data-bopt="${b.val}">${b.label}</button>`).join("")}
            </div>
            <div><strong>2. Crate HP to Break Open:</strong> <input id="gb-wiz-bonus-hp" type="number" min="5" max="500" value="25" style="width:68px;" /></div>
            <div class="gb-builder-top-actions">
              <button type="button" class="primary-btn" id="gb-wiz-place-bonus">✅ Place Bonus</button>
              <button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button>
            </div>
          `;
        } else if (step === "enemy") {
          bodyHtml = `
            <div><strong>1. Pick Enemy Alien (5 Types):</strong></div>
            <div class="gb-wiz-chips">
              ${Object.values(ENEMY_TYPES).map((e) => `<button type="button" class="gb-wiz-chip ${chosenEnemy === e.id ? "active" : ""}" data-etype="${e.id}">${e.icon} ${e.label}</button>`).join("")}
            </div>
            <div class="gb-builder-top-actions">
              <label>How Many: <input id="gb-wiz-eqty" type="number" min="1" max="15" value="${chosenEnemy === "boss" ? 1 : 4}" style="width:56px;" /></label>
              <label>Each HP: <input id="gb-wiz-ehp" type="number" min="4" max="2000" value="${chosenEnemy === "boss" ? 200 : chosenEnemy === "shield" ? 55 : 15}" style="width:68px;" /></label>
            </div>
            <div class="gb-builder-top-actions">
              <button type="button" class="primary-btn" id="gb-wiz-place-enemy">✅ Place Enemies</button>
              <button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button>
            </div>
          `;
        } else if (step === "hp") {
          bodyHtml = `
            <div><strong>Scale Enemy HP from @${evTime.toFixed(1)}s onward:</strong></div>
            <div class="gb-wiz-chips">
              ${[1.4, 1.8, 2.2, 3.0].map((m) => `<button type="button" class="gb-wiz-chip" data-hpm="${m}">×${m.toFixed(1)} HP</button>`).join("")}
            </div>
            <div class="gb-builder-top-actions">
              <label>Custom: <input id="gb-wiz-hpval" type="number" step="0.1" min="1" max="15" value="1.6" style="width:66px;" /></label>
              <button type="button" class="primary-btn" id="gb-wiz-place-hp">✅ Place HP Scale</button>
              <button type="button" class="ghost-btn" id="gb-wiz-back">← Back</button>
            </div>
          `;
        }

        backdrop.innerHTML = `<div class="gb-wizard-card">${headHtml}${bodyHtml}</div>`;

        const q = (sel) => backdrop.querySelector(sel);
        const qa = (sel) => backdrop.querySelectorAll(sel);
        const closeBtn = q("#gb-wiz-close");
        if (closeBtn) closeBtn.addEventListener("click", closeWizardModal);

        qa("[data-tadj]").forEach((btn) => {
          btn.addEventListener("click", () => {
            evTime = Math.max(0, Number((evTime + Number(btn.getAttribute("data-tadj"))).toFixed(1)));
            renderStep();
          });
        });
        qa("[data-lane]").forEach((btn) => {
          btn.addEventListener("click", () => {
            lane = btn.getAttribute("data-lane") || "C";
            renderStep();
          });
        });

        const backBtn = q("#gb-wiz-back");
        if (backBtn) {
          backBtn.addEventListener("click", () => {
            step = step === "math-val" ? "math-op" : "category";
            renderStep();
          });
        }

        const pickMath = q("#gb-pick-math");
        if (pickMath) pickMath.addEventListener("click", () => { step = "math-op"; renderStep(); });
        const pickScenery = q("#gb-pick-scenery");
        if (pickScenery) pickScenery.addEventListener("click", () => { step = "scenery"; renderStep(); });
        const pickBonus = q("#gb-pick-bonus");
        if (pickBonus) pickBonus.addEventListener("click", () => { step = "bonus"; renderStep(); });
        const pickEnemy = q("#gb-pick-enemy");
        if (pickEnemy) pickEnemy.addEventListener("click", () => { step = "enemy"; renderStep(); });
        const pickHp = q("#gb-pick-hp");
        if (pickHp) pickHp.addEventListener("click", () => { step = "hp"; renderStep(); });

        qa("[data-mop]").forEach((btn) => {
          btn.addEventListener("click", () => {
            chosenMathOp = btn.getAttribute("data-mop") || "*";
            step = "math-val";
            renderStep();
          });
        });
        qa("[data-mval]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const val = Math.max(1, Number(btn.getAttribute("data-mval")) || 2);
            const isSub = chosenMathOp === "-" || chosenMathOp === "/";
            finishPlace({ t: evTime, kind: isSub ? "sub" : "gate", lane, op: chosenMathOp, val });
          });
        });
        const placeMathBtn = q("#gb-wiz-place-math");
        if (placeMathBtn) {
          placeMathBtn.addEventListener("click", () => {
            const val = Math.max(1, Number(q("#gb-wiz-mcustom") && q("#gb-wiz-mcustom").value) || 2);
            const isSub = chosenMathOp === "-" || chosenMathOp === "/";
            finishPlace({ t: evTime, kind: isSub ? "sub" : "gate", lane, op: chosenMathOp, val });
          });
        }

        qa("[data-sprop]").forEach((btn) => {
          btn.addEventListener("click", () => {
            chosenProp = btn.getAttribute("data-sprop") || "barrel";
            renderStep();
          });
        });
        qa("[data-shp]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const inp = q("#gb-wiz-scenery-hp");
            if (inp) inp.value = btn.getAttribute("data-shp") || "35";
          });
        });
        const dropSel = q("#gb-wiz-scenery-drop");
        if (dropSel) dropSel.addEventListener("change", () => { chosenDrop = dropSel.value; });
        const placeSceneryBtn = q("#gb-wiz-place-scenery");
        if (placeSceneryBtn) {
          placeSceneryBtn.addEventListener("click", () => {
            const hp = Math.max(5, Number(q("#gb-wiz-scenery-hp") && q("#gb-wiz-scenery-hp").value) || 30);
            const drop = (q("#gb-wiz-scenery-drop") && q("#gb-wiz-scenery-drop").value) || "none";
            finishPlace({ t: evTime, kind: "box", lane, hp, prop: chosenProp, drop });
          });
        }

        qa("[data-bopt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            chosenBonus = btn.getAttribute("data-bopt") || "weapon:twin-pulse";
            renderStep();
          });
        });
        const placeBonusBtn = q("#gb-wiz-place-bonus");
        if (placeBonusBtn) {
          placeBonusBtn.addEventListener("click", () => {
            const hp = Math.max(5, Number(q("#gb-wiz-bonus-hp") && q("#gb-wiz-bonus-hp").value) || 25);
            if (chosenBonus.startsWith("weapon:")) {
              finishPlace({ t: evTime, kind: "weapon", lane, weaponId: chosenBonus.slice(7), hp });
            } else {
              finishPlace({ t: evTime, kind: "box", lane, hp, prop: "barrel", drop: chosenBonus });
            }
          });
        }

        qa("[data-etype]").forEach((btn) => {
          btn.addEventListener("click", () => {
            chosenEnemy = btn.getAttribute("data-etype") || "grunt";
            renderStep();
          });
        });
        const placeEnemyBtn = q("#gb-wiz-place-enemy");
        if (placeEnemyBtn) {
          placeEnemyBtn.addEventListener("click", () => {
            const count = Math.max(1, Math.min(15, Number(q("#gb-wiz-eqty") && q("#gb-wiz-eqty").value) || 4));
            const hp = Math.max(4, Number(q("#gb-wiz-ehp") && q("#gb-wiz-ehp").value) || 15);
            finishPlace({ t: evTime, kind: "wave", enemyType: chosenEnemy, lane, count, hp });
          });
        }

        qa("[data-hpm]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const mult = Math.max(0.5, Number(btn.getAttribute("data-hpm")) || 1.5);
            finishPlace({ t: evTime, kind: "hp", mult });
          });
        });
        const placeHpBtn = q("#gb-wiz-place-hp");
        if (placeHpBtn) {
          placeHpBtn.addEventListener("click", () => {
            const mult = Math.max(0.5, Number(q("#gb-wiz-hpval") && q("#gb-wiz-hpval").value) || 1.5);
            finishPlace({ t: evTime, kind: "hp", mult });
          });
        }
      };

      renderStep();
    }

    function openInspectModal(evIdx) {
      const container = api.getContainer ? api.getContainer() : null;
      if (!container || !builderLevel || !builderLevel.events[evIdx]) return;
      closeWizardModal();
      const ev = builderLevel.events[evIdx];

      const backdrop = document.createElement("div");
      backdrop.className = "gb-wizard-backdrop";
      container.appendChild(backdrop);
      wizardBackdrop = backdrop;

      const describeEv = () => {
        if (ev.kind === "gate" || ev.kind === "sub") {
          const sym = ev.op === "*" ? "×" : ev.op === "/" ? "÷" : ev.op === "-" ? "−" : "+";
          return `${ev.kind === "gate" ? "🟢" : "🔴"} Math Barrier (${sym}${ev.val})`;
        }
        if (ev.kind === "box") return `🚧 ${ev.prop || "barrel"} (${ev.hp} HP • ${ev.drop})`;
        if (ev.kind === "weapon") return `🔫 Weapon Crate (${ev.weaponId} • ${ev.hp} HP)`;
        if (ev.kind === "wave") {
          const sp = ENEMY_TYPES[ev.enemyType] || ENEMY_TYPES.grunt;
          return `${sp.icon} ${sp.label} ×${ev.count} (${ev.hp} HP)`;
        }
        return `📈 HP Scale ×${Number(ev.mult).toFixed(1)}`;
      };

      const renderInspect = () => {
        backdrop.innerHTML = `
          <div class="gb-wizard-card">
            <div class="gb-wizard-head">
              <h4>✏️ ${describeEv()}</h4>
              <button type="button" class="ghost-btn" id="gb-insp-close">✕</button>
            </div>
            <div>Time: <strong>@${Number(ev.t).toFixed(1)}s</strong> • Lane: <strong>${ev.lane || "ALL"}</strong></div>
            <div class="gb-wiz-chips">
              <button type="button" class="gb-wiz-chip" id="gb-insp-m">-0.5s</button>
              <button type="button" class="gb-wiz-chip" id="gb-insp-p">+0.5s</button>
              <button type="button" class="danger-ghost-btn" id="gb-insp-del">🗑️ Delete</button>
            </div>
          </div>
        `;
        const q = (sel) => backdrop.querySelector(sel);
        if (q("#gb-insp-close")) q("#gb-insp-close").addEventListener("click", closeWizardModal);
        if (q("#gb-insp-m")) {
          q("#gb-insp-m").addEventListener("click", () => {
            ev.t = Math.max(0, Number((ev.t - 0.5).toFixed(1)));
            builderLevel.events.sort((a, b) => a.t - b.t);
            if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
            renderInspect();
          });
        }
        if (q("#gb-insp-p")) {
          q("#gb-insp-p").addEventListener("click", () => {
            ev.t = Number((ev.t + 0.5).toFixed(1));
            builderLevel.events.sort((a, b) => a.t - b.t);
            if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
            renderInspect();
          });
        }
        if (q("#gb-insp-del")) {
          q("#gb-insp-del").addEventListener("click", () => {
            builderLevel.events.splice(evIdx, 1);
            if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
            closeWizardModal();
            refreshBuilderHudSummary();
          });
        }
      };

      renderInspect();
    }

    function openSaveIoModal() {
      const container = api.getContainer ? api.getContainer() : null;
      if (!container || !builderLevel) return;
      closeWizardModal();

      const builtins = LEVELS.getBuiltinLevels();
      const customList = LEVELS.loadCustomLevels();
      const allPresets = [
        { group: "Blank", lv: createBlankCustomLevel() },
        ...builtins.map((b) => ({ group: "Built-in", lv: b })),
        ...customList.map((c) => ({ group: "Saved", lv: c }))
      ];
      const st = LEVELS.estimateLevelStats(builderLevel);

      const backdrop = document.createElement("div");
      backdrop.className = "gb-wizard-backdrop";
      backdrop.innerHTML = `
        <div class="gb-wizard-card">
          <div class="gb-wizard-head">
            <h4>💾 Save, Load &amp; Export Level</h4>
            <button type="button" class="ghost-btn" id="gb-io-close">✕</button>
          </div>
          <div style="font-size:0.75rem;color:#93c5fd;">~${st.durationSec}s • Total HP: ${st.totalHp} • Enemies: ${st.enemyCount} • ${st.byteSize} B</div>
          <label>Name: <input id="gb-title-input" type="text" maxlength="40" value="${builderLevel.title.replace(/"/g, "&quot;")}" /></label>
          <label>Load Template / Saved:
            <select id="gb-preset-select">
              ${allPresets.map((p) => `<option value="${p.lv.id}" ${p.lv.id === builderLevel.id ? "selected" : ""}>[${p.group}] ${p.lv.icon || "🛠️"} ${p.lv.title}</option>`).join("")}
            </select>
          </label>
          <div class="gb-builder-top-actions">
            <button type="button" class="primary-btn" id="gb-save-btn">💾 Save Local</button>
            <button type="button" class="ghost-btn" id="gb-export-btn">📤 Copy Text</button>
            <button type="button" class="ghost-btn" id="gb-download-btn">⬇️ .txt</button>
            <button type="button" class="ghost-btn" id="gb-import-btn">📥 Load Text</button>
          </div>
          <span id="gb-builder-status" class="gb-status-msg"></span>
          <textarea id="gb-level-text" class="gb-level-textarea" rows="5" aria-label="Level text">${LEVELS.serializeLevelText(builderLevel)}</textarea>
        </div>
      `;
      container.appendChild(backdrop);
      wizardBackdrop = backdrop;

      const q = (sel) => backdrop.querySelector(sel);
      const setStatus = (msg) => {
        const s = q("#gb-builder-status");
        if (s) s.textContent = msg;
      };
      const syncMeta = () => {
        const t = q("#gb-title-input");
        if (t && t.value.trim()) builderLevel.title = t.value.trim();
        if (!builderLevel.id || LEVELS.getBuiltinLevels().some((b) => b.id === builderLevel.id)) {
          const slug = builderLevel.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom";
          builderLevel.id = `custom-${slug}-${(builderLevel.seed || 101) % 1000}`;
        }
      };

      if (q("#gb-io-close")) q("#gb-io-close").addEventListener("click", closeWizardModal);
      if (q("#gb-preset-select")) {
        q("#gb-preset-select").addEventListener("change", (e) => {
          const picked = e.target.value;
          const match = allPresets.find((p) => p.lv.id === picked);
          if (match) {
            builderLevel = cloneLevel(match.lv);
            builderScrollTime = 0;
            if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
            closeWizardModal();
            refreshBuilderHudSummary();
          }
        });
      }
      if (q("#gb-save-btn")) {
        q("#gb-save-btn").addEventListener("click", () => {
          syncMeta();
          LEVELS.saveCustomLevel(builderLevel);
          if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
          refreshBuilderHudSummary();
          const ta = q("#gb-level-text");
          if (ta) ta.value = LEVELS.serializeLevelText(builderLevel);
          setStatus("Saved locally on this browser!");
        });
      }
      if (q("#gb-export-btn")) {
        q("#gb-export-btn").addEventListener("click", () => {
          syncMeta();
          const txt = LEVELS.serializeLevelText(builderLevel);
          const ta = q("#gb-level-text");
          if (ta) ta.value = txt;
          if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(() => setStatus("Level text copied!"), () => setStatus("Copy text from box below."));
          } else {
            setStatus("Copy text from box below.");
          }
        });
      }
      if (q("#gb-download-btn")) {
        q("#gb-download-btn").addEventListener("click", () => {
          syncMeta();
          const txt = LEVELS.serializeLevelText(builderLevel);
          try {
            const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${builderLevel.id || "gate-blitz-level"}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            setStatus("Downloaded .txt!");
          } catch (_err) {
            setStatus("Copy text directly from box below.");
          }
        });
      }
      if (q("#gb-import-btn")) {
        q("#gb-import-btn").addEventListener("click", () => {
          const ta = q("#gb-level-text");
          if (!ta || !ta.value.trim()) {
            setStatus("Paste level text first.");
            return;
          }
          builderLevel = LEVELS.parseLevelText(ta.value);
          builderScrollTime = 0;
          if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
          closeWizardModal();
          refreshBuilderHudSummary();
        });
      }
    }

    function showPlaytestResult(won, statusMsg) {
      const container = api.getContainer ? api.getContainer() : null;
      if (!container) return false;
      closeWizardModal();

      const backdrop = document.createElement("div");
      backdrop.className = "gb-wizard-backdrop";
      backdrop.innerHTML = `
        <div class="gb-wizard-card">
          <div class="gb-wizard-head">
            <h4>${won ? "🎉 Playtest Cleared!" : "💥 Playtest Ended"}</h4>
            <button type="button" class="ghost-btn" id="gb-pt-edit-x" title="Back to Editor">✕</button>
          </div>
          <div style="font-size:0.86rem;color:#e2e8f0;">${statusMsg}</div>
          <div style="font-size:0.8rem;color:#93c5fd;">Score: ${Math.max(0, Math.floor(score))} • Time: ${elapsed.toFixed(1)}s</div>
          <div class="gb-builder-top-actions">
            <button type="button" class="primary-btn" id="gb-pt-again-btn">↻ Playtest Again</button>
            <button type="button" class="secondary-btn" id="gb-pt-editor-btn">🛠️ Back to Editor</button>
            <button type="button" class="ghost-btn" id="gb-pt-save-btn">💾 Save / Text</button>
          </div>
        </div>
      `;
      container.appendChild(backdrop);
      wizardBackdrop = backdrop;

      const q = (sel) => backdrop.querySelector(sel);
      if (q("#gb-pt-again-btn")) {
        q("#gb-pt-again-btn").addEventListener("click", () => {
          startLevel(builderLevel || activeLevel, true);
        });
      }
      if (q("#gb-pt-editor-btn")) {
        q("#gb-pt-editor-btn").addEventListener("click", openBuilderMode);
      }
      if (q("#gb-pt-edit-x")) {
        q("#gb-pt-edit-x").addEventListener("click", openBuilderMode);
      }
      if (q("#gb-pt-save-btn")) {
        q("#gb-pt-save-btn").addEventListener("click", () => {
          openBuilderMode();
          openSaveIoModal();
        });
      }
      return true;
    }

    function renderBuilderDom(container) {
      hideBuilderDom();
      const lv = builderLevel || createBlankCustomLevel();
      builderLevel = lv;

      const wrap = document.createElement("div");
      wrap.className = "gb-builder-hud";
      wrap.innerHTML = `
        <div class="gb-builder-top" id="gb-builder-bar">
          <strong id="gb-builder-title-badge">🛠️ ${lv.title} (${lv.events.length})</strong>
          <div class="gb-builder-top-actions">
            <button type="button" class="primary-btn" id="gb-playtest-btn">▶ Playtest</button>
            <button type="button" class="ghost-btn" id="gb-restart-builder-btn" title="Clear board">🗑️ Clear</button>
            <button type="button" class="ghost-btn" id="gb-io-toggle-btn">💾 Save / Text</button>
          </div>
        </div>
        <div class="gb-builder-bottom">
          <div class="gb-builder-scrubber-row">
            <button type="button" class="ghost-btn" id="gb-scroll-down">⬇️ −2s</button>
            <input id="gb-time-scrubber" type="range" min="0" max="50" step="0.5" value="${builderScrollTime}" aria-label="Mission timeline" />
            <span id="gb-time-readout" style="min-width:44px;text-align:center;font-weight:700;">@${builderScrollTime.toFixed(1)}s</span>
            <button type="button" class="ghost-btn" id="gb-scroll-up">⬆️ +2s</button>
          </div>
          <div class="gb-builder-tip">Tap any lane on the bridge to add • Tap an item to remove • Drag up/down to scroll time</div>
        </div>
      `;

      container.appendChild(wrap);
      builderOverlay = wrap;

      const q = (sel) => wrap.querySelector(sel);
      const on = (sel, evt, fn) => {
        const node = q(sel);
        if (node) node.addEventListener(evt, fn);
      };

      on("#gb-playtest-btn", "click", () => {
        if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
        startLevel(builderLevel, true);
      });
      on("#gb-restart-builder-btn", "click", () => {
        builderLevel.events = [];
        builderScrollTime = 0;
        if (LEVELS.saveBuilderDraft) LEVELS.saveBuilderDraft(builderLevel);
        closeWizardModal();
        refreshBuilderHudSummary();
      });
      on("#gb-io-toggle-btn", "click", openSaveIoModal);
      on("#gb-scroll-down", "click", () => {
        builderScrollTime = Math.max(0, Number((builderScrollTime - 2).toFixed(1)));
        refreshBuilderHudSummary();
      });
      on("#gb-scroll-up", "click", () => {
        builderScrollTime = Math.min(50, Number((builderScrollTime + 2).toFixed(1)));
        refreshBuilderHudSummary();
      });
      on("#gb-time-scrubber", "input", (e) => {
        builderScrollTime = Math.max(0, Math.min(50, Number(e.target.value) || 0));
        refreshBuilderHudSummary();
      });

      refreshBuilderHudSummary();
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      const resolved = resolveInitialLevel();
      builderLevel = cloneLevel(resolved.level);
      if (resolved.isBuilder && api.getContainer && api.getContainer()) {
        activeLevel = cloneLevel(resolved.level);
        openBuilderMode();
      } else {
        startLevel(resolved.level, false);
      }
    }

    function addFloatText(x, y, text, color) {
      floatTexts.push({ x, y, text, color: color || "#f8fafc", life: 1.0, maxLife: 1.0 });
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const spd = 40 + rng() * 115;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + rng() * 2.5,
          color,
          life: 0.3 + rng() * 0.25,
          maxLife: 0.55
        });
      }
    }

    function maybeSound(fnName) {
      if (elapsed - lastSoundAt < 0.08) return;
      lastSoundAt = elapsed;
      if (api.sound && typeof api.sound[fnName] === "function") api.sound[fnName]();
    }

    function spawnEvent(ev) {
      const g = getBridgeGeom();
      const cx = laneToX(ev.lane);
      if (ev.kind === "gate" || ev.kind === "sub") {
        const sym = ev.op === "*" ? "×" : ev.op === "/" ? "÷" : ev.op === "-" ? "−" : "+";
        gates.push({
          x: cx,
          y: -26,
          w: g.laneW - 10,
          h: 26,
          kind: ev.kind,
          op: ev.op,
          val: ev.val,
          label: `${sym}${ev.val}`,
          triggered: false
        });
      } else if (ev.kind === "box" || ev.kind === "weapon") {
        const dropVal = ev.kind === "weapon" ? `weapon:${ev.weaponId}` : ev.drop || "none";
        const propKind =
          ev.kind === "weapon"
            ? "weapon-crate"
            : ev.prop || (ev.hp >= 70 ? "bus" : ev.hp >= 42 ? "car" : ev.hp >= 24 ? "wall" : "barrel");
        boxes.push({
          x: cx,
          y: -28,
          w: propKind === "bus" || propKind === "car" ? g.laneW - 10 : g.laneW - 16,
          h: propKind === "bus" ? 42 : 34,
          hp: ev.hp,
          maxHp: ev.hp,
          prop: propKind,
          drop: dropVal,
          flash: 0
        });
      } else if (ev.kind === "hp") {
        currentHpMult = ev.mult;
        addFloatText(w * 0.5, 92, `⚠️ Enemy HP ×${ev.mult.toFixed(1)}!`, "#fbbf24");
      } else if (ev.kind === "wave") {
        const spec = ENEMY_TYPES[ev.enemyType] || ENEMY_TYPES.grunt;
        const count = ev.count || 1;
        const cols = Math.min(3, count);
        for (let i = 0; i < count; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const ox = cols === 1 ? 0 : (col - (cols - 1) * 0.5) * 26;
          const jitterX = (rng() - 0.5) * 12;
          const ex = Math.max(g.leftX + spec.radius + 4, Math.min(g.rightX - spec.radius - 4, cx + ox + jitterX));
          const ey = -24 - row * 34 - rng() * 6;
          const hp = Math.max(1, Math.round((ev.hp || 12) * currentHpMult));
          enemies.push({
            type: ev.enemyType,
            x: ex,
            y: ey,
            r: spec.radius,
            hp,
            maxHp: hp,
            speed: spec.speed,
            color: spec.color,
            breachCost: spec.breachCost,
            phase: rng() * Math.PI * 2,
            flash: 0,
            dead: false
          });
        }
      }
    }

    function applyMathGate(gate) {
      if (gate.triggered) return;
      gate.triggered = true;
      const before = player.squad;
      if (gate.op === "+") player.squad += gate.val;
      else if (gate.op === "*") player.squad = Math.min(60, Math.round(player.squad * gate.val));
      else if (gate.op === "-") player.squad -= gate.val;
      else if (gate.op === "/") player.squad = Math.floor(player.squad / gate.val);

      player.squad = Math.min(60, player.squad);
      const isGood = player.squad >= before;
      addFloatText(player.x, player.y - 32, `${gate.label} → ${Math.max(0, player.squad)} Army!`, isGood ? "#4ade80" : "#f87171");
      if (isGood) {
        score += 35;
        api.setScore(score);
        if (api.sound && api.sound.playCorrect) api.sound.playCorrect();
      } else {
        if (api.sound && api.sound.playWrong) api.sound.playWrong();
      }

      if (player.squad <= 0) {
        player.squad = 0;
        finishRun(false, `Army wiped out by ${gate.label} gate!`);
      }
    }

    function collectDrop(drop) {
      if (drop.drop.startsWith("weapon:")) {
        const wId = drop.drop.slice(7);
        if (WEAPONS[wId]) {
          player.weaponId = wId;
          addFloatText(player.x, player.y - 34, `${WEAPONS[wId].icon} ${WEAPONS[wId].name}!`, WEAPONS[wId].color);
        }
      } else if (drop.drop.startsWith("squad:+")) {
        const add = Math.max(1, parseInt(drop.drop.slice(7), 10) || 2);
        player.squad = Math.min(60, player.squad + add);
        addFloatText(player.x, player.y - 34, `+${add} Army!`, "#4ade80");
      }
      score += 40;
      api.setScore(score);
      if (api.sound && api.sound.playCorrect) api.sound.playCorrect();
    }

    function damageTarget(target, dmg, isEnemy) {
      target.hp -= dmg;
      target.flash = 0.08;
      if (target.hp <= 0 && !target.dead) {
        target.dead = true;
        if (isEnemy) {
          kills += 1;
          score += target.type === "boss" ? 250 : target.type === "shield" ? 45 : 20;
          emitBurst(target.x, target.y, target.color, target.type === "boss" ? 24 : 9);
          if (target.type === "boss" || target.type === "shield") {
            shockwaves.push({ x: target.x, y: target.y, maxR: target.type === "boss" ? 90 : 48, color: target.color, life: 0.3, maxLife: 0.3 });
            shakeTime = Math.max(shakeTime, target.type === "boss" ? 0.25 : 0.08);
          }
        } else {
          cratesBroken += 1;
          score += 30;
          emitBurst(target.x, target.y, "#fbbf24", 12);
          shockwaves.push({ x: target.x, y: target.y, maxR: 52, color: "#fbbf24", life: 0.24, maxLife: 0.24 });
          shakeTime = Math.max(shakeTime, 0.09);
          const dColor = target.prop === "car" ? "#ea580c" : target.prop === "bus" ? "#eab308" : target.prop === "wall" ? "#94a3b8" : "#f87171";
          for (let d = 0; d < 6; d++) {
            const ang = rng() * Math.PI * 2;
            const spd = 65 + rng() * 120;
            debris.push({
              x: target.x,
              y: target.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 35,
              rot: rng() * Math.PI,
              vrot: (rng() - 0.5) * 14,
              size: 4 + rng() * 5,
              color: dColor,
              life: 0.55 + rng() * 0.25,
              maxLife: 0.8
            });
          }
          if (target.drop && target.drop !== "none") {
            drops.push({
              x: target.x,
              y: target.y,
              r: 13,
              drop: target.drop,
              ttl: 12
            });
          }
        }
        api.setScore(score);
        maybeSound("playHit");
      }
    }

    function getArmyUnitOffsets(count) {
      const n = Math.max(1, Math.min(18, Math.floor(count || 1)));
      const slots = [{ ox: 0, oy: 0 }];
      for (let i = 1; i < n; i++) {
        const row = Math.floor((i - 1) / 4);
        const idxInRow = (i - 1) % 4;
        const side = idxInRow % 2 === 0 ? -1 : 1;
        const tier = Math.floor(idxInRow / 2) + 1;
        slots.push({
          ox: side * (tier * 17 + (row % 2) * 5),
          oy: 12 + row * 15
        });
      }
      return slots;
    }

    function fireForward() {
      const spec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      const shooterCount = Math.max(1, Math.min(12, player.squad));
      const overflowMult = player.squad > 12 ? player.squad / 12 : 1;
      const dmg = spec.dmg * overflowMult;
      const slots = getArmyUnitOffsets(shooterCount);

      const spawnBullet = (bx, by, angOffset) => {
        const ang = -Math.PI * 0.5 + angOffset;
        bullets.push({
          x: bx,
          y: by,
          vx: Math.cos(ang) * spec.speed,
          vy: Math.sin(ang) * spec.speed,
          r: spec.kind === "plasma" ? 7 : 3.8,
          color: spec.color,
          dmg,
          pierce: spec.pierce || 0,
          aoe: spec.aoe || 0,
          chains: spec.chains || 0,
          hitIds: new Set()
        });
      };

      for (let s = 0; s < slots.length; s++) {
        const sx = player.x + slots[s].ox;
        const sy = player.y + slots[s].oy - 14;
        muzzleFlashes.push({
          x: sx,
          y: sy - 4,
          color: spec.color,
          r: s === 0 ? 11 : 7,
          life: 0.07,
          maxLife: 0.07
        });
        if (spec.kind === "twin") {
          spawnBullet(sx - 5, sy, 0);
          spawnBullet(sx + 5, sy, 0);
        } else if (spec.kind === "tri") {
          spawnBullet(sx, sy, 0);
          if (s === 0) {
            spawnBullet(sx - 8, sy, -0.14);
            spawnBullet(sx + 8, sy, 0.14);
          }
        } else if (spec.kind === "rapid") {
          spawnBullet(sx + (rng() - 0.5) * 6, sy, (rng() - 0.5) * 0.07);
        } else {
          spawnBullet(sx, sy, 0);
        }
      }
      maybeSound("playLaser");
    }

    function finishRun(won, reason) {
      if (over) return;
      over = true;
      if (won) {
        score += player.squad * 30;
        api.setScore(score);
      }
      const statusMsg = won
        ? `Cleared ${activeLevel.title}! (${kills} defeated • ${player.squad} army left)`
        : reason || `Defeated on ${activeLevel.title}`;
      if (cameFromBuilder && showPlaytestResult(won, statusMsg)) {
        return;
      }
      api.endRun(score, statusMsg, {
        mapId: activeLevel.id,
        timeSec: elapsed,
        completed: Boolean(won)
      });
    }

    function update(dt) {
      if (mode === "builder" || over || !player || !activeLevel) return;
      elapsed += dt;
      shakeTime = Math.max(0, shakeTime - dt);
      scrollY = (scrollY + BRIDGE_SCROLL_SPEED * dt) % 48;
      player.invuln = Math.max(0, player.invuln - dt);

      // Horizontal left/right lane movement (character stands at bottom defense line)
      const g = getBridgeGeom();
      let moveDir = 0;
      if (keys.left) moveDir -= 1;
      if (keys.right) moveDir += 1;
      if (moveDir !== 0) {
        player.x += moveDir * 330 * dt;
        player.bob += dt * 14;
      }
      player.x = Math.max(g.leftX + player.r, Math.min(g.rightX - player.r, player.x));

      // Fire scheduled timeline events deterministically
      while (nextEventIdx < activeLevel.events.length && activeLevel.events[nextEventIdx].t <= elapsed) {
        spawnEvent(activeLevel.events[nextEventIdx]);
        nextEventIdx += 1;
      }

      // Auto-shoot forward
      const spec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      fireCooldown -= dt;
      if (fireCooldown <= 0) {
        fireForward();
        fireCooldown = spec.rate;
      }

      // Update bullets against boxes and enemies
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -20 || b.x < 0 || b.x > w) {
          bullets.splice(i, 1);
          continue;
        }
        let consumed = false;

        // Check crates first
        for (let cIdx = boxes.length - 1; cIdx >= 0; cIdx--) {
          const box = boxes[cIdx];
          if (box.dead) continue;
          if (
            b.x >= box.x - box.w * 0.5 - b.r &&
            b.x <= box.x + box.w * 0.5 + b.r &&
            b.y >= box.y - box.h * 0.5 - b.r &&
            b.y <= box.y + box.h * 0.5 + b.r
          ) {
            if (b.aoe > 0) emitBurst(b.x, b.y, b.color, 8);
            damageTarget(box, b.dmg, false);
            consumed = true;
            break;
          }
        }

        // Check enemies
        if (!consumed) {
          for (let eIdx = enemies.length - 1; eIdx >= 0; eIdx--) {
            const en = enemies[eIdx];
            if (en.dead || b.hitIds.has(en)) continue;
            const hitR = en.r + b.r;
            if ((en.x - b.x) ** 2 + (en.y - b.y) ** 2 <= hitR * hitR) {
              b.hitIds.add(en);
              if (b.aoe > 0) {
                emitBurst(b.x, b.y, b.color, 12);
                shockwaves.push({ x: b.x, y: b.y, maxR: b.aoe, color: b.color, life: 0.25, maxLife: 0.25 });
                for (let k = 0; k < enemies.length; k++) {
                  const other = enemies[k];
                  if (!other.dead && (other.x - b.x) ** 2 + (other.y - b.y) ** 2 <= (b.aoe + other.r) ** 2) {
                    damageTarget(other, b.dmg, true);
                  }
                }
                consumed = true;
              } else {
                damageTarget(en, b.dmg, true);
                if (b.chains > 0) {
                  let prevX = en.x;
                  let prevY = en.y;
                  let jumps = 0;
                  for (let k = 0; k < enemies.length && jumps < b.chains; k++) {
                    const cand = enemies[k];
                    if (cand.dead || cand === en) continue;
                    if ((cand.x - prevX) ** 2 + (cand.y - prevY) ** 2 <= 115 * 115) {
                      zaps.push({ x1: prevX, y1: prevY, x2: cand.x, y2: cand.y, life: 0.14 });
                      damageTarget(cand, b.dmg * 0.6, true);
                      prevX = cand.x;
                      prevY = cand.y;
                      jumps += 1;
                    }
                  }
                }
                if (b.pierce > 0) {
                  b.pierce -= 1;
                } else {
                  consumed = true;
                }
              }
              if (consumed) break;
            }
          }
        }

        if (consumed) bullets.splice(i, 1);
      }

      // Move gates & test player walk-through
      for (let i = gates.length - 1; i >= 0; i--) {
        const gt = gates[i];
        gt.y += GATE_SPEED * dt;
        if (!gt.triggered && Math.abs(gt.y - player.y) < 18 && Math.abs(gt.x - player.x) < gt.w * 0.5 + 12) {
          applyMathGate(gt);
          if (over) return;
        }
        if (gt.y > h + 40 || gt.triggered) gates.splice(i, 1);
      }

      // Move crates & test collision with player
      for (let i = boxes.length - 1; i >= 0; i--) {
        const bx = boxes[i];
        if (bx.dead) {
          boxes.splice(i, 1);
          continue;
        }
        bx.flash = Math.max(0, bx.flash - dt);
        bx.y += BOX_SPEED * dt;
        if (Math.abs(bx.y - player.y) < bx.h * 0.5 + player.r - 4 && Math.abs(bx.x - player.x) < bx.w * 0.5 + player.r - 4) {
          const loss = Math.max(1, Math.min(6, Math.ceil(bx.hp / 16)));
          player.squad -= loss;
          player.invuln = 0.45;
          addFloatText(player.x, player.y - 28, `-${loss} Crate Crash!`, "#f87171");
          emitBurst(bx.x, bx.y, "#f59e0b", 10);
          boxes.splice(i, 1);
          if (player.squad <= 0) {
            player.squad = 0;
            finishRun(false, "Smashed by an armored crate!");
            return;
          }
        } else if (bx.y > h + 50) {
          boxes.splice(i, 1);
        }
      }

      // Move drops & magnet pickup
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.ttl -= dt;
        d.y += 105 * dt;
        const dx = player.x - d.x;
        const dy = player.y - d.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 88) {
          d.x += (dx / dist) * 260 * dt;
          d.y += (dy / dist) * 260 * dt;
        }
        if (dist < player.r + d.r + 6) {
          collectDrop(d);
          drops.splice(i, 1);
        } else if (d.ttl <= 0 || d.y > h + 30) {
          drops.splice(i, 1);
        }
      }

      // Move enemies & breach checks
      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (en.dead) {
          enemies.splice(i, 1);
          continue;
        }
        en.flash = Math.max(0, en.flash - dt);
        en.phase += dt * 4.2;
        en.y += en.speed * dt;
        if (en.type === "zigzag") {
          en.x += Math.sin(en.phase) * 78 * dt;
          en.x = Math.max(g.leftX + en.r + 4, Math.min(g.rightX - en.r - 4, en.x));
        }

        const hitPlayer = Math.hypot(en.x - player.x, en.y - player.y) < en.r + player.r - 3;
        const breachedBottom = en.y >= player.y + 22;
        if (hitPlayer || breachedBottom) {
          player.squad -= en.breachCost;
          player.invuln = 0.4;
          addFloatText(player.x, player.y - 26, `-${en.breachCost} Breach!`, "#fca5a5");
          emitBurst(en.x, en.y, en.color, 8);
          enemies.splice(i, 1);
          if (api.sound && api.sound.playWrong) api.sound.playWrong();
          if (player.squad <= 0) {
            player.squad = 0;
            finishRun(false, "Overrun on the bridge!");
            return;
          }
        }
      }

      // Update particles, zaps & float labels
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = zaps.length - 1; i >= 0; i--) {
        zaps[i].life -= dt;
        if (zaps[i].life <= 0) zaps.splice(i, 1);
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        const db = debris[i];
        db.x += db.vx * dt;
        db.y += db.vy * dt;
        db.vy += 220 * dt;
        db.rot += db.vrot * dt;
        db.life -= dt;
        if (db.life <= 0) debris.splice(i, 1);
      }
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        shockwaves[i].life -= dt;
        if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
      }
      for (let i = muzzleFlashes.length - 1; i >= 0; i--) {
        muzzleFlashes[i].life -= dt;
        if (muzzleFlashes[i].life <= 0) muzzleFlashes.splice(i, 1);
      }
      for (let i = floatTexts.length - 1; i >= 0; i--) {
        floatTexts[i].y -= 28 * dt;
        floatTexts[i].life -= dt;
        if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
      }

      // Check victory: all events fired & active enemies, boxes, boost gates & drops cleared
      if (
        nextEventIdx >= activeLevel.events.length &&
        enemies.length === 0 &&
        boxes.length === 0 &&
        drops.length === 0 &&
        !gates.some((gt) => gt.kind === "gate")
      ) {
        finishRun(true);
      }
    }

    function drawBridgeSurface(c, scrollVal) {
      const g = getBridgeGeom();
      const hy = getHorizonY();
      const tlX = projectX(g.leftX, hy);
      const trX = projectX(g.rightX, hy);
      const blX = projectX(g.leftX, h);
      const brX = projectX(g.rightX, h);

      c.save();
      const roadGrad = c.createLinearGradient(0, hy, 0, h);
      roadGrad.addColorStop(0, "rgba(6, 11, 26, 0.94)");
      roadGrad.addColorStop(0.5, "rgba(15, 23, 42, 0.92)");
      roadGrad.addColorStop(1, "rgba(24, 36, 66, 0.96)");
      c.fillStyle = roadGrad;
      c.beginPath();
      c.moveTo(tlX, hy);
      c.lineTo(trX, hy);
      c.lineTo(brX, h);
      c.lineTo(blX, h);
      c.closePath();
      c.fill();

      // Scrolling horizontal road deck seam lines & subtle perspective glow bands
      const seamOffset = ((Number(scrollVal) || 0) % 48 + 48) % 48;
      for (let sy = hy + seamOffset; sy < h; sy += 48) {
        const sc = getDepthScale(sy);
        c.strokeStyle = `rgba(56, 189, 248, ${(0.06 + sc * 0.08).toFixed(2)})`;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(projectX(g.leftX, sy), sy);
        c.lineTo(projectX(g.rightX, sy), sy);
        c.stroke();
      }

      // Steel trapezoid guardrails with glowing cyan trim
      c.strokeStyle = "rgba(56, 189, 248, 0.72)";
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(tlX, hy);
      c.lineTo(blX, h);
      c.moveTo(trX, hy);
      c.lineTo(brX, h);
      c.stroke();

      // Side rail guard lights
      for (let sy = hy + 20 + (seamOffset % 48); sy < h; sy += 56) {
        const rSize = 2.2 * getDepthScale(sy);
        c.fillStyle = "#38bdf8";
        c.beginPath();
        c.arc(projectX(g.leftX, sy), sy, rSize, 0, Math.PI * 2);
        c.arc(projectX(g.rightX, sy), sy, rSize, 0, Math.PI * 2);
        c.fill();
      }

      // Perspective lane dividers
      c.strokeStyle = "rgba(148, 163, 184, 0.28)";
      c.lineWidth = 2;
      c.setLineDash([18, 22]);
      c.lineDashOffset = -(Number(scrollVal) || 0);
      for (let lane = 1; lane <= 2; lane++) {
        const lx = g.leftX + g.laneW * lane;
        c.beginPath();
        c.moveTo(projectX(lx, hy), hy);
        c.lineTo(projectX(lx, h), h);
        c.stroke();
      }
      c.setLineDash([]);

      // Soft horizon atmospheric fade
      const haze = c.createLinearGradient(0, hy, 0, hy + 46);
      haze.addColorStop(0, "rgba(5, 9, 26, 0.85)");
      haze.addColorStop(1, "rgba(5, 9, 26, 0)");
      c.fillStyle = haze;
      c.fillRect(0, hy, w, 46);
      c.restore();
    }

    function drawHpBar(c, cx, topY, barW, hpVal, maxVal, fillCol) {
      const pctHp = Math.max(0, Math.min(1, hpVal / Math.max(1, maxVal)));
      c.fillStyle = "rgba(2, 6, 23, 0.88)";
      c.fillRect(cx - barW * 0.5, topY, barW, 7);
      c.fillStyle = fillCol || "#ef4444";
      c.fillRect(cx - barW * 0.5 + 1, topY + 1, (barW - 2) * pctHp, 5);
      c.fillStyle = "#f8fafc";
      c.font = "bold 9px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "bottom";
      c.fillText(String(Math.ceil(hpVal)), cx, topY - 1);
    }

    function drawMathOvalGate(c, gt) {
      const sc = getDepthScale(gt.y);
      const px = projectX(gt.x, gt.y);
      const py = gt.y;
      const isGood = gt.kind === "gate";
      const rx = gt.w * 0.46 * sc;
      const ry = Math.max(10, 17 * sc);

      c.save();
      c.fillStyle = isGood ? "rgba(16, 185, 129, 0.34)" : "rgba(239, 68, 68, 0.36)";
      c.strokeStyle = isGood ? "#4ade80" : "#f87171";
      c.lineWidth = Math.max(1.8, 3 * sc);
      c.beginPath();
      c.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.strokeStyle = isGood ? "rgba(187, 247, 208, 0.72)" : "rgba(254, 202, 202, 0.72)";
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(px, py, rx * 0.86, ry * 0.72, 0, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = "#ffffff";
      c.font = `bold ${Math.max(11, Math.round(15 * sc))}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(gt.label, px, py - 2 * sc);
      c.fillStyle = isGood ? "#bbf7d0" : "#fecaca";
      c.font = `bold ${Math.max(7, Math.round(8 * sc))}px system-ui, sans-serif`;
      c.fillText(isGood ? "ARMY BOOST" : "DANGER", px, py + 9 * sc);
      c.restore();
    }

    function drawSceneryObstacle(c, bx) {
      const sc = getDepthScale(bx.y);
      const px = projectX(bx.x, bx.y);
      const py = bx.y;
      const hasWeapon = bx.drop.startsWith("weapon:");
      const prop = bx.prop || "barrel";
      const drawW = bx.w * sc;
      const drawH = bx.h * sc;
      const hw = drawW * 0.5;
      const hh = drawH * 0.5;

      c.save();
      c.translate(px, py);
      const stamp = PROP_STAMPS && PROP_STAMPS[prop];
      if (bx.flash > 0) {
        c.fillStyle = "#fef08a";
        c.beginPath();
        c.roundRect(-hw, -hh, drawW, drawH, 6 * sc);
        c.fill();
      } else if (stamp && stamp.complete && stamp.naturalWidth > 0) {
        c.drawImage(stamp, -drawW * 0.58, -drawH * 0.68, drawW * 1.16, drawH * 1.36);
      } else {
        c.fillStyle = prop === "bus" ? "#ca8a04" : prop === "car" ? "#c2410c" : prop === "wall" ? "#64748b" : "#dc2626";
        c.strokeStyle = "#f8fafc";
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(-hw, -hh, drawW, drawH, 6 * sc);
        c.fill();
        c.stroke();
      }

      if (hasWeapon) {
        const wSpec = WEAPONS[bx.drop.slice(7)];
        c.fillStyle = "#ffffff";
        c.font = `${Math.max(11, Math.round(15 * sc))}px system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(wSpec ? wSpec.icon : "🔫", 0, 0);
      } else if (bx.drop.startsWith("squad:")) {
        c.fillStyle = "#4ade80";
        c.font = `bold ${Math.max(8, Math.round(10 * sc))}px system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(`+${bx.drop.slice(7)} ARMY`, 0, 0);
      }
      c.restore();

      drawHpBar(c, px, py - hh - 9 * sc, Math.max(30, drawW * 0.78), bx.hp, bx.maxHp, hasWeapon ? "#c084fc" : "#f59e0b");
    }

    function drawAlienMonster(c, en) {
      const sc = getDepthScale(en.y);
      const px = projectX(en.x, en.y);
      const py = en.y;
      const rad = en.r * sc;

      c.save();
      c.translate(px, py);

      c.fillStyle = "rgba(2, 6, 23, 0.5)";
      c.beginPath();
      c.ellipse(0, rad * 0.82, rad * 0.9, rad * 0.34, 0, 0, Math.PI * 2);
      c.fill();

      const pair = ALIEN_STAMPS && ALIEN_STAMPS[en.type];
      const fIdx = Math.floor((en.phase || 0) * 1.4) % 2;
      const stamp = pair && pair[fIdx];

      if (stamp && stamp.complete && stamp.naturalWidth > 0 && en.flash <= 0) {
        const sSize = rad * 2.55;
        const bobScale = 1 + Math.sin(en.phase || 0) * 0.05;
        c.scale(1, bobScale);
        c.drawImage(stamp, -sSize * 0.5, -sSize * 0.5, sSize, sSize);
      } else {
        c.fillStyle = en.flash > 0 ? "#ffffff" : en.color;
        c.strokeStyle = "#f8fafc";
        c.lineWidth = en.type === "boss" ? 3 : 2;
        c.beginPath();
        c.arc(0, 0, rad, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#0f172a";
        c.beginPath();
        c.arc(-rad * 0.34, -2, Math.max(2, rad * 0.2), 0, Math.PI * 2);
        c.arc(rad * 0.34, -2, Math.max(2, rad * 0.2), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      drawHpBar(
        c,
        px,
        py - rad - 11 * sc,
        en.type === "boss" ? 68 * sc : Math.max(24, rad * 1.9),
        en.hp,
        en.maxHp,
        en.type === "boss" ? "#ef4444" : en.color
      );
    }

    function drawBuilderBridge(c) {
      const g = getBridgeGeom();
      drawBridgeSurface(c, builderScrollTime * BUILDER_PX_PER_SEC);

      const baseY = getBuilderBaselineY();
      const hy = getHorizonY();
      const minT = Math.max(0, Math.floor(builderScrollTime - 1));
      const maxT = Math.min(60, Math.ceil(builderScrollTime + baseY / BUILDER_PX_PER_SEC + 1));
      c.save();
      for (let tMark = minT; tMark <= maxT; tMark += 1) {
        const yMark = builderTimeToY(tMark);
        if (yMark < hy || yMark > h - 68) continue;
        const lx = projectX(g.leftX, yMark);
        const rx = projectX(g.rightX, yMark);
        c.strokeStyle = tMark % 5 === 0 ? "rgba(56, 189, 248, 0.42)" : "rgba(148, 163, 184, 0.16)";
        c.lineWidth = tMark % 5 === 0 ? 1.6 : 1;
        c.beginPath();
        c.moveTo(lx, yMark);
        c.lineTo(rx, yMark);
        c.stroke();
        c.fillStyle = tMark % 5 === 0 ? "#38bdf8" : "#94a3b8";
        c.font = "bold 10px monospace";
        c.textAlign = "left";
        c.textBaseline = "bottom";
        c.fillText(`@${tMark.toFixed(1)}s`, lx + 4, yMark - 2);
      }

      // Hero spawn line preview at bottom
      c.strokeStyle = "rgba(74, 222, 128, 0.5)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(projectX(g.leftX, baseY), baseY);
      c.lineTo(projectX(g.rightX, baseY), baseY);
      c.stroke();
      const petImg = api.getSprite("pet");
      c.save();
      c.translate(w * 0.5, baseY);
      c.fillStyle = "rgba(15, 23, 42, 0.85)";
      c.strokeStyle = "#38bdf8";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 16, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      if (petImg && petImg.complete && petImg.naturalWidth > 0) {
        c.drawImage(petImg, -13, -13, 26, 26);
      } else {
        c.fillStyle = "#38bdf8";
        c.beginPath();
        c.arc(0, 0, 9, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      const evs = builderLevel ? builderLevel.events : [];
      if (evs.length === 0) {
        c.fillStyle = "rgba(148, 163, 184, 0.78)";
        c.font = "bold 13px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText("Bridge is empty — tap any lane above to place items!", w * 0.5, Math.max(120, baseY - 120));
      }

      let curMult = 1;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.kind === "hp") curMult = ev.mult;
        const ey = builderTimeToY(ev.t);
        if (ey < hy || ey > h - 55) continue;

        if (ev.kind === "hp") {
          const lx = projectX(g.leftX, ey);
          const rx = projectX(g.rightX, ey);
          c.fillStyle = "rgba(251, 191, 36, 0.18)";
          c.fillRect(lx, ey - 10, rx - lx, 20);
          c.fillStyle = "#fbbf24";
          c.font = "bold 11px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(`📈 Enemy HP ×${Number(ev.mult).toFixed(1)} from here`, w * 0.5, ey);
          continue;
        }

        const ex = laneToX(ev.lane);
        if (ev.kind === "gate" || ev.kind === "sub") {
          const sym = ev.op === "*" ? "×" : ev.op === "/" ? "÷" : ev.op === "-" ? "−" : "+";
          drawMathOvalGate(c, { x: ex, y: ey, w: g.laneW - 10, kind: ev.kind, label: `${sym}${ev.val}` });
        } else if (ev.kind === "box" || ev.kind === "weapon") {
          const propKind = ev.kind === "weapon" ? "weapon-crate" : (ev.prop || "barrel");
          const dropVal = ev.kind === "weapon" ? `weapon:${ev.weaponId}` : (ev.drop || "none");
          drawSceneryObstacle(c, {
            x: ex,
            y: ey,
            w: propKind === "bus" || propKind === "car" ? g.laneW - 10 : g.laneW - 16,
            h: propKind === "bus" ? 42 : 34,
            hp: ev.hp,
            maxHp: ev.hp,
            prop: propKind,
            drop: dropVal,
            flash: 0
          });
        } else if (ev.kind === "wave") {
          const sp = ENEMY_TYPES[ev.enemyType] || ENEMY_TYPES.grunt;
          const scaledHp = Math.round((ev.hp || 12) * curMult);
          drawAlienMonster(c, {
            type: ev.enemyType,
            x: ex,
            y: ey,
            r: sp.radius,
            hp: scaledHp,
            maxHp: scaledHp,
            color: sp.color,
            phase: 0,
            flash: 0
          });
          if ((ev.count || 1) > 1) {
            const pSc = getDepthScale(ey);
            const ppx = projectX(ex, ey);
            c.fillStyle = "#f8fafc";
            c.font = `bold ${Math.max(9, Math.round(10 * pSc))}px system-ui, sans-serif`;
            c.textAlign = "center";
            c.fillText(`×${ev.count}`, ppx + (sp.radius + 11) * pSc, ey + 2);
          }
        }
      }
      c.restore();
    }

    function draw(c) {
      c.save();
      if (shakeTime > 0 && mode === "play") {
        const mag = shakeTime * 18;
        c.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      api.drawStarfield(c, w, h, stars, (mode === "builder" ? builderScrollTime * 45 : elapsed * 45));
      if (mode === "builder") {
        drawBuilderBridge(c);
        c.restore();
        return;
      }

      const g = getBridgeGeom();
      drawBridgeSurface(c, scrollY);

      // Defense line
      c.strokeStyle = "rgba(56, 189, 248, 0.28)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(projectX(g.leftX, player.y + 18), player.y + 18);
      c.lineTo(projectX(g.rightX, player.y + 18), player.y + 18);
      c.stroke();

      for (let i = 0; i < gates.length; i++) drawMathOvalGate(c, gates[i]);
      for (let i = 0; i < boxes.length; i++) drawSceneryObstacle(c, boxes[i]);

      // Collectible drops (Weapons or +Army Reinforcements)
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const sc = getDepthScale(d.y);
        const px = projectX(d.x, d.y);
        const isWep = d.drop.startsWith("weapon:");
        const wep = isWep ? WEAPONS[d.drop.slice(7)] : null;
        c.save();
        c.fillStyle = "rgba(15, 23, 42, 0.92)";
        c.strokeStyle = wep ? wep.color : "#4ade80";
        c.lineWidth = 2.5 * sc;
        c.beginPath();
        c.arc(px, d.y, d.r * sc, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#ffffff";
        c.font = `${Math.max(10, Math.round(13 * sc))}px system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(wep ? wep.icon : "👥", px, d.y + 1);
        c.restore();
      }

      for (let i = 0; i < enemies.length; i++) drawAlienMonster(c, enemies[i]);

      // Flying debris chunks from smashed roadblocks
      for (let i = 0; i < debris.length; i++) {
        const db = debris[i];
        const sc = getDepthScale(db.y);
        const px = projectX(db.x, db.y);
        c.save();
        c.translate(px, db.y);
        c.rotate(db.rot);
        c.globalAlpha = Math.max(0, db.life / db.maxLife);
        c.fillStyle = db.color;
        c.fillRect(-db.size * 0.5 * sc, -db.size * 0.5 * sc, db.size * sc, db.size * sc);
        c.restore();
      }

      // Additive glow pass for bullets, Tesla zaps, shockwaves, muzzle flashes & sparks
      c.save();
      c.globalCompositeOperation = "lighter";

      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        const sc = getDepthScale(b.y);
        const px = projectX(b.x, b.y);
        const rr = b.r * sc;
        const bg = c.createRadialGradient(px, b.y, 1, px, b.y, rr * 2.1);
        bg.addColorStop(0, "#ffffff");
        bg.addColorStop(0.45, b.color);
        bg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = bg;
        c.beginPath();
        c.arc(px, b.y, rr * 2.1, 0, Math.PI * 2);
        c.fill();
      }

      for (let i = 0; i < zaps.length; i++) {
        const z = zaps[i];
        c.strokeStyle = "#2dd4bf";
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(projectX(z.x1, z.y1), z.y1);
        c.lineTo(projectX(z.x2, z.y2), z.y2);
        c.stroke();
      }

      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const sc = getDepthScale(sw.y);
        const px = projectX(sw.x, sw.y);
        const prog = 1 - Math.max(0, sw.life / sw.maxLife);
        c.globalAlpha = Math.max(0, 1 - prog);
        c.strokeStyle = sw.color;
        c.lineWidth = 3.5 * (1 - prog * 0.5);
        c.beginPath();
        c.arc(px, sw.y, Math.max(4, sw.maxR * prog * sc), 0, Math.PI * 2);
        c.stroke();
      }

      for (let i = 0; i < muzzleFlashes.length; i++) {
        const mf = muzzleFlashes[i];
        const px = projectX(mf.x, mf.y);
        c.globalAlpha = Math.max(0, mf.life / mf.maxLife);
        const mg = c.createRadialGradient(px, mf.y, 1, px, mf.y, mf.r * 1.5);
        mg.addColorStop(0, "#ffffff");
        mg.addColorStop(0.5, mf.color);
        mg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = mg;
        c.beginPath();
        c.arc(px, mf.y, mf.r * 1.5, 0, Math.PI * 2);
        c.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const px = projectX(pt.x, pt.y);
        c.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(px, pt.y, pt.r, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      c.globalAlpha = 1;

      // Player Army Formation (1 equipped Math Galaxy pet + visible shooting army buddies)
      const spec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      if (player.invuln <= 0 || Math.floor(player.invuln * 14) % 2 === 0) {
        const petImg = api.getSprite("pet");
        const bobY = Math.sin(player.bob) * 1.5;
        const unitSlots = getArmyUnitOffsets(player.squad);

        // Draw helper army troopers behind/around hero first
        for (let u = unitSlots.length - 1; u >= 1; u--) {
          const ux = player.x + unitSlots[u].ox;
          const uy = player.y + unitSlots[u].oy + bobY * 0.6;
          c.save();
          c.translate(ux, uy);
          c.fillStyle = spec.color;
          c.fillRect(-2, -11, 4, 5);
          c.fillStyle = "rgba(15, 23, 42, 0.82)";
          c.strokeStyle = spec.color;
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(0, 0, 8.5, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (petImg && petImg.complete && petImg.naturalWidth > 0) {
            c.drawImage(petImg, -7.5, -7.5, 15, 15);
          } else {
            c.fillStyle = "#38bdf8";
            c.beginPath();
            c.arc(0, 0, 5.5, 0, Math.PI * 2);
            c.fill();
          }
          c.restore();
        }

        // Main Hero Commander at front
        c.save();
        c.translate(player.x, player.y);
        c.fillStyle = "rgba(15, 23, 42, 0.85)";
        c.strokeStyle = spec.color;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(0, 0, player.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Forward weapon muzzle
        c.fillStyle = spec.color;
        c.fillRect(-3, -player.r - 6, 6, 8);

        if (petImg && petImg.complete && petImg.naturalWidth > 0) {
          c.drawImage(petImg, -16, -16 + bobY, 32, 32);
        } else {
          c.fillStyle = "#38bdf8";
          c.beginPath();
          c.arc(0, bobY, 11, 0, Math.PI * 2);
          c.fill();
        }

        c.fillStyle = "#f8fafc";
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(`Army: ${player.squad}`, 0, -player.r - 14);
        c.restore();
      }

      // Floating texts
      for (let i = 0; i < floatTexts.length; i++) {
        const ft = floatTexts[i];
        c.save();
        c.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        c.fillStyle = ft.color;
        c.font = "bold 12px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(ft.text, projectX(ft.x, ft.y), ft.y);
        c.restore();
      }
      c.restore(); // End world/shake transform before fixed screen HUD

      // HUD bar + progress
      const totalDuration = Math.max(10, (activeLevel.events[activeLevel.events.length - 1]?.t || 20) + 6);
      const pct = Math.min(1, elapsed / totalDuration);
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.82)";
      c.beginPath();
      c.roundRect(12, 10, w - 24, 40, 10);
      c.fill();

      c.fillStyle = spec.color;
      c.font = "bold 12px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillText(`${spec.icon} ${spec.name} • Army ${player.squad}`, 22, 24);

      c.textAlign = "right";
      c.fillStyle = "#fbbf24";
      c.fillText(`HP ×${currentHpMult.toFixed(1)} • 💀${kills}`, w - 22, 24);

      // Level progress bar
      c.fillStyle = "rgba(51, 65, 85, 0.9)";
      c.fillRect(22, 38, w - 44, 5);
      c.fillStyle = "#38bdf8";
      c.fillRect(22, 38, (w - 44) * pct, 5);

      if (restartBtnRect) {
        c.fillStyle = "rgba(30, 41, 59, 0.92)";
        c.strokeStyle = "#4ade80";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(restartBtnRect.x, restartBtnRect.y, restartBtnRect.w, restartBtnRect.h, 8);
        c.fill();
        c.stroke();
        c.fillStyle = "#f8fafc";
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText("↻ Restart", restartBtnRect.x + restartBtnRect.w * 0.5, restartBtnRect.y + 12);
      }
      if (editBtnRect) {
        c.fillStyle = "rgba(30, 41, 59, 0.92)";
        c.strokeStyle = "#38bdf8";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(editBtnRect.x, editBtnRect.y, editBtnRect.w, editBtnRect.h, 8);
        c.fill();
        c.stroke();
        c.fillStyle = "#f8fafc";
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText("🛠️ Edit", editBtnRect.x + editBtnRect.w * 0.5, editBtnRect.y + 12);
      }
      c.restore();
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (player) player.y = Math.max(200, h - 78);
      if (cameFromBuilder) {
        editBtnRect = { x: w - 76, y: 58, w: 64, h: 24 };
        restartBtnRect = { x: w - 154, y: 58, w: 72, h: 24 };
      }
    }

    function onKeyDown(key) {
      if (mode === "builder") {
        if (key === "ArrowUp" || key === "w" || key === "W") {
          builderScrollTime = Math.min(50, Number((builderScrollTime + 1.5).toFixed(1)));
          refreshBuilderHudSummary();
        } else if (key === "ArrowDown" || key === "s" || key === "S") {
          builderScrollTime = Math.max(0, Number((builderScrollTime - 1.5).toFixed(1)));
          refreshBuilderHudSummary();
        }
        return;
      }
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function handleBridgeTap(x, y) {
      const evs = builderLevel ? builderLevel.events : [];
      for (let i = evs.length - 1; i >= 0; i--) {
        const ev = evs[i];
        const iy = builderTimeToY(ev.t);
        if (ev.kind === "hp") {
          if (Math.abs(y - iy) <= 14) {
            openInspectModal(i);
            return;
          }
          continue;
        }
        const ix = projectX(laneToX(ev.lane), iy);
        const sc = getDepthScale(iy);
        if (Math.abs(x - ix) <= 44 * sc && Math.abs(y - iy) <= 22) {
          openInspectModal(i);
          return;
        }
      }
      openPlaceWizard(xToLane(unprojectX(x, y)), builderYToTime(y));
    }

    function onPointerDown(x, y) {
      if (mode === "builder") {
        builderDrag = { x, y, startTime: builderScrollTime, moved: false };
        return;
      }
      if (
        restartBtnRect &&
        x >= restartBtnRect.x &&
        x <= restartBtnRect.x + restartBtnRect.w &&
        y >= restartBtnRect.y &&
        y <= restartBtnRect.y + restartBtnRect.h
      ) {
        startLevel(builderLevel || activeLevel, true);
        return;
      }
      if (
        editBtnRect &&
        x >= editBtnRect.x &&
        x <= editBtnRect.x + editBtnRect.w &&
        y >= editBtnRect.y &&
        y <= editBtnRect.y + editBtnRect.h
      ) {
        openBuilderMode();
        return;
      }
      pointerActive = true;
      targetX = x;
    }

    function onPointerMove(x, y) {
      if (mode === "builder") {
        if (!builderDrag) return;
        if (Math.hypot(x - builderDrag.x, y - builderDrag.y) > 10) {
          builderDrag.moved = true;
        }
        if (builderDrag.moved) {
          const deltaSec = (y - builderDrag.y) / BUILDER_PX_PER_SEC;
          builderScrollTime = Math.max(0, Math.min(50, Number((builderDrag.startTime + deltaSec).toFixed(1))));
          refreshBuilderHudSummary();
        }
        return;
      }
      if (!pointerActive || !player || over) return;
      if (targetX !== null) {
        const g = getBridgeGeom();
        const dx = (x - targetX) * 1.25;
        player.x = Math.max(g.leftX + player.r, Math.min(g.rightX - player.r, player.x + dx));
        player.bob += Math.abs(dx) * 0.14;
      }
      targetX = x;
    }

    function onPointerUp(x, y) {
      if (mode === "builder") {
        const drag = builderDrag;
        builderDrag = null;
        if (drag && !drag.moved) {
          handleBridgeTap(x !== undefined ? x : drag.x, y !== undefined ? y : drag.y);
        }
        return;
      }
      pointerActive = false;
      targetX = null;
    }

    function getDebugState() {
      return {
        mode,
        levelId: activeLevel ? activeLevel.id : null,
        builderEventCount: builderLevel ? builderLevel.events.length : 0,
        builderScrollTime,
        hasWizardOpen: Boolean(wizardBackdrop),
        playerX: player ? player.x : 0,
        squad: player ? player.squad : 0,
        weaponId: player ? player.weaponId : "blaster",
        hpMult: currentHpMult,
        elapsed,
        kills,
        cratesBroken,
        score,
        enemiesLeft: enemies.length,
        boxesLeft: boxes.length,
        gatesLeft: gates.length,
        over
      };
    }

    return {
      init,
      update,
      draw,
      destroy: hideBuilderDom,
      onResize,
      onKeyDown,
      onKeyUp,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      getDebugState,
      startCustomLevel: (lv) => startLevel(lv, true),
      _testInspectWizardHtml: () => (wizardBackdrop ? wizardBackdrop.innerHTML : "")
    };
  }
});
