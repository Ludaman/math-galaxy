// Mini-Game 14: Alien Swarm (Auto-shooting Horde Survival Prototype - Test Lab)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "alien-swarm",
  title: "Alien Swarm",
  icon: "👾",
  tagline: "Move with the thumb stick while your pilot auto-shoots exponentially growing alien waves & grabs weapon drops!",
  controlsHint: "Thumb Joystick (or WASD / Arrows) to Run • Auto-Fires at Nearest Alien",
  labOnly: true,
  create(ctx, api) {
    const WORLD_SIZE = 1480;
    const WORLD_HALF = WORLD_SIZE * 0.5;
    const PLAYER_R = 19;
    const MAX_ALIENS = 115;

    // Structured weapon registry & upgrade scaling hooks designed for future meta-progression
    const WEAPONS = {
      blaster: {
        id: "blaster",
        name: "Pulse Blaster",
        short: "Blaster",
        icon: "🔫",
        color: "#38bdf8",
        fireRate: 0.42,
        damage: 1.2,
        range: 330,
        kind: "projectile",
        count: 1,
        spread: 0,
        speed: 480
      },
      "rapid-blaster": {
        id: "rapid-blaster",
        name: "Hyper Gatling",
        short: "Gatling",
        icon: "🔥",
        color: "#facc15",
        fireRate: 0.14,
        damage: 0.85,
        range: 340,
        kind: "projectile",
        count: 1,
        spread: 0.14,
        speed: 560
      },
      laser: {
        id: "laser",
        name: "Crimson Laser",
        short: "Laser",
        icon: "🔦",
        color: "#f43f5e",
        fireRate: 0.46,
        damage: 2.3,
        range: 370,
        kind: "beam",
        beams: 1,
        beamOffset: 0,
        beamWidth: 6
      },
      "dual-laser": {
        id: "dual-laser",
        name: "Dual Lasers",
        short: "Dual Laser",
        icon: "⚔️",
        color: "#e879f9",
        fireRate: 0.38,
        damage: 2.1,
        range: 385,
        kind: "beam",
        beams: 2,
        beamOffset: 11,
        beamWidth: 5
      },
      "triple-spread": {
        id: "triple-spread",
        name: "Nova Scatter",
        short: "Scatter",
        icon: "✳️",
        color: "#34d399",
        fireRate: 0.44,
        damage: 1.15,
        range: 310,
        kind: "projectile",
        count: 5,
        spread: 0.56,
        speed: 460
      },
      "lightning-chain": {
        id: "lightning-chain",
        name: "Tesla Arc",
        short: "Lightning",
        icon: "⚡",
        color: "#60a5fa",
        fireRate: 0.52,
        damage: 2.0,
        range: 330,
        kind: "lightning",
        chains: 4,
        chainRange: 135
      },
      "plasma-nova": {
        id: "plasma-nova",
        name: "Plasma Cannon",
        short: "Plasma",
        icon: "🔮",
        color: "#c084fc",
        fireRate: 0.62,
        damage: 3.0,
        range: 360,
        kind: "plasma",
        count: 1,
        spread: 0.18,
        aoeRadius: 76,
        speed: 380
      }
    };

    const DROP_WEAPON_IDS = [
      "rapid-blaster",
      "laser",
      "dual-laser",
      "triple-spread",
      "lightning-chain",
      "plasma-nova"
    ];

    const ALIEN_TYPES = {
      scout: {
        name: "Scout",
        r: 13,
        hp: 1.6,
        speed: 74,
        pts: 10,
        color: "#4ade80",
        rim: "#bbf7d0",
        eye: "#0f172a"
      },
      sprinter: {
        name: "Sprinter",
        r: 11,
        hp: 1.2,
        speed: 118,
        pts: 14,
        color: "#facc15",
        rim: "#fef08a",
        eye: "#451a03"
      },
      mite: {
        name: "Swarm Mite",
        r: 9,
        hp: 0.9,
        speed: 102,
        pts: 8,
        color: "#f472b6",
        rim: "#fbcfe8",
        eye: "#500724"
      },
      brute: {
        name: "Armored Brute",
        r: 20,
        hp: 5.5,
        speed: 58,
        pts: 30,
        color: "#a855f7",
        rim: "#e9d5ff",
        eye: "#fef08a"
      }
    };

    // Future-ready stat builder (accepts optional meta-upgrade modifiers without persistence yet)
    function buildRunStats(metaUpgrades) {
      const m = metaUpgrades || {};
      return {
        maxHp: 5 + (m.bonusHp || 0),
        moveSpeed: 192 * (1 + (m.speedPct || 0)),
        fireRateMult: 1 + (m.fireRatePct || 0),
        damageMult: 1 + (m.damagePct || 0),
        pickupRadius: 68 * (1 + (m.magnetPct || 0))
      };
    }

    const stars = api.createStars(75);
    const keys = { left: false, right: false, up: false, down: false };

    let w = 380;
    let h = 540;
    let runStats = buildRunStats(null);
    let player = null;
    let aliens = [];
    let bullets = [];
    let beams = [];
    let bolts = [];
    let pickups = [];
    let particles = [];
    let splats = [];
    let shockwaves = [];
    let muzzleFlashes = [];
    let craters = [];
    let floatTexts = [];
    let elapsed = 0;
    let spawnTimer = 0;
    let fireCooldown = 0;
    let score = 0;
    let kills = 0;
    let maxWeaponTier = 1;
    let weaponPickups = 0;
    let gemsCollected = 0;
    let lastSoundAt = 0;
    let over = false;
    let joy = null;

    // Pre-baked high-detail SVG alien stamps (zero per-frame overhead, 2 animation frames per type)
    const ALIEN_STAMPS = (function buildAlienStampBank() {
      if (typeof Image === "undefined") return null;
      const toImg = (svgBody) => {
        const img = new Image();
        img.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${svgBody}</svg>`
          );
        return img;
      };
      const mkPair = (fn) => [toImg(fn(0)), toImg(fn(1))];
      return {
        scout: mkPair((f) => {
          const swing = f === 0 ? -4 : 4;
          return `
            <defs><radialGradient id="gS" cx="40%" cy="32%" r="65%"><stop offset="0%" stop-color="#bbf7d0"/><stop offset="55%" stop-color="#22c55e"/><stop offset="100%" stop-color="#14532d"/></radialGradient></defs>
            <path d="M32 66 Q24 80 ${22 + swing} 86 M64 66 Q72 80 ${74 - swing} 86" stroke="#15803d" stroke-width="7" stroke-linecap="round" fill="none"/>
            <path d="M34 26 Q24 10 ${20 - swing} 8 M62 26 Q72 10 ${76 + swing} 8" stroke="#86efac" stroke-width="4" stroke-linecap="round" fill="none"/>
            <circle cx="${20 - swing}" cy="8" r="4.5" fill="#fde047"/>
            <circle cx="${76 + swing}" cy="8" r="4.5" fill="#fde047"/>
            <ellipse cx="48" cy="48" rx="28" ry="26" fill="url(#gS)" stroke="#dcfce7" stroke-width="2.5"/>
            <ellipse cx="38" cy="36" rx="10" ry="5" fill="#ffffff" opacity="0.28" transform="rotate(-18 38 36)"/>
            <ellipse cx="37" cy="44" rx="7" ry="8.5" fill="#020617" stroke="#fef08a" stroke-width="1.5"/>
            <ellipse cx="59" cy="44" rx="7" ry="8.5" fill="#020617" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="39" cy="42" r="2.6" fill="#fef08a"/><circle cx="61" cy="42" r="2.6" fill="#fef08a"/>
            <path d="M34 59 Q48 66 62 59" stroke="#052e16" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            <polygon points="39,60 43,66 46,61" fill="#ffffff"/><polygon points="50,61 53,66 57,60" fill="#ffffff"/>
          `;
        }),
        sprinter: mkPair((f) => {
          const wRot = f === 0 ? 14 : -10;
          return `
            <defs><linearGradient id="gSp" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient></defs>
            <ellipse cx="22" cy="46" rx="18" ry="8" fill="#fef9c3" opacity="0.6" transform="rotate(${-24 + wRot} 22 46)"/>
            <ellipse cx="74" cy="46" rx="18" ry="8" fill="#fef9c3" opacity="0.6" transform="rotate(${24 - wRot} 74 46)"/>
            <path d="M38 66 L30 84 M58 66 L66 84" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
            <path d="M48 14 L68 58 L48 76 L28 58 Z" fill="url(#gSp)" stroke="#fef9c3" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M38 38 L46 43 M58 38 L50 43" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
            <circle cx="40" cy="46" r="5" fill="#dc2626" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="56" cy="46" r="5" fill="#dc2626" stroke="#fef08a" stroke-width="1.5"/>
            <circle cx="41" cy="45" r="2" fill="#ffffff"/><circle cx="57" cy="45" r="2" fill="#ffffff"/>
          `;
        }),
        mite: mkPair((f) => {
          const dy = f === 0 ? -5 : 5;
          return `
            <defs><radialGradient id="gM" cx="45%" cy="40%" r="60%"><stop offset="0%" stop-color="#fbcfe8"/><stop offset="60%" stop-color="#ec4899"/><stop offset="100%" stop-color="#831843"/></radialGradient></defs>
            <path d="M30 40 L12 ${30 + dy} M30 50 L10 ${52 - dy} M32 60 L16 ${74 + dy} M66 40 L84 ${30 - dy} M66 50 L86 ${52 + dy} M64 60 L80 ${74 - dy}" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round"/>
            <ellipse cx="48" cy="49" rx="22" ry="20" fill="url(#gM)" stroke="#fce7f3" stroke-width="2.2"/>
            <circle cx="48" cy="49" r="8" fill="#fdf4ff" opacity="0.75"/>
            <circle cx="40" cy="42" r="3.5" fill="#0f172a"/><circle cx="56" cy="42" r="3.5" fill="#0f172a"/>
          `;
        }),
        brute: mkPair((f) => {
          const stomp = f === 0 ? 3 : -3;
          return `
            <defs><linearGradient id="gB" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#d8b4fe"/><stop offset="50%" stop-color="#7e22ce"/><stop offset="100%" stop-color="#3b0764"/></linearGradient></defs>
            <rect x="24" y="${66 + stomp}" width="16" height="16" rx="5" fill="#581c87" stroke="#d8b4fe" stroke-width="2"/>
            <rect x="56" y="${66 - stomp}" width="16" height="16" rx="5" fill="#581c87" stroke="#d8b4fe" stroke-width="2"/>
            <polygon points="28,32 10,12 34,22" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
            <polygon points="68,32 86,12 62,22" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
            <rect x="16" y="24" width="64" height="50" rx="16" fill="url(#gB)" stroke="#e9d5ff" stroke-width="2.8"/>
            <path d="M26 36 L70 36 L64 49 L32 49 Z" fill="#1e1b4b" stroke="#f0abfc" stroke-width="1.5"/>
            <ellipse cx="38" cy="42" rx="5.5" ry="3" fill="#f43f5e"/><ellipse cx="58" cy="42" rx="5.5" ry="3" fill="#f43f5e"/>
            <circle cx="48" cy="60" r="6" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>
          `;
        })
      };
    })();

    function buildCraters() {
      const list = [];
      for (let i = 0; i < 28; i++) {
        list.push({
          x: 90 + Math.random() * (WORLD_SIZE - 180),
          y: 90 + Math.random() * (WORLD_SIZE - 180),
          r: 22 + Math.random() * 44
        });
      }
      return list;
    }

    function getDefaultJoyCenter() {
      return {
        x: Math.max(66, Math.min(92, w * 0.22)),
        y: Math.max(120, h - 78),
        outerR: 46,
        knobR: 19
      };
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      runStats = buildRunStats(null);
      player = {
        x: WORLD_HALF,
        y: WORLD_HALF,
        r: PLAYER_R,
        hp: runStats.maxHp,
        maxHp: runStats.maxHp,
        invuln: 0,
        aimAngle: 0,
        moveAngle: 0,
        weaponId: "blaster",
        weaponTier: 1,
        bob: 0
      };
      aliens = [];
      bullets = [];
      beams = [];
      bolts = [];
      pickups = [];
      particles = [];
      splats = [];
      shockwaves = [];
      muzzleFlashes = [];
      floatTexts = [];
      craters = buildCraters();
      elapsed = 0;
      spawnTimer = 0.35;
      fireCooldown = 0.15;
      score = 0;
      kills = 0;
      maxWeaponTier = 1;
      weaponPickups = 0;
      gemsCollected = 0;
      lastSoundAt = 0;
      over = false;

      const def = getDefaultJoyCenter();
      joy = {
        active: false,
        cx: def.x,
        cy: def.y,
        outerR: def.outerR,
        knobR: def.knobR,
        dx: 0,
        dy: 0,
        kx: def.x,
        ky: def.y
      };

      // Spawn a few initial scouts on screen edges so action starts immediately
      spawnWave(3);
      api.setScore(0);
    }

    function getThreatMultiplier(t) {
      // Exponential escalation curve: mild 0..20s, intense 25..55s, overwhelming 60s+
      return Math.pow(1.036, Math.max(0, t));
    }

    function getSpawnInterval(t) {
      return Math.max(0.14, 1.05 * Math.pow(0.971, t));
    }

    function pickAlienType(t) {
      const roll = Math.random();
      if (t < 12) return "scout";
      if (t < 25) return roll < 0.72 ? "scout" : "sprinter";
      if (t < 45) {
        if (roll < 0.44) return "scout";
        if (roll < 0.72) return "sprinter";
        if (roll < 0.90) return "mite";
        return "brute";
      }
      if (roll < 0.28) return "scout";
      if (roll < 0.58) return "sprinter";
      if (roll < 0.82) return "mite";
      return "brute";
    }

    function spawnAlien(typeKey, angleOverride, distOverride) {
      if (aliens.length >= MAX_ALIENS) return;
      const spec = ALIEN_TYPES[typeKey] || ALIEN_TYPES.scout;
      const threat = getThreatMultiplier(elapsed);
      const ang = angleOverride !== undefined ? angleOverride : Math.random() * Math.PI * 2;
      const viewRad = Math.hypot(w * 0.5, h * 0.5) + 46;
      const dist = distOverride !== undefined ? distOverride : viewRad + Math.random() * 65;

      const ax = Math.max(spec.r + 10, Math.min(WORLD_SIZE - spec.r - 10, player.x + Math.cos(ang) * dist));
      const ay = Math.max(spec.r + 10, Math.min(WORLD_SIZE - spec.r - 10, player.y + Math.sin(ang) * dist));

      const hpScale = 1 + Math.pow(elapsed / 42, 1.75);
      const speedScale = Math.min(2.15, 1 + elapsed * 0.012);

      aliens.push({
        type: typeKey,
        x: ax,
        y: ay,
        vx: 0,
        vy: 0,
        r: spec.r,
        hp: spec.hp * hpScale,
        maxHp: spec.hp * hpScale,
        speed: spec.speed * speedScale * (0.94 + Math.random() * 0.14),
        pts: Math.round(spec.pts * Math.min(4, 1 + threat * 0.12)),
        color: spec.color,
        rim: spec.rim,
        eye: spec.eye,
        hitFlash: 0,
        wobble: Math.random() * Math.PI * 2
      });
    }

    function spawnWave(forcedCount) {
      const threat = getThreatMultiplier(elapsed);
      const count =
        forcedCount !== undefined
          ? forcedCount
          : Math.min(8, 1 + Math.floor(threat * 0.55 + (elapsed > 50 ? 2 : 0)));
      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const typeKey = pickAlienType(elapsed);
        if (typeKey === "mite") {
          const clusterAng = baseAngle + (Math.random() - 0.5) * 0.6;
          for (let m = 0; m < 2; m++) {
            spawnAlien("mite", clusterAng + (m - 0.5) * 0.16);
          }
        } else {
          spawnAlien(typeKey, baseAngle + i * ((Math.PI * 2) / Math.max(1, count)));
        }
      }
    }

    function addFloatText(x, y, text, color) {
      floatTexts.push({ x, y, text, color: color || "#f8fafc", life: 0.95, maxLife: 0.95 });
    }

    function emitBurst(x, y, color, count, maxSpd) {
      const cap = maxSpd || 130;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 30 + Math.random() * cap;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 2.5,
          color,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6
        });
      }
    }

    function maybePlaySound(fnName, minGap) {
      const gap = minGap || 0.08;
      if (elapsed - lastSoundAt < gap) return;
      lastSoundAt = elapsed;
      if (api.sound && typeof api.sound[fnName] === "function") {
        api.sound[fnName]();
      }
    }

    function maybeDropLoot(alien) {
      // Early guaranteed drops at kill 3 and kill 8 so players quickly test random weapons
      const isMilestoneKill = kills === 3 || kills === 8;
      const dropChance = alien.type === "brute" ? 0.38 : 0.14;
      if (isMilestoneKill || Math.random() < dropChance) {
        const favorCurrent = player.weaponId !== "blaster" && Math.random() < 0.34;
        const weaponId = favorCurrent
          ? player.weaponId
          : DROP_WEAPON_IDS[Math.floor(Math.random() * DROP_WEAPON_IDS.length)];
        const spec = WEAPONS[weaponId];
        pickups.push({
          kind: "weapon",
          weaponId,
          x: alien.x,
          y: alien.y,
          r: 13,
          color: spec.color,
          icon: spec.icon,
          label: spec.short,
          ttl: 18,
          pulse: 0
        });
        return;
      }

      if (player.hp < player.maxHp && Math.random() < 0.08) {
        pickups.push({
          kind: "heal",
          x: alien.x,
          y: alien.y,
          r: 11,
          color: "#22c55e",
          icon: "🛡️",
          label: "+1 Shield",
          ttl: 16,
          pulse: 0
        });
        return;
      }

      if (Math.random() < 0.72) {
        pickups.push({
          kind: "gem",
          x: alien.x,
          y: alien.y,
          r: 7,
          color: "#38bdf8",
          pts: 15,
          ttl: 16,
          pulse: 0
        });
      }
    }

    function damageAlien(alien, dmg) {
      alien.hp -= dmg;
      alien.hitFlash = 0.09;
      if (alien.hp <= 0 && !alien.dead) {
        alien.dead = true;
        kills += 1;
        score += alien.pts;
        api.setScore(score);
        emitBurst(alien.x, alien.y, alien.color, alien.type === "brute" ? 14 : 8, 145);
        splats.push({ x: alien.x, y: alien.y, r: alien.r * 1.1, color: alien.color, life: 4.5, maxLife: 4.5 });
        if (splats.length > 42) splats.shift();
        if (alien.type === "brute") {
          shockwaves.push({ x: alien.x, y: alien.y, maxR: 54, color: "#c084fc", life: 0.28, maxLife: 0.28 });
        }
        maybeDropLoot(alien);
        maybePlaySound("playHit", 0.09);
      }
    }

    function findNearestAlien(px, py, maxRange) {
      let best = null;
      let bestDistSq = maxRange * maxRange;
      for (let i = 0; i < aliens.length; i++) {
        const a = aliens[i];
        if (a.dead) continue;
        const dx = a.x - px;
        const dy = a.y - py;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = a;
        }
      }
      return best;
    }

    function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
      const abx = bx - ax;
      const aby = by - ay;
      const lenSq = abx * abx + aby * aby || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = px - cx;
      const dy = py - cy;
      return dx * dx + dy * dy;
    }

    function fireAutoWeapon() {
      const spec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      const tier = player.weaponTier;
      const tierBonusDmg = (1 + (tier - 1) * 0.35) * runStats.damageMult;
      const target = findNearestAlien(player.x, player.y, spec.range + tier * 20);
      if (!target) return false;

      const aim = Math.atan2(target.y - player.y, target.x - player.x);
      player.aimAngle = aim;
      muzzleFlashes.push({
        x: player.x + Math.cos(aim) * (player.r + 12),
        y: player.y + Math.sin(aim) * (player.r + 12),
        color: spec.color,
        r: spec.kind === "plasma" ? 14 : 9,
        life: 0.08,
        maxLife: 0.08
      });
      const dmg = spec.damage * tierBonusDmg;

      if (spec.kind === "projectile" || spec.kind === "plasma") {
        const extra = spec.kind === "plasma" ? Math.floor((tier - 1) / 2) : Math.floor((tier - 1) / 1);
        const baseCount = spec.count || 1;
        const baseSpread = spec.spread || 0;
        const total = baseCount + (spec.id === "rapid-blaster" ? Math.min(2, extra) : extra);
        const spreadArc = baseSpread + (total > 1 && baseSpread === 0 ? 0.18 : 0);
        for (let i = 0; i < total; i++) {
          const offset = total === 1 ? 0 : ((i / (total - 1)) - 0.5) * spreadArc;
          const jitter = spec.id === "rapid-blaster" ? (Math.random() - 0.5) * 0.1 : 0;
          const ang = aim + offset + jitter;
          bullets.push({
            x: player.x + Math.cos(ang) * (player.r + 4),
            y: player.y + Math.sin(ang) * (player.r + 4),
            vx: Math.cos(ang) * (spec.speed || 420),
            vy: Math.sin(ang) * (spec.speed || 420),
            r: spec.kind === "plasma" ? 9 + tier : 4.2,
            color: spec.color,
            dmg,
            life: (spec.range || 320) / (spec.speed || 420) + 0.15,
            aoeRadius: spec.kind === "plasma" ? (spec.aoeRadius || 68) + tier * 12 : 0
          });
        }
      } else if (spec.kind === "beam") {
        const beamCount = spec.beams + (tier >= 3 ? 1 : 0);
        const perpX = -Math.sin(aim);
        const perpY = Math.cos(aim);
        const beamLen = spec.range + tier * 25;
        for (let b = 0; b < beamCount; b++) {
          const lat = beamCount === 1 ? 0 : (b - (beamCount - 1) * 0.5) * (spec.beamOffset || 11);
          const sx = player.x + perpX * lat + Math.cos(aim) * (player.r + 2);
          const sy = player.y + perpY * lat + Math.sin(aim) * (player.r + 2);
          const ex = sx + Math.cos(aim) * beamLen;
          const ey = sy + Math.sin(aim) * beamLen;
          beams.push({ x1: sx, y1: sy, x2: ex, y2: ey, color: spec.color, width: spec.beamWidth + tier, life: 0.14, maxLife: 0.14 });
          for (let i = 0; i < aliens.length; i++) {
            const a = aliens[i];
            if (a.dead) continue;
            const hitR = a.r + spec.beamWidth * 0.7;
            if (pointToSegmentDistSq(a.x, a.y, sx, sy, ex, ey) <= hitR * hitR) {
              damageAlien(a, dmg);
            }
          }
        }
      } else if (spec.kind === "lightning") {
        const maxChains = spec.chains + (tier - 1) * 2;
        const hitSet = new Set();
        let prevX = player.x + Math.cos(aim) * (player.r + 2);
        let prevY = player.y + Math.sin(aim) * (player.r + 2);
        let cur = target;
        let chainDmg = dmg;
        for (let c = 0; c < maxChains && cur; c++) {
          hitSet.add(cur);
          bolts.push({
            x1: prevX,
            y1: prevY,
            x2: cur.x,
            y2: cur.y,
            color: spec.color,
            life: 0.16,
            maxLife: 0.16
          });
          damageAlien(cur, chainDmg);
          prevX = cur.x;
          prevY = cur.y;
          chainDmg *= 0.85;

          let next = null;
          let nextDistSq = spec.chainRange * spec.chainRange;
          for (let j = 0; j < aliens.length; j++) {
            const cand = aliens[j];
            if (cand.dead || hitSet.has(cand)) continue;
            const dSq = (cand.x - prevX) ** 2 + (cand.y - prevY) ** 2;
            if (dSq < nextDistSq) {
              nextDistSq = dSq;
              next = cand;
            }
          }
          cur = next;
        }
      }

      maybePlaySound("playLaser", 0.08);
      return true;
    }

    function applyWeaponPickup(weaponId) {
      const spec = WEAPONS[weaponId];
      if (!spec) return;
      weaponPickups += 1;
      if (player.weaponId === weaponId) {
        player.weaponTier = Math.min(5, player.weaponTier + 1);
        maxWeaponTier = Math.max(maxWeaponTier, player.weaponTier);
        addFloatText(player.x, player.y - 26, `⬆️ ${spec.short} Lv.${player.weaponTier}!`, spec.color);
        score += 35;
        if (api.sound && api.sound.playCorrect) api.sound.playCorrect();
      } else {
        const wasHigh = player.weaponTier > 1;
        player.weaponId = weaponId;
        player.weaponTier = 1;
        addFloatText(
          player.x,
          player.y - 26,
          `🔄 ${spec.name} (Lv.1${wasHigh ? " Reset" : ""})`,
          wasHigh ? "#fbbf24" : spec.color
        );
        score += 20;
        if (api.sound && (wasHigh ? api.sound.click : api.sound.playCorrect)) {
          (wasHigh ? api.sound.click : api.sound.playCorrect)();
        }
      }
      api.setScore(score);
    }

    function getJoystickVector() {
      let vx = 0;
      let vy = 0;
      if (keys.left) vx -= 1;
      if (keys.right) vx += 1;
      if (keys.up) vy -= 1;
      if (keys.down) vy += 1;
      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy) || 1;
        return { x: vx / len, y: vy / len };
      }
      if (joy && joy.active && (joy.dx !== 0 || joy.dy !== 0)) {
        return { x: joy.dx, y: joy.dy };
      }
      return { x: 0, y: 0 };
    }

    function updateJoyPointer(px, py) {
      const dx = px - joy.cx;
      const dy = py - joy.cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        joy.dx = 0;
        joy.dy = 0;
        joy.kx = joy.cx;
        joy.ky = joy.cy;
        return;
      }
      const clamped = Math.min(joy.outerR, dist);
      const strength = clamped / joy.outerR;
      const nx = dx / dist;
      const ny = dy / dist;
      joy.dx = nx * strength;
      joy.dy = ny * strength;
      joy.kx = joy.cx + nx * clamped;
      joy.ky = joy.cy + ny * clamped;
    }

    function onPointerDown(x, y) {
      const def = getDefaultJoyCenter();
      const distToDef = Math.hypot(x - def.x, y - def.y);
      if (distToDef <= def.outerR * 1.85) {
        joy.cx = def.x;
        joy.cy = def.y;
      } else {
        joy.cx = Math.max(def.outerR + 8, Math.min(w - def.outerR - 8, x));
        joy.cy = Math.max(def.outerR + 54, Math.min(h - def.outerR - 8, y));
      }
      joy.active = true;
      updateJoyPointer(x, y);
    }

    function onPointerMove(x, y) {
      if (!joy || !joy.active) return;
      updateJoyPointer(x, y);
    }

    function onPointerUp() {
      if (!joy) return;
      const def = getDefaultJoyCenter();
      joy.active = false;
      joy.cx = def.x;
      joy.cy = def.y;
      joy.kx = def.x;
      joy.ky = def.y;
      joy.dx = 0;
      joy.dy = 0;
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (joy && !joy.active) {
        const def = getDefaultJoyCenter();
        joy.cx = def.x;
        joy.cy = def.y;
        joy.kx = def.x;
        joy.ky = def.y;
      }
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
      if (key === "ArrowUp" || key === "w" || key === "W") keys.up = true;
      if (key === "ArrowDown" || key === "s" || key === "S") keys.down = true;
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
      if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
      if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
    }

    function update(dt) {
      if (over) return;
      elapsed += dt;
      player.invuln = Math.max(0, player.invuln - dt);

      // 1. Move player via single-thumb joystick or keyboard
      const moveVec = getJoystickVector();
      if (moveVec.x !== 0 || moveVec.y !== 0) {
        player.x += moveVec.x * runStats.moveSpeed * dt;
        player.y += moveVec.y * runStats.moveSpeed * dt;
        player.moveAngle = Math.atan2(moveVec.y, moveVec.x);
        player.bob += dt * 13;
      }
      player.x = Math.max(player.r + 12, Math.min(WORLD_SIZE - player.r - 12, player.x));
      player.y = Math.max(player.r + 12, Math.min(WORLD_SIZE - player.r - 12, player.y));

      // 2. Exponential alien wave spawning
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnWave();
        spawnTimer = getSpawnInterval(elapsed);
      }

      // 3. Auto-fire active weapon at nearest target
      const activeSpec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      fireCooldown -= dt;
      if (fireCooldown <= 0) {
        const tierSpeedBoost = 1 + (player.weaponTier - 1) * 0.1;
        const fired = fireAutoWeapon();
        fireCooldown = fired
          ? activeSpec.fireRate / (tierSpeedBoost * runStats.fireRateMult)
          : 0.08;
      }

      // 4. Update projectiles & plasma AoE
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;

        let consumed = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_SIZE || b.y > WORLD_SIZE;
        if (!consumed) {
          for (let j = 0; j < aliens.length; j++) {
            const a = aliens[j];
            if (a.dead) continue;
            const hitR = a.r + b.r;
            if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= hitR * hitR) {
              if (b.aoeRadius > 0) {
                emitBurst(b.x, b.y, b.color, 12, 185);
                shockwaves.push({ x: b.x, y: b.y, maxR: b.aoeRadius, color: b.color, life: 0.26, maxLife: 0.26 });
                for (let k = 0; k < aliens.length; k++) {
                  const other = aliens[k];
                  if (other.dead) continue;
                  const rSq = (b.aoeRadius + other.r) ** 2;
                  if ((other.x - b.x) ** 2 + (other.y - b.y) ** 2 <= rSq) {
                    damageAlien(other, b.dmg);
                  }
                }
              } else {
                damageAlien(a, b.dmg);
              }
              consumed = true;
              break;
            }
          }
        }
        if (consumed) bullets.splice(i, 1);
      }

      // 5. Update aliens homing + soft separation + player collision
      for (let i = aliens.length - 1; i >= 0; i--) {
        const a = aliens[i];
        if (a.dead) {
          aliens.splice(i, 1);
          continue;
        }
        a.hitFlash = Math.max(0, a.hitFlash - dt);
        a.wobble += dt * 7;

        const dx = player.x - a.x;
        const dy = player.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        a.vx = (dx / dist) * a.speed;
        a.vy = (dy / dist) * a.speed;

        // Soft separation from a couple neighbors so hordes spread out cleanly
        for (let j = Math.max(0, i - 6); j < i; j++) {
          const other = aliens[j];
          const sx = a.x - other.x;
          const sy = a.y - other.y;
          const minSep = a.r + other.r + 2;
          const dSq = sx * sx + sy * sy;
          if (dSq > 0.01 && dSq < minSep * minSep) {
            const d = Math.sqrt(dSq);
            const push = ((minSep - d) / minSep) * 70;
            a.vx += (sx / d) * push;
            a.vy += (sy / d) * push;
          }
        }

        a.x = Math.max(a.r + 8, Math.min(WORLD_SIZE - a.r - 8, a.x + a.vx * dt));
        a.y = Math.max(a.r + 8, Math.min(WORLD_SIZE - a.r - 8, a.y + a.vy * dt));

        // Player contact check
        const hitDist = a.r + player.r - 3;
        if (dist < hitDist && player.invuln <= 0) {
          player.hp -= 1;
          player.invuln = 0.7;
          emitBurst(player.x, player.y, "#ef4444", 12, 160);
          addFloatText(player.x, player.y - 24, "-1 Shield!", "#fca5a5");
          if (api.sound && api.sound.playWrong) api.sound.playWrong();

          // Knock back nearby aliens slightly so player has breathing room
          for (let k = 0; k < aliens.length; k++) {
            const near = aliens[k];
            const ndx = near.x - player.x;
            const ndy = near.y - player.y;
            const nd = Math.hypot(ndx, ndy) || 1;
            if (nd < 95) {
              near.x += (ndx / nd) * 32;
              near.y += (ndy / nd) * 32;
            }
          }

          if (player.hp <= 0) {
            over = true;
            api.endRun(
              score,
              `Survived ${Math.floor(elapsed)}s • ${kills} Aliens • ${getThreatMultiplier(elapsed).toFixed(1)}x Swarm`
            );
            return;
          }
        }
      }

      // 6. Update pickups (weapon drops, gems, shield orbs) with magnetic pull
      for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.ttl -= dt;
        p.pulse += dt * 5;
        if (p.ttl <= 0) {
          pickups.splice(i, 1);
          continue;
        }
        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const allowMagnet = p.kind !== "weapon" || p.weaponId === player.weaponId;
        if (allowMagnet && dist < runStats.pickupRadius) {
          const pull = 280 * dt;
          p.x += (dx / dist) * pull;
          p.y += (dy / dist) * pull;
        }
        if (dist < player.r + p.r + 4) {
          if (p.kind === "weapon") {
            applyWeaponPickup(p.weaponId);
          } else if (p.kind === "heal") {
            player.hp = Math.min(player.maxHp, player.hp + 1);
            addFloatText(player.x, player.y - 22, "+1 Shield!", "#86efac");
            if (api.sound && api.sound.playCorrect) api.sound.playCorrect();
          } else {
            gemsCollected += 1;
            score += p.pts || 15;
            api.setScore(score);
          }
          pickups.splice(i, 1);
        }
      }

      // 7. Decay beams, lightning bolts, particles, shockwaves, splats, flashes & floating labels
      for (let i = beams.length - 1; i >= 0; i--) {
        beams[i].life -= dt;
        if (beams[i].life <= 0) beams.splice(i, 1);
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        bolts[i].life -= dt;
        if (bolts[i].life <= 0) bolts.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = splats.length - 1; i >= 0; i--) {
        splats[i].life -= dt;
        if (splats[i].life <= 0) splats.splice(i, 1);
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
    }

    function drawAlien(c, a) {
      c.save();
      c.translate(a.x, a.y);

      // Soft ground shadow
      c.fillStyle = "rgba(2, 6, 23, 0.52)";
      c.beginPath();
      c.ellipse(0, a.r * 0.85, a.r * 0.92, a.r * 0.36, 0, 0, Math.PI * 2);
      c.fill();

      const pair = ALIEN_STAMPS && ALIEN_STAMPS[a.type];
      const frameIdx = Math.floor(a.wobble * 0.9) % 2;
      const stamp = pair && pair[frameIdx];

      if (stamp && stamp.complete && stamp.naturalWidth > 0 && a.hitFlash <= 0) {
        const sSize = a.r * 2.55;
        const bobScale = 1 + Math.sin(a.wobble) * 0.05;
        c.scale(1, bobScale);
        c.drawImage(stamp, -sSize * 0.5, -sSize * 0.5, sSize, sSize);
      } else {
        const scaleY = 1 + Math.sin(a.wobble) * 0.08;
        c.scale(1, scaleY);
        c.fillStyle = a.hitFlash > 0 ? "#ffffff" : a.color;
        c.strokeStyle = a.rim;
        c.lineWidth = 2;
        c.beginPath();
        if (a.type === "sprinter") {
          c.moveTo(0, -a.r);
          c.lineTo(a.r * 0.92, a.r * 0.85);
          c.lineTo(0, a.r * 0.45);
          c.lineTo(-a.r * 0.92, a.r * 0.85);
          c.closePath();
        } else {
          c.arc(0, 0, a.r, 0, Math.PI * 2);
        }
        c.fill();
        c.stroke();

        c.fillStyle = a.eye;
        const eyeY = a.type === "sprinter" ? 1 : -2;
        const eyeR = Math.max(2, a.r * 0.22);
        c.beginPath();
        c.arc(-a.r * 0.34, eyeY, eyeR, 0, Math.PI * 2);
        c.arc(a.r * 0.34, eyeY, eyeR, 0, Math.PI * 2);
        c.fill();
      }

      if (a.type === "brute" && a.hp < a.maxHp) {
        const bw = a.r * 1.9;
        c.fillStyle = "rgba(15, 23, 42, 0.85)";
        c.fillRect(-bw * 0.5, -a.r - 12, bw, 5);
        c.fillStyle = "#e879f9";
        c.fillRect(-bw * 0.5 + 1, -a.r - 11, (bw - 2) * Math.max(0, a.hp / a.maxHp), 3);
      }

      c.restore();
    }

    function draw(c) {
      api.drawStarfield(c, w, h, stars, elapsed * 12);

      const camX = player.x - w * 0.5;
      const camY = player.y - h * 0.5;

      c.save();
      c.translate(-camX, -camY);

      // Textured outpost deck plates, panel rivets & shaded craters
      const gridStep = 80;
      const startX = Math.max(0, Math.floor(camX / gridStep) * gridStep);
      const endX = Math.min(WORLD_SIZE, camX + w + gridStep);
      const startY = Math.max(0, Math.floor(camY / gridStep) * gridStep);
      const endY = Math.min(WORLD_SIZE, camY + h + gridStep);

      c.fillStyle = "rgba(15, 23, 42, 0.52)";
      c.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

      c.strokeStyle = "rgba(56, 189, 248, 0.14)";
      c.lineWidth = 1;
      c.beginPath();
      for (let gx = startX; gx <= endX; gx += gridStep) {
        c.moveTo(gx, Math.max(0, camY));
        c.lineTo(gx, Math.min(WORLD_SIZE, camY + h));
      }
      for (let gy = startY; gy <= endY; gy += gridStep) {
        c.moveTo(Math.max(0, camX), gy);
        c.lineTo(Math.min(WORLD_SIZE, camX + w), gy);
      }
      c.stroke();

      c.fillStyle = "rgba(148, 163, 184, 0.22)";
      for (let gx = startX; gx <= endX; gx += gridStep) {
        for (let gy = startY; gy <= endY; gy += gridStep) {
          c.fillRect(gx + 3, gy + 3, 2, 2);
        }
      }

      for (let i = 0; i < craters.length; i++) {
        const cr = craters[i];
        const cg = c.createRadialGradient(cr.x - cr.r * 0.2, cr.y - cr.r * 0.2, cr.r * 0.2, cr.x, cr.y, cr.r);
        cg.addColorStop(0, "rgba(15, 23, 42, 0.72)");
        cg.addColorStop(0.75, "rgba(30, 41, 59, 0.52)");
        cg.addColorStop(1, "rgba(148, 163, 184, 0.18)");
        c.fillStyle = cg;
        c.strokeStyle = "rgba(148, 163, 184, 0.16)";
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }

      // Ground alien slime splats
      for (let i = 0; i < splats.length; i++) {
        const sp = splats[i];
        c.save();
        c.globalAlpha = Math.max(0, Math.min(0.32, (sp.life / sp.maxLife) * 0.32));
        c.fillStyle = sp.color;
        c.beginPath();
        c.ellipse(sp.x, sp.y, sp.r, sp.r * 0.65, 0.3, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      // Glowing laser perimeter hazard wall
      c.strokeStyle = "rgba(248, 113, 113, 0.78)";
      c.lineWidth = 6;
      c.strokeRect(4, 4, WORLD_SIZE - 8, WORLD_SIZE - 8);
      c.strokeStyle = "rgba(254, 202, 202, 0.45)";
      c.lineWidth = 2;
      c.strokeRect(10, 10, WORLD_SIZE - 20, WORLD_SIZE - 20);

      // Pickups
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        const bob = Math.sin(p.pulse) * 2.5;
        c.save();
        c.translate(p.x, p.y + bob);
        if (p.kind === "gem") {
          const gg = c.createRadialGradient(-2, -2, 1, 0, 0, p.r * 1.4);
          gg.addColorStop(0, "#ffffff");
          gg.addColorStop(0.5, p.color);
          gg.addColorStop(1, "rgba(56, 189, 248, 0.15)");
          c.fillStyle = gg;
          c.beginPath();
          c.moveTo(0, -p.r);
          c.lineTo(p.r * 0.85, 0);
          c.lineTo(0, p.r);
          c.lineTo(-p.r * 0.85, 0);
          c.closePath();
          c.fill();
        } else {
          const isUpgrade = p.kind === "weapon" && p.weaponId === player.weaponId;
          c.fillStyle = "rgba(15, 23, 42, 0.92)";
          c.strokeStyle = isUpgrade ? "#4ade80" : p.color;
          c.lineWidth = isUpgrade ? 3 : 2.5;
          c.beginPath();
          c.arc(0, 0, p.r + 1, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.font = "14px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(p.icon, 0, 1);

          c.fillStyle = isUpgrade ? "#4ade80" : p.kind === "weapon" ? "#fbbf24" : "#f8fafc";
          c.font = "bold 10px system-ui, sans-serif";
          const tag = p.kind === "weapon" ? `${isUpgrade ? "⬆️ " : "🔄 "}${p.label}` : p.label;
          c.fillText(tag, 0, p.r + 11);
        }
        c.restore();
      }

      // Aliens
      for (let i = 0; i < aliens.length; i++) {
        drawAlien(c, aliens[i]);
      }

      // Additive glow pass for lasers, Tesla arcs, plasma cores, muzzle flashes & shockwaves
      c.save();
      c.globalCompositeOperation = "lighter";

      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        c.globalAlpha = Math.max(0, b.life / b.maxLife);
        c.strokeStyle = b.color;
        c.lineWidth = b.width * 1.45;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(b.x1, b.y1);
        c.lineTo(b.x2, b.y2);
        c.stroke();
        c.strokeStyle = "#ffffff";
        c.lineWidth = Math.max(1.8, b.width * 0.42);
        c.stroke();
      }

      for (let i = 0; i < bolts.length; i++) {
        const lt = bolts[i];
        c.globalAlpha = Math.max(0, lt.life / lt.maxLife);
        c.strokeStyle = lt.color;
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(lt.x1, lt.y1);
        const mx = (lt.x1 + lt.x2) * 0.5 + (Math.random() - 0.5) * 18;
        const my = (lt.y1 + lt.y2) * 0.5 + (Math.random() - 0.5) * 18;
        c.lineTo(mx, my);
        c.lineTo(lt.x2, lt.y2);
        c.stroke();
        c.strokeStyle = "#e0f2fe";
        c.lineWidth = 1.6;
        c.stroke();
      }

      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        c.globalAlpha = 0.85;
        const bg = c.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.1);
        bg.addColorStop(0, "#ffffff");
        bg.addColorStop(0.45, b.color);
        bg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = bg;
        c.beginPath();
        c.arc(b.x, b.y, b.r * 2.1, 0, Math.PI * 2);
        c.fill();
      }

      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const prog = 1 - Math.max(0, sw.life / sw.maxLife);
        c.globalAlpha = Math.max(0, 1 - prog);
        c.strokeStyle = sw.color;
        c.lineWidth = 4 * (1 - prog * 0.6);
        c.beginPath();
        c.arc(sw.x, sw.y, Math.max(4, sw.maxR * prog), 0, Math.PI * 2);
        c.stroke();
      }

      for (let i = 0; i < muzzleFlashes.length; i++) {
        const mf = muzzleFlashes[i];
        c.globalAlpha = Math.max(0, mf.life / mf.maxLife);
        const mg = c.createRadialGradient(mf.x, mf.y, 1, mf.x, mf.y, mf.r * 1.6);
        mg.addColorStop(0, "#ffffff");
        mg.addColorStop(0.5, mf.color);
        mg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = mg;
        c.beginPath();
        c.arc(mf.x, mf.y, mf.r * 1.6, 0, Math.PI * 2);
        c.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        c.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      c.globalAlpha = 1;

      // Player character (equipped Math Galaxy pet) + auto-aim gun barrel
      const activeSpec = WEAPONS[player.weaponId] || WEAPONS.blaster;
      if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
        c.save();
        c.translate(player.x, player.y);

        // Gun turret arm pointing toward auto-target
        c.save();
        c.rotate(player.aimAngle);
        c.fillStyle = "#334155";
        c.strokeStyle = activeSpec.color;
        c.lineWidth = 2;
        c.fillRect(8, -4, 19, 8);
        c.strokeRect(8, -4, 19, 8);
        c.restore();

        // Hero ring aura
        c.fillStyle = "rgba(15, 23, 42, 0.72)";
        c.strokeStyle = activeSpec.color;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(0, 0, player.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Equipped character sprite (or bright space-pilot fallback)
        const petImg = api.getSprite("pet");
        const bobY = Math.sin(player.bob) * 1.5;
        if (petImg && petImg.complete && petImg.naturalWidth > 0) {
          c.drawImage(petImg, -17, -17 + bobY, 34, 34);
        } else {
          c.fillStyle = "#38bdf8";
          c.beginPath();
          c.arc(0, bobY, 12, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#0f172a";
          c.beginPath();
          c.arc(-4, -2 + bobY, 2.2, 0, Math.PI * 2);
          c.arc(4, -2 + bobY, 2.2, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      // Floating pickup / damage feedback text
      for (let i = 0; i < floatTexts.length; i++) {
        const ft = floatTexts[i];
        c.save();
        c.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        c.fillStyle = ft.color;
        c.font = "bold 12px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(ft.text, ft.x, ft.y);
        c.restore();
      }

      c.restore();

      // Screen-space Top HUD
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.78)";
      c.beginPath();
      c.roundRect(12, 12, Math.min(220, w * 0.56), 44, 11);
      c.fill();

      c.fillStyle = "#f8fafc";
      c.font = "bold 12px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const shields = "🛡️".repeat(Math.max(0, player.hp)) || "💥";
      c.fillText(shields, 22, 26);
      c.fillStyle = activeSpec.color;
      c.font = "bold 11px system-ui, sans-serif";
      c.fillText(`${activeSpec.icon} ${activeSpec.short} Lv.${player.weaponTier}`, 22, 44);

      // Top-right timer + threat pill
      const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
      const secs = String(Math.floor(elapsed % 60)).padStart(2, "0");
      const threatVal = getThreatMultiplier(elapsed).toFixed(1);
      const rw = Math.min(138, w * 0.36);
      c.fillStyle = "rgba(15, 23, 42, 0.78)";
      c.beginPath();
      c.roundRect(w - rw - 12, 12, rw, 44, 11);
      c.fill();
      c.textAlign = "right";
      c.fillStyle = elapsed >= 60 ? "#f87171" : "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.fillText(`⏱️ ${mins}:${secs}`, w - 22, 26);
      c.fillStyle = "#94a3b8";
      c.font = "bold 11px system-ui, sans-serif";
      c.fillText(`⚡${threatVal}x • 💀${kills}`, w - 22, 44);
      c.restore();

      // Single-thumb 360° Joystick control pad (same tactile circle pattern as Pet Racer)
      if (joy) {
        c.save();
        c.fillStyle = joy.active ? "rgba(56, 189, 248, 0.16)" : "rgba(15, 23, 42, 0.52)";
        c.strokeStyle = joy.active ? "rgba(56, 189, 248, 0.75)" : "rgba(148, 163, 184, 0.45)";
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(joy.cx, joy.cy, joy.outerR, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        c.fillStyle = joy.active ? "rgba(56, 189, 248, 0.85)" : "rgba(226, 232, 240, 0.55)";
        c.beginPath();
        c.arc(joy.kx, joy.ky, joy.knobR, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    function getTestState() {
      return {
        playerX: player ? player.x : 0,
        playerY: player ? player.y : 0,
        hp: player ? player.hp : 0,
        weaponId: player ? player.weaponId : "blaster",
        weaponTier: player ? player.weaponTier : 1,
        elapsed,
        kills,
        score,
        alienCount: aliens.length,
        pickupCount: pickups.length,
        threatMultiplier: getThreatMultiplier(elapsed),
        spawnInterval: getSpawnInterval(elapsed),
        getRunSummary: {
          score,
          kills,
          elapsed,
          maxWeaponTier,
          weaponPickups,
          gemsCollected
        }
      };
    }

    return {
      init,
      update,
      draw,
      onResize,
      onKeyDown,
      onKeyUp,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      getTestState,
      _testDropWeapon: applyWeaponPickup
    };
  }
});
