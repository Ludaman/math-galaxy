// Custom SVG generators for 15 Spaceships (+ Weapons), 15 Space Pets (+ Animations), and Mystery Eggs

window.SVGRenderer = (function () {
  let fillGradUid = 0;

  function findById(list, id) {
    return list.find((item) => item.id === id) || list[0];
  }

  function resolveGradientFill(item, fallbackColor, defsOut, prefix) {
    if (item && Array.isArray(item.gradient) && item.gradient.length >= 2) {
      const gradId = `${prefix}_${++fillGradUid}`;
      const stops = item.gradient
        .map((c, idx) => {
          const pct = Math.round((idx / (item.gradient.length - 1)) * 100);
          return `<stop offset="${pct}%" stop-color="${c}"/>`;
        })
        .join("");
      defsOut.push(`<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">${stops}</linearGradient>`);
      return `url(#${gradId})`;
    }
    return fallbackColor;
  }

  function renderTrail(trail, x, y) {
    const c1 = trail.colors[0] || "#f97316";
    const c2 = trail.colors[1] || "#facc15";
    const c3 = trail.colors[2] || c1;
    const c4 = trail.colors[3] || c2;
    return `
      <g class="ship-flame">
        <path d="M ${x} ${y - 10} Q ${x - 36} ${y} ${x} ${y + 10} Z" fill="${c1}" opacity="0.92"/>
        <path d="M ${x} ${y - 6} Q ${x - 24} ${y} ${x} ${y + 6} Z" fill="${c2}" opacity="0.95"/>
        ${trail.colors.length > 2 ? `<circle cx="${x - 24}" cy="${y - 5}" r="3" fill="${c3}"/><circle cx="${x - 30}" cy="${y + 5}" r="2.5" fill="${c4}"/>` : ""}
      </g>
    `;
  }

  function renderShipWeapon(weaponId) {
    if (!weaponId || weaponId === "weapon-none") return "";
    const rewards = window.GAME_REWARDS;
    const wObj = (rewards && rewards.shipWeapons && rewards.shipWeapons.find((w) => w.id === weaponId)) || null;
    const style = (wObj && wObj.fxStyle) || "laser";
    const c1 = (wObj && wObj.color) || "#22d3ee";
    const c2 = (wObj && wObj.color2) || "#fde047";

    if (style === "laser") {
      const quadLines =
        wObj && wObj.count >= 4
          ? `<line class="weapon-beam" x1="138" y1="45" x2="188" y2="45" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/>
             <line class="weapon-beam" x1="138" y1="75" x2="188" y2="75" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/>`
          : "";
      return `
        <g class="ship-weapon">
          <rect x="116" y="31" width="24" height="5" rx="2" fill="#0f172a" stroke="${c1}" stroke-width="1.5"/>
          <rect x="116" y="84" width="24" height="5" rx="2" fill="#0f172a" stroke="${c1}" stroke-width="1.5"/>
          <circle cx="141" cy="33.5" r="3" fill="${c1}"/>
          <circle cx="141" cy="86.5" r="3" fill="${c1}"/>
          <line class="weapon-beam" x1="144" y1="33.5" x2="188" y2="33.5" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
          <line class="weapon-beam" x1="144" y1="86.5" x2="188" y2="86.5" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
          ${quadLines}
        </g>
      `;
    }

    if (style === "plasma") {
      return `
        <g class="ship-weapon">
          <rect x="150" y="54" width="18" height="12" rx="4" fill="#3b0764" stroke="${c1}" stroke-width="2"/>
          <circle cx="170" cy="60" r="6" fill="${c1}" stroke="#ffffff" stroke-width="1.5"/>
          <line class="weapon-beam" x1="176" y1="60" x2="190" y2="60" stroke="${c1}" stroke-width="6" stroke-linecap="round"/>
        </g>
      `;
    }

    if (style === "missile") {
      return `
        <g class="ship-weapon">
          <rect x="92" y="22" width="22" height="10" rx="3" fill="#334155" stroke="#fff" stroke-width="1.5"/>
          <polygon points="114,23 123,27 114,31" fill="${c1}"/>
          <rect x="92" y="88" width="22" height="10" rx="3" fill="#334155" stroke="#fff" stroke-width="1.5"/>
          <polygon points="114,89 123,93 114,97" fill="${c1}"/>
          <line class="weapon-beam" x1="125" y1="27" x2="186" y2="27" stroke="${c2}" stroke-width="3" stroke-dasharray="6 4"/>
          <line class="weapon-beam" x1="125" y1="93" x2="186" y2="93" stroke="${c2}" stroke-width="3" stroke-dasharray="6 4"/>
        </g>
      `;
    }

    if (style === "bomb") {
      return `
        <g class="ship-weapon">
          <rect x="128" y="48" width="22" height="24" rx="8" fill="#1e293b" stroke="${c1}" stroke-width="2"/>
          <circle cx="152" cy="60" r="9" fill="${c1}" stroke="${c2}" stroke-width="2"/>
          <circle cx="155" cy="57" r="3" fill="#ffffff" opacity="0.85"/>
          <circle class="weapon-beam" cx="176" cy="60" r="7" fill="${c2}" opacity="0.75"/>
        </g>
      `;
    }

    if (style === "missileBomb") {
      return `
        <g class="ship-weapon">
          <rect x="92" y="21" width="20" height="9" rx="3" fill="#334155" stroke="#fff" stroke-width="1.5"/>
          <polygon points="112,22 121,25.5 112,29" fill="${c1}"/>
          <rect x="92" y="90" width="20" height="9" rx="3" fill="#334155" stroke="#fff" stroke-width="1.5"/>
          <polygon points="112,91 121,94.5 112,98" fill="${c1}"/>
          <circle cx="164" cy="60" r="8" fill="${c2}" stroke="#fff" stroke-width="2"/>
          <line class="weapon-beam" x1="123" y1="25.5" x2="186" y2="25.5" stroke="${c1}" stroke-width="3" stroke-dasharray="5 4"/>
          <line class="weapon-beam" x1="173" y1="60" x2="190" y2="60" stroke="${c2}" stroke-width="4.5" stroke-linecap="round"/>
          <line class="weapon-beam" x1="123" y1="94.5" x2="186" y2="94.5" stroke="${c1}" stroke-width="3" stroke-dasharray="5 4"/>
        </g>
      `;
    }

    if (style === "laserBomb") {
      return `
        <g class="ship-weapon">
          <rect x="118" y="30" width="22" height="5" rx="2" fill="#0f172a" stroke="${c1}" stroke-width="1.5"/>
          <rect x="118" y="85" width="22" height="5" rx="2" fill="#0f172a" stroke="${c1}" stroke-width="1.5"/>
          <circle cx="162" cy="60" r="7.5" fill="${c2}" stroke="#ffffff" stroke-width="1.8"/>
          <line class="weapon-beam" x1="142" y1="32.5" x2="188" y2="32.5" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
          <line class="weapon-beam" x1="170" y1="60" x2="190" y2="60" stroke="${c2}" stroke-width="5" stroke-linecap="round"/>
          <line class="weapon-beam" x1="142" y1="87.5" x2="188" y2="87.5" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
        </g>
      `;
    }

    if (style === "electric") {
      return `
        <g class="ship-weapon">
          <path d="M 142 44 L 166 60 L 142 76" fill="none" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="168" cy="60" r="5" fill="${c2}" stroke="${c1}" stroke-width="2"/>
          <polyline class="weapon-beam" points="172,60 179,51 183,68 190,56" fill="none" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
        </g>
      `;
    }

    // tribeam / starburst / nova
    return `
      <g class="ship-weapon">
        <polygon points="146,44 170,54 146,60 170,66 146,76" fill="${c1}" stroke="#fff" stroke-width="1.6"/>
        <circle cx="172" cy="60" r="5.5" fill="${c2}" stroke="#ffffff" stroke-width="1.5"/>
        <g class="weapon-beam">
          <line x1="174" y1="53" x2="191" y2="44" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
          <line x1="176" y1="60" x2="192" y2="60" stroke="${c2}" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="174" y1="67" x2="191" y2="76" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
        </g>
      </g>
    `;
  }

  const EXTRA_SHIP_SPECS = {
    "bp-ship-pegasus":    { kind: "wing",    twin: true,  fin: "#fde047", dome: "#e0f2fe" },
    "bp-ship-serpent":    { kind: "serpent", twin: false, fin: "#c084fc", dome: "#67e8f9" },
    "bp-ship-chrono":     { kind: "ring",    twin: true,  fin: "#38bdf8", dome: "#fef08a" },
    "bp-ship-titanx":     { kind: "heavy",   twin: true,  fin: "#fb7185", dome: "#bae6fd" },
    "bp-ship-celestial":  { kind: "crown",   twin: true,  fin: "#fde047", dome: "#ffffff" },
    "shop-ship-viper":    { kind: "needle",  twin: false, fin: "#22d3ee", dome: "#f0abfc" },
    "shop-ship-stingray": { kind: "manta",   twin: true,  fin: "#38bdf8", dome: "#e0f2fe" },
    "shop-ship-vortex":   { kind: "ring",    twin: false, fin: "#f472b6", dome: "#67e8f9" },
    "shop-ship-corvette": { kind: "cruiser", twin: true,  fin: "#fbbf24", dome: "#bae6fd" },
    "shop-ship-striker":  { kind: "forward", twin: true,  fin: "#f43f5e", dome: "#fde047" },
    "shop-ship-falcon":   { kind: "wing",    twin: false, fin: "#fb923c", dome: "#e0f2fe" },
    "shop-ship-trimaran": { kind: "tri",     twin: true,  fin: "#34d399", dome: "#fef08a" },
    "shop-ship-sub":      { kind: "sub",     twin: false, fin: "#22d3ee", dome: "#a7f3d0" },
    "shop-ship-bolt":     { kind: "needle",  twin: true,  fin: "#fde047", dome: "#ffffff" },
    "shop-ship-hammerhead":{ kind: "hammer", twin: true,  fin: "#fb923c", dome: "#bae6fd" },
    "shop-ship-crystal":  { kind: "gem",     twin: false, fin: "#e879f9", dome: "#ffffff" },
    "shop-ship-raptor":   { kind: "forward", twin: true,  fin: "#ef4444", dome: "#fde047" },
    "shop-ship-orion":    { kind: "heavy",   twin: true,  fin: "#38bdf8", dome: "#fef08a" },
    "shop-ship-cometwing":{ kind: "manta",   twin: true,  fin: "#34d399", dome: "#67e8f9" },
    "shop-ship-phoenixx": { kind: "wing",    twin: true,  fin: "#f97316", dome: "#fef08a" },
    "shop-ship-mothership":{ kind: "crown",  twin: true,  fin: "#a855f7", dome: "#67e8f9" }
  };

  function renderParametricShip(spec, p, s, a, trail) {
    const engineSvg = spec.twin
      ? `${renderTrail(trail, 36, 44)}${renderTrail(trail, 36, 76)}`
      : `${renderTrail(trail, 36, 60)}`;
    const fc = spec.fin || a;
    const dc = spec.dome || "#e0f2fe";
    switch (spec.kind) {
      case "manta":
        return `${engineSvg}
          <path d="M 38 60 C 48 16, 118 22, 174 60 C 118 98, 48 104, 38 60 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 64 42 Q 112 46 144 60 Q 112 74 64 78 Z" fill="${s}" opacity="0.85"/>
          <ellipse cx="132" cy="60" rx="18" ry="8" fill="${dc}" stroke="${fc}" stroke-width="2"/>`;
      case "ring":
        return `${engineSvg}
          <circle cx="102" cy="60" r="42" fill="none" stroke="${fc}" stroke-width="7"/>
          <ellipse cx="104" cy="60" rx="54" ry="18" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="122" cy="60" r="14" fill="${dc}" stroke="${s}" stroke-width="3"/>`;
      case "forward":
        return `${engineSvg}
          <polygon points="94,44 134,12 114,48" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <polygon points="94,76 134,108 114,72" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <polygon points="38,44 174,60 38,76 52,60" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <ellipse cx="124" cy="60" rx="16" ry="7" fill="${dc}"/>`;
      case "needle":
        return `${engineSvg}
          <polygon points="44,44 26,18 98,48" fill="${s}" stroke="#fff" stroke-width="2"/>
          <polygon points="44,76 26,102 98,72" fill="${s}" stroke="#fff" stroke-width="2"/>
          <polygon points="34,50 180,60 34,70 48,60" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="114,54 156,60 114,66" fill="${dc}"/>`;
      case "hammer":
        return `${engineSvg}
          <rect x="44" y="44" width="94" height="32" rx="10" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <rect x="134" y="24" width="28" height="72" rx="10" fill="${s}" stroke="${fc}" stroke-width="2.5"/>
          <circle cx="148" cy="40" r="6" fill="${dc}"/><circle cx="148" cy="80" r="6" fill="${dc}"/>`;
      case "sub":
        return `${engineSvg}
          <ellipse cx="104" cy="62" rx="60" ry="22" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 80 42 Q 104 20 128 42 Z" fill="${dc}" stroke="${fc}" stroke-width="2.2"/>
          <circle cx="78" cy="62" r="5" fill="${fc}"/><circle cx="104" cy="62" r="5" fill="${fc}"/><circle cx="130" cy="62" r="5" fill="${fc}"/>`;
      case "gem":
        return `${engineSvg}
          <polygon points="44,60 88,24 174,60 88,96" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="72,60 98,38 152,60 98,82" fill="${s}" opacity="0.75"/>
          <polygon points="110,50 144,60 110,70" fill="${dc}"/>`;
      case "tri":
        return `${engineSvg}
          <rect x="40" y="22" width="102" height="14" rx="7" fill="${s}" stroke="${fc}" stroke-width="2"/>
          <rect x="40" y="84" width="102" height="14" rx="7" fill="${s}" stroke="${fc}" stroke-width="2"/>
          <path d="M 38 44 L 172 60 L 38 76 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <ellipse cx="122" cy="60" rx="14" ry="8" fill="${dc}"/>`;
      case "serpent":
        return `${engineSvg}
          <path d="M 36 52 Q 70 30 104 56 Q 138 78 174 58 Q 140 94 102 72 Q 66 50 36 68 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="154" cy="56" r="5" fill="${dc}"/>`;
      case "heavy":
        return `${engineSvg}
          <rect x="40" y="34" width="104" height="52" rx="14" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="138,34 178,60 138,86" fill="${s}" stroke="#fff" stroke-width="2.4"/>
          <rect x="108" y="49" width="24" height="22" rx="6" fill="${dc}" stroke="${fc}" stroke-width="2"/>`;
      case "crown":
        return `${engineSvg}
          <path d="M 48 36 L 26 14 L 110 38 Z" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <path d="M 48 84 L 26 106 L 110 82 Z" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <path d="M 36 40 L 136 34 L 176 60 L 136 86 L 36 80 Z" fill="${p}" stroke="${fc}" stroke-width="2.8"/>
          <polygon points="116,47 156,60 116,73" fill="${dc}" stroke="${s}" stroke-width="2"/>`;
      default:
        // wing / cruiser
        return `${engineSvg}
          <path d="M 52 44 C 24 12, 92 14, 120 44 Z" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <path d="M 52 76 C 24 108, 92 106, 120 76 Z" fill="${fc}" stroke="#fff" stroke-width="2"/>
          <path d="M 40 42 Q 112 28 172 60 Q 112 92 40 78 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="122" cy="60" r="12" fill="${dc}" stroke="${s}" stroke-width="2.5"/>`;
    }
  }

  function renderShip(config) {
    const rewards = window.GAME_REWARDS;
    const shipId = (config && config.shipId) || "comet-cruiser";
    const paint = findById(rewards.shipPaints, config && config.shipPaintId);
    const trail = findById(rewards.shipTrails, config && config.shipTrailId);
    const decal = findById(rewards.shipDecals, config && config.shipDecalId);
    const weaponId = (config && config.shipWeaponId) || "weapon-none";

    const shipDefs = [];
    const p = resolveGradientFill(paint, paint.primary, shipDefs, "shipPaintGrad");
    const s = paint.secondary;
    const a = paint.accent;

    let body = "";
    let decalPos = { x: 86, y: 66 };

    switch (shipId) {
      case "nova-rocket":
        body = `
          ${renderTrail(trail, 38, 48)}
          ${renderTrail(trail, 38, 72)}
          <path d="M 42 36 L 24 16 L 76 34 Z" fill="${a}"/>
          <path d="M 42 84 L 24 104 L 76 86 Z" fill="${a}"/>
          <path d="M 40 38 C 75 30, 125 34, 168 60 C 125 86, 75 90, 40 82 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 135 45 Q 168 60 135 75 Z" fill="${s}"/>
          <circle cx="114" cy="60" r="13" fill="#bae6fd" stroke="${s}" stroke-width="3"/>
          <circle cx="118" cy="56" r="4" fill="#fff"/>
        `;
        decalPos = { x: 76, y: 66 };
        break;

      case "star-dart":
        body = `
          ${renderTrail(trail, 36, 60)}
          <polygon points="34,44 174,60 34,76 52,60" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="56,48 92,20 112,52" fill="${s}" stroke="#fff" stroke-width="2"/>
          <polygon points="56,72 92,100 112,68" fill="${s}" stroke="#fff" stroke-width="2"/>
          <ellipse cx="122" cy="60" rx="16" ry="7" fill="#e0f2fe" stroke="${a}" stroke-width="2"/>
        `;
        decalPos = { x: 80, y: 66 };
        break;

      case "saucer-zing":
        body = `
          ${renderTrail(trail, 34, 66)}
          <ellipse cx="100" cy="48" rx="30" ry="22" fill="#bae6fd" stroke="#fff" stroke-width="2.5"/>
          <ellipse cx="100" cy="66" rx="60" ry="18" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <ellipse cx="100" cy="70" rx="46" ry="8" fill="${s}"/>
          <circle cx="62" cy="65" r="5" fill="${a}"/>
          <circle cx="100" cy="72" r="5" fill="${a}"/>
          <circle cx="138" cy="65" r="5" fill="${a}"/>
        `;
        decalPos = { x: 100, y: 54 };
        break;

      case "astro-blimp":
        body = `
          ${renderTrail(trail, 36, 56)}
          <ellipse cx="102" cy="54" rx="58" ry="28" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 52 54 Q 102 42 152 54" fill="none" stroke="${a}" stroke-width="4"/>
          <rect x="82" y="78" width="42" height="14" rx="6" fill="${s}" stroke="#fff" stroke-width="2"/>
          <circle cx="96" cy="85" r="3" fill="#e0f2fe"/>
          <circle cx="109" cy="85" r="3" fill="#e0f2fe"/>
          <path d="M 46 42 L 26 26 L 56 38 Z" fill="${s}"/>
          <path d="M 46 66 L 26 82 L 56 70 Z" fill="${s}"/>
        `;
        decalPos = { x: 102, y: 62 };
        break;

      case "twin-pod":
        body = `
          ${renderTrail(trail, 36, 38)}
          ${renderTrail(trail, 36, 82)}
          <rect x="44" y="30" width="96" height="16" rx="8" fill="${p}" stroke="#fff" stroke-width="2"/>
          <rect x="44" y="74" width="96" height="16" rx="8" fill="${p}" stroke="#fff" stroke-width="2"/>
          <rect x="74" y="42" width="22" height="36" rx="6" fill="${s}" stroke="${a}" stroke-width="2"/>
          <ellipse cx="96" cy="60" rx="22" ry="12" fill="${p}" stroke="#fff" stroke-width="2.2"/>
          <circle cx="102" cy="60" r="7" fill="#e0f2fe"/>
        `;
        decalPos = { x: 85, y: 66 };
        break;

      case "hyper-wing":
        body = `
          ${renderTrail(trail, 38, 60)}
          <path d="M 45 55 L 22 14 L 118 46 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 45 65 L 22 106 L 118 74 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 40 48 L 170 60 L 40 72 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 92 52 L 136 60 L 92 68 Z" fill="#e0f2fe"/>
          <line x1="60" y1="36" x2="108" y2="48" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
          <line x1="60" y1="84" x2="108" y2="72" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
        `;
        decalPos = { x: 72, y: 66 };
        break;

      case "solar-sailer":
        body = `
          ${renderTrail(trail, 42, 60)}
          <path d="M 94 14 Q 154 60 94 106 Q 118 60 94 14 Z" fill="${a}" stroke="#fff" stroke-width="2" opacity="0.92"/>
          <ellipse cx="92" cy="60" rx="46" ry="14" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="114" cy="60" r="9" fill="#e0f2fe" stroke="${s}" stroke-width="2.5"/>
        `;
        decalPos = { x: 74, y: 66 };
        break;

      case "meteor-tank":
        body = `
          ${renderTrail(trail, 34, 56)}
          <rect x="42" y="36" width="96" height="44" rx="14" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="134,40 166,58 134,76" fill="${s}" stroke="#fff" stroke-width="2"/>
          <rect x="50" y="76" width="76" height="14" rx="7" fill="#334155" stroke="${a}" stroke-width="2"/>
          <circle cx="64" cy="83" r="4" fill="${a}"/>
          <circle cx="88" cy="83" r="4" fill="${a}"/>
          <circle cx="112" cy="83" r="4" fill="${a}"/>
          <rect x="104" y="44" width="24" height="14" rx="5" fill="#bae6fd"/>
        `;
        decalPos = { x: 74, y: 62 };
        break;

      case "quantum-orb":
        body = `
          ${renderTrail(trail, 36, 60)}
          <ellipse cx="100" cy="60" rx="54" ry="18" transform="rotate(-18 100 60)" fill="none" stroke="${a}" stroke-width="4"/>
          <circle cx="100" cy="60" r="28" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="108" cy="54" r="12" fill="#e0f2fe" stroke="${s}" stroke-width="2.5"/>
          <ellipse cx="100" cy="60" rx="54" ry="18" transform="rotate(18 100 60)" fill="none" stroke="${s}" stroke-width="3" opacity="0.8"/>
        `;
        decalPos = { x: 84, y: 67 };
        break;

      case "trident-jet":
        body = `
          ${renderTrail(trail, 38, 60)}
          <path d="M 46 28 L 154 34 L 78 46 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 46 92 L 154 86 L 78 74 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 40 46 L 172 60 L 40 74 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <circle cx="118" cy="60" r="10" fill="#bae6fd" stroke="${a}" stroke-width="2.5"/>
        `;
        decalPos = { x: 76, y: 66 };
        break;

      case "nebula-whale":
        body = `
          ${renderTrail(trail, 34, 64)}
          <path d="M 44 62 Q 30 34 22 44 Q 36 62 22 80 Q 30 90 44 62 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 44 58 C 52 28, 144 26, 162 60 C 148 86, 60 88, 44 58 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 68 72 Q 108 82 146 68" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
          <circle cx="136" cy="54" r="5" fill="#0f172a"/>
          <circle cx="137" cy="53" r="1.8" fill="#fff"/>
          <path d="M 88 32 L 74 16 L 106 32 Z" fill="${a}"/>
        `;
        decalPos = { x: 96, y: 58 };
        break;

      case "omega-shuttle":
        body = `
          ${renderTrail(trail, 38, 60)}
          <path d="M 44 36 L 26 20 L 62 42 Z" fill="${a}" stroke="#fff" stroke-width="2"/>
          <path d="M 48 44 L 84 18 L 114 48 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 48 76 L 84 102 L 114 72 Z" fill="${s}" stroke="#fff" stroke-width="2"/>
          <path d="M 42 44 L 138 46 Q 170 60 138 74 L 42 76 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="130,50 152,60 130,70" fill="#bae6fd"/>
        `;
        decalPos = { x: 86, y: 66 };
        break;

      case "galaxy-dragon":
        body = `
          ${renderTrail(trail, 36, 60)}
          <path d="M 54 44 C 24 12, 86 12, 114 42 Z" fill="${a}" opacity="0.9" stroke="#fff" stroke-width="2"/>
          <path d="M 54 76 C 24 108, 86 108, 114 78 Z" fill="${a}" opacity="0.9" stroke="#fff" stroke-width="2"/>
          <path d="M 40 42 Q 112 28 172 60 Q 112 92 40 78 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <path d="M 134 48 L 174 60 L 134 72 Z" fill="${s}"/>
          <circle cx="118" cy="58" r="12" fill="#e0f2fe" stroke="${a}" stroke-width="3"/>
        `;
        decalPos = { x: 80, y: 66 };
        break;

      case "cosmic-crown":
        body = `
          ${renderTrail(trail, 36, 48)}
          ${renderTrail(trail, 36, 72)}
          <path d="M 44 36 L 26 14 L 86 38 Z" fill="#fbbf24" stroke="#fff" stroke-width="2"/>
          <path d="M 44 84 L 26 106 L 86 82 Z" fill="#fbbf24" stroke="#fff" stroke-width="2"/>
          <path d="M 38 40 L 128 36 L 174 60 L 128 84 L 38 80 Z" fill="${p}" stroke="#fde047" stroke-width="3"/>
          <polygon points="114,48 152,60 114,72" fill="#e0f2fe" stroke="${s}" stroke-width="2.5"/>
          <circle cx="70" cy="48" r="4" fill="#fde047"/>
          <circle cx="70" cy="72" r="4" fill="#fde047"/>
        `;
        decalPos = { x: 82, y: 66 };
        break;

      case "shop-ship-interceptor":
        body = `
          ${renderTrail(trail, 34, 60)}
          <polygon points="62,46 28,12 106,38" fill="${s}" stroke="${a}" stroke-width="2"/>
          <polygon points="62,74 28,108 106,82" fill="${s}" stroke="${a}" stroke-width="2"/>
          <polygon points="36,48 176,60 36,72 54,60" fill="#1e293b" stroke="${p}" stroke-width="2.5"/>
          <polygon points="108,52 152,60 108,68" fill="${a}" opacity="0.9"/>
        `;
        decalPos = { x: 82, y: 66 };
        break;

      case "shop-ship-ufo":
        body = `
          ${renderTrail(trail, 30, 66)}
          <ellipse cx="102" cy="48" rx="28" ry="20" fill="#67e8f9" fill-opacity="0.82" stroke="#fff" stroke-width="2.4"/>
          <ellipse cx="102" cy="66" rx="64" ry="17" fill="${p}" stroke="${a}" stroke-width="3"/>
          <ellipse cx="102" cy="70" rx="50" ry="7" fill="${s}"/>
          <circle cx="56" cy="64" r="4.5" fill="#fde047"/>
          <circle cx="80" cy="70" r="4.5" fill="#f472b6"/>
          <circle cx="102" cy="72" r="4.5" fill="#34d399"/>
          <circle cx="124" cy="70" r="4.5" fill="#f472b6"/>
          <circle cx="148" cy="64" r="4.5" fill="#fde047"/>
        `;
        decalPos = { x: 102, y: 54 };
        break;

      case "shop-ship-hornet":
        body = `
          ${renderTrail(trail, 36, 44)}
          ${renderTrail(trail, 36, 76)}
          <path d="M 48 40 L 70 16 L 142 36 L 94 48 Z" fill="${a}" stroke="#fff" stroke-width="2"/>
          <path d="M 48 80 L 70 104 L 142 84 L 94 72 Z" fill="${a}" stroke="#fff" stroke-width="2"/>
          <path d="M 40 46 Q 108 38 172 60 Q 108 82 40 74 Z" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <ellipse cx="128" cy="60" rx="18" ry="8" fill="#0f172a" stroke="#67e8f9" stroke-width="2.2"/>
        `;
        decalPos = { x: 80, y: 66 };
        break;

      case "shop-ship-titan":
        body = `
          ${renderTrail(trail, 30, 42)}
          ${renderTrail(trail, 30, 60)}
          ${renderTrail(trail, 30, 78)}
          <rect x="38" y="34" width="106" height="52" rx="12" fill="${p}" stroke="#fff" stroke-width="2.5"/>
          <polygon points="140,36 178,60 140,84" fill="${s}" stroke="#fff" stroke-width="2.4"/>
          <rect x="52" y="24" width="64" height="14" rx="5" fill="${s}" stroke="${a}" stroke-width="2"/>
          <rect x="52" y="82" width="64" height="14" rx="5" fill="${s}" stroke="${a}" stroke-width="2"/>
          <rect x="112" y="49" width="24" height="22" rx="6" fill="#bae6fd" stroke="${a}" stroke-width="2"/>
        `;
        decalPos = { x: 78, y: 66 };
        break;

      default:
        if (EXTRA_SHIP_SPECS[shipId]) {
          body = renderParametricShip(EXTRA_SHIP_SPECS[shipId], p, s, a, trail);
          decalPos = { x: 84, y: 66 };
          break;
        }
        // comet-cruiser
        body = `
          ${renderTrail(trail, 42, 60)}
          <path d="M 45 40 L 28 24 L 65 36 Z" fill="${s}"/>
          <path d="M 45 80 L 28 96 L 65 84 Z" fill="${s}"/>
          <path d="M 42 42 Q 110 24 162 60 Q 110 96 42 78 Z" fill="${p}" stroke="#ffffff" stroke-width="2.5"/>
          <ellipse cx="122" cy="57" rx="18" ry="12" fill="#e0f2fe" stroke="${s}" stroke-width="2.5"/>
          <ellipse cx="126" cy="54" rx="7" ry="4" fill="#ffffff" opacity="0.8"/>
          <rect x="36" y="47" width="10" height="26" rx="4" fill="${s}"/>
        `;
        decalPos = { x: 82, y: 66 };
    }

    const defsBlock = shipDefs.length > 0 ? `<defs>${shipDefs.join("")}</defs>` : "";
    return `
      <svg viewBox="0 0 192 120" class="ship-svg" aria-hidden="true">
        ${defsBlock}
        ${body}
        ${renderShipWeapon(weaponId)}
        <text x="${decalPos.x}" y="${decalPos.y}" text-anchor="middle" font-size="18" fill="${a}">${decal.symbol}</text>
      </svg>
    `;
  }

  function renderPetHat(hatId) {
    switch (hatId) {
      case "hat-cap":
        return `
          <path d="M 38 30 Q 60 12 82 30 Z" fill="#2563eb" stroke="#fff" stroke-width="2"/>
          <path d="M 72 28 Q 92 26 94 33 L 70 33 Z" fill="#1d4ed8" stroke="#fff" stroke-width="1.5"/>
          <circle cx="60" cy="22" r="4" fill="#fde047"/>
        `;
      case "hat-visor":
        return `
          <path d="M 38 42 Q 60 36 82 42 L 79 53 Q 60 56 41 53 Z" fill="#22d3ee" fill-opacity="0.72" stroke="#f472b6" stroke-width="2"/>
          <line x1="44" y1="45" x2="54" y2="45" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
        `;
      case "hat-shades":
        return `
          <rect x="41" y="42" width="16" height="10" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
          <rect x="63" y="42" width="16" height="10" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
          <line x1="57" y1="46" x2="63" y2="46" stroke="#38bdf8" stroke-width="2"/>
        `;
      case "hat-antenna":
        return `
          <line x1="50" y1="26" x2="42" y2="10" stroke="#a3e635" stroke-width="3" stroke-linecap="round"/>
          <circle cx="42" cy="9" r="4.5" fill="#fde047"/>
          <line x1="70" y1="26" x2="78" y2="10" stroke="#a3e635" stroke-width="3" stroke-linecap="round"/>
          <circle cx="78" cy="9" r="4.5" fill="#fde047"/>
        `;
      case "hat-wizard":
        return `
          <path d="M 36 30 L 84 30 L 60 4 Z" fill="#7c3aed" stroke="#fde047" stroke-width="2"/>
          <ellipse cx="60" cy="30" rx="28" ry="5" fill="#6d28d9" stroke="#fde047" stroke-width="2"/>
          <text x="60" y="23" text-anchor="middle" font-size="10" fill="#fde047">★</text>
        `;
      case "hat-crown":
        return `
          <path d="M 42 30 L 44 13 L 53 22 L 60 10 L 67 22 L 76 13 L 78 30 Z" fill="#fbbf24" stroke="#fff" stroke-width="1.8"/>
          <circle cx="60" cy="23" r="2.5" fill="#f43f5e"/>
        `;
      case "hat-bandana":
        return `
          <path d="M 38 34 Q 60 22 82 34 L 80 41 Q 60 33 40 41 Z" fill="#e11d48" stroke="#fff" stroke-width="1.5"/>
          <polygon points="80,35 92,31 87,42" fill="#e11d48" stroke="#fff" stroke-width="1.2"/>
        `;
      case "hat-halo":
        return `<ellipse cx="60" cy="15" rx="18" ry="5" fill="none" stroke="#fde047" stroke-width="3.2"/>`;
      case "hat-viking":
        return `
          <path d="M 40 31 Q 26 20 33 10 Q 42 18 47 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
          <path d="M 80 31 Q 94 20 87 10 Q 78 18 73 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
          <path d="M 41 31 Q 60 22 79 31 Z" fill="#64748b" stroke="#fff" stroke-width="1.5"/>
        `;
      case "hat-cowboy":
        return `
          <path d="M 44 27 L 48 13 L 60 17 L 72 13 L 76 27 Z" fill="#92400e" stroke="#fde68a" stroke-width="1.6"/>
          <ellipse cx="60" cy="27" rx="28" ry="5" fill="#78350f" stroke="#fde68a" stroke-width="1.6"/>
        `;
      case "hat-party":
        return `
          <polygon points="46,29 74,29 60,4" fill="#ec4899" stroke="#fde047" stroke-width="1.8"/>
          <circle cx="60" cy="5" r="4" fill="#fde047"/>
        `;
      case "hat-dino-spikes":
        return `
          <polygon points="44,30 48,16 54,28" fill="#34d399" stroke="#fff" stroke-width="1.4"/>
          <polygon points="54,28 60,12 66,28" fill="#38bdf8" stroke="#fff" stroke-width="1.4"/>
          <polygon points="66,28 72,16 76,30" fill="#a855f7" stroke="#fff" stroke-width="1.4"/>
        `;
      case "hat-headphones":
        return `
          <path d="M 35 48 C 35 16, 85 16, 85 48" fill="none" stroke="#22d3ee" stroke-width="3.5"/>
          <rect x="31" y="42" width="8" height="16" rx="4" fill="#ec4899" stroke="#fff" stroke-width="1.5"/>
          <rect x="81" y="42" width="8" height="16" rx="4" fill="#ec4899" stroke="#fff" stroke-width="1.5"/>
        `;
      case "hat-chef":
        return `
          <rect x="44" y="23" width="32" height="9" rx="3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
          <circle cx="48" cy="18" r="9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
          <circle cx="60" cy="14" r="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
          <circle cx="72" cy="18" r="9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
        `;
      case "hat-tophat":
        return `
          <rect x="46" y="7" width="28" height="21" rx="3" fill="#1e293b" stroke="#fde047" stroke-width="1.6"/>
          <rect x="46" y="22" width="28" height="4" fill="#a855f7"/>
          <ellipse cx="60" cy="29" rx="25" ry="4.5" fill="#0f172a" stroke="#fde047" stroke-width="1.6"/>
        `;
      case "hat-propeller":
        return `
          <path d="M 40 29 Q 60 12 80 29 Z" fill="#38bdf8" stroke="#fff" stroke-width="1.8"/>
          <line x1="60" y1="18" x2="60" y2="11" stroke="#fbbf24" stroke-width="2.5"/>
          <ellipse cx="60" cy="11" rx="16" ry="3" fill="#f43f5e" stroke="#fde047" stroke-width="1.4"/>
        `;
      case "hat-ninja":
        return `
          <rect x="38" y="29" width="44" height="8" rx="3" fill="#0f172a" stroke="#f43f5e" stroke-width="1.5"/>
          <rect x="52" y="30" width="16" height="6" rx="2" fill="#cbd5e1"/>
        `;
      case "hat-mohawk":
        return `
          <polygon points="45,30 50,12 56,28" fill="#f43f5e"/>
          <polygon points="53,29 60,7 67,29" fill="#fde047"/>
          <polygon points="64,28 70,12 75,30" fill="#22d3ee"/>
        `;
      case "hat-tiara":
        return `
          <path d="M 42 30 L 48 18 L 60 12 L 72 18 L 78 30 Z" fill="#e0f2fe" stroke="#67e8f9" stroke-width="1.8"/>
          <polygon points="60,15 64,22 60,26 56,22" fill="#f472b6"/>
        `;
      case "hat-bunny-ears":
        return `
          <rect x="44" y="5" width="9" height="23" rx="4.5" fill="#334155" stroke="#22d3ee" stroke-width="1.8"/>
          <rect x="67" y="5" width="9" height="23" rx="4.5" fill="#334155" stroke="#f472b6" stroke-width="1.8"/>
        `;
      case "hat-bolt-crown":
        return `
          <path d="M 40 30 L 44 10 L 54 20 L 60 6 L 66 20 L 76 10 L 80 30 Z" fill="#fde047" stroke="#38bdf8" stroke-width="1.8"/>
        `;
      case "hat-bp-galaxy":
        return `
          <path d="M 34 40 C 34 10, 86 10, 86 40 Q 60 28 34 40 Z" fill="#4c1d95" stroke="#f472b6" stroke-width="2"/>
          <circle cx="60" cy="20" r="3.5" fill="#fde047"/>
        `;
      case "hat-bp-overlord":
        return `
          <path d="M 38 31 L 42 8 L 52 20 L 60 4 L 68 20 L 78 8 L 82 31 Z" fill="#fbbf24" stroke="#ffffff" stroke-width="2"/>
          <circle cx="60" cy="18" r="4" fill="#38bdf8"/>
          <circle cx="48" cy="23" r="2.5" fill="#f43f5e"/>
          <circle cx="72" cy="23" r="2.5" fill="#f43f5e"/>
        `;
      default:
        return "";
    }
  }

  function renderPetAura(aura) {
    if (!aura || aura.id === "aura-none") return "";
    const c1 = aura.color || "#38bdf8";
    const c2 = aura.color2 || c1;
    const c3 = aura.color3 || c2;

    if (aura.style === "multiRing") {
      return `
        <g class="aura-spin">
          <circle cx="60" cy="60" r="49" fill="none" stroke="${c1}" stroke-width="2.6" stroke-dasharray="10 6" opacity="0.85"/>
          <circle cx="60" cy="60" r="42" fill="none" stroke="${c2}" stroke-width="2" stroke-dasharray="6 8" opacity="0.8"/>
          <circle cx="60" cy="60" r="36" fill="${c3}" opacity="0.14"/>
        </g>
      `;
    }
    if (aura.style === "swirl") {
      return `
        <g class="aura-spin">
          <circle cx="60" cy="60" r="47" fill="none" stroke="${c1}" stroke-width="3" stroke-dasharray="16 10" opacity="0.85"/>
          <circle cx="20" cy="36" r="3.5" fill="${c2}"/><circle cx="98" cy="84" r="3.5" fill="${c2}"/>
        </g>
      `;
    }
    if (aura.style === "electric") {
      return `
        <g class="aura-twinkle">
          <polyline points="16,42 24,52 14,62 24,72" fill="none" stroke="${c1}" stroke-width="2.5" stroke-linecap="round"/>
          <polyline points="104,42 96,52 106,62 96,72" fill="none" stroke="${c2}" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="1.6" stroke-dasharray="4 6" opacity="0.7"/>
        </g>
      `;
    }
    if (aura.style === "flakes" || aura.style === "gems") {
      const sym = aura.style === "flakes" ? "❄" : "◆";
      return `
        <g class="aura-twinkle" fill="${c1}">
          <text x="14" y="34" font-size="13">${sym}</text>
          <text x="94" y="30" font-size="12" fill="${c2}">${sym}</text>
          <text x="96" y="88" font-size="13">${sym}</text>
          <text x="14" y="90" font-size="12" fill="${c2}">${sym}</text>
        </g>
      `;
    }
    if (aura.style === "hearts") {
      return `
        <g class="aura-twinkle" fill="${c1}">
          <text x="14" y="36" font-size="13">♥</text>
          <text x="94" y="34" font-size="12" fill="${c2}">♥</text>
          <text x="95" y="88" font-size="13">♥</text>
          <text x="15" y="90" font-size="12" fill="${c2}">♥</text>
        </g>
      `;
    }

    if (aura.id === "aura-sparkles") {
      return `
        <g class="aura-twinkle" fill="${c1}">
          <text x="16" y="34" font-size="14">✦</text>
          <text x="94" y="30" font-size="12">✦</text>
          <text x="98" y="88" font-size="14">★</text>
          <text x="14" y="92" font-size="11">★</text>
        </g>
      `;
    }
    if (aura.id === "aura-shield") {
      return `<circle class="aura-spin" cx="60" cy="60" r="48" fill="none" stroke="${c1}" stroke-width="2.5" stroke-dasharray="7 5" opacity="0.8"/>`;
    }
    return `<circle class="aura-pulse" cx="60" cy="62" r="45" fill="${c1}" opacity="0.22"/>`;
  }

  let eggGradientUid = 0;

  function renderEgg(petId, cracked) {
    const palettes = {
      "astro-pup":         { top: "#fde047", shell: "#f59e0b", deep: "#b45309", spots: "#fef9c3", glow: "#fbbf24", sparkle: "#fffbeb" },
      "cosmo-cat":         { top: "#e879f9", shell: "#9333ea", deep: "#3b0764", spots: "#f5d0fe", glow: "#c084fc", sparkle: "#67e8f9" },
      "byte-bunny":        { top: "#f9a8d4", shell: "#ec4899", deep: "#831843", spots: "#fce7f3", glow: "#fb7185", sparkle: "#fde047" },
      "star-fox":          { top: "#fdba74", shell: "#f97316", deep: "#9a3412", spots: "#ffedd5", glow: "#fb923c", sparkle: "#fef08a" },
      "luna-panda":        { top: "#cbd5e1", shell: "#6366f1", deep: "#1e1b4b", spots: "#f8fafc", glow: "#818cf8", sparkle: "#bae6fd" },
      "nebula-dino":       { top: "#6ee7b7", shell: "#10b981", deep: "#064e3b", spots: "#a7f3d0", glow: "#34d399", sparkle: "#67e8f9" },
      "turbo-turtle":      { top: "#5eead4", shell: "#0d9488", deep: "#134e4a", spots: "#ccfbf1", glow: "#2dd4bf", sparkle: "#fde047" },
      "plasma-penguin":    { top: "#7dd3fc", shell: "#0284c7", deep: "#1e1b4b", spots: "#e0f2fe", glow: "#38bdf8", sparkle: "#f472b6" },
      "comet-frog":        { top: "#bef264", shell: "#65a30d", deep: "#14532d", spots: "#ecfccb", glow: "#a3e635", sparkle: "#67e8f9" },
      "robo-owl":          { top: "#67e8f9", shell: "#2563eb", deep: "#1e1b4b", spots: "#cffafe", glow: "#22d3ee", sparkle: "#fde047" },
      "glitch-dragon":     { top: "#fb7185", shell: "#dc2626", deep: "#4c0519", spots: "#fde047", glow: "#f43f5e", sparkle: "#67e8f9" },
      "galaxy-axolotl":    { top: "#f472b6", shell: "#8b5cf6", deep: "#1e1b4b", spots: "#fbcfe8", glow: "#e879f9", sparkle: "#67e8f9" },
      "quantum-koala":     { top: "#c4b5fd", shell: "#6d28d9", deep: "#1e1b4b", spots: "#ede9fe", glow: "#a78bfa", sparkle: "#f472b6" },
      "solar-lion":        { top: "#fef08a", shell: "#eab308", deep: "#9a3412", spots: "#fef9c3", glow: "#facc15", sparkle: "#ffffff" },
      "starlight-unicorn": { top: "#67e8f9", shell: "#c084fc", deep: "#be185d", spots: "#fdf4ff", glow: "#f472b6", sparkle: "#fef08a" },
      "bp-pet-griffin":    { top: "#fde047", shell: "#f97316", deep: "#1e1b4b", spots: "#fef3c7", glow: "#fbbf24", sparkle: "#ffffff" },
      "bp-pet-kitsune":    { top: "#6ee7b7", shell: "#06b6d4", deep: "#312e81", spots: "#e0f2fe", glow: "#34d399", sparkle: "#f472b6" },
      "bp-pet-pegasus":    { top: "#f9a8d4", shell: "#818cf8", deep: "#1e1b4b", spots: "#ffffff", glow: "#a78bfa", sparkle: "#fde047" },
      "bp-pet-hydra":      { top: "#67e8f9", shell: "#ec4899", deep: "#4c0519", spots: "#fef08a", glow: "#f472b6", sparkle: "#38bdf8" },
      "bp-pet-emperor":    { top: "#fef08a", shell: "#a855f7", deep: "#0f172a", spots: "#67e8f9", glow: "#fde047", sparkle: "#ffffff" }
    };
    const pal = palettes[petId] || palettes["cosmo-cat"];
    const uid = ++eggGradientUid;
    const gradId = `eggShellGrad_${uid}`;
    const auraId = `eggAuraGrad_${uid}`;

    const cracks = cracked
      ? `<path d="M 54 34 L 62 46 L 53 56 L 64 68 L 57 78" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M 62 46 L 74 52" fill="none" stroke="#fef08a" stroke-width="2.5" stroke-linecap="round"/>`
      : `<text x="60" y="65" text-anchor="middle" font-size="22" font-weight="900" fill="#ffffff" opacity="0.95">?</text>`;

    return `
      <svg viewBox="0 0 120 112" class="egg-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="15%" y1="10%" x2="88%" y2="95%">
            <stop offset="0%" stop-color="${pal.top}"/>
            <stop offset="52%" stop-color="${pal.shell}"/>
            <stop offset="100%" stop-color="${pal.deep}"/>
          </linearGradient>
          <radialGradient id="${auraId}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${pal.glow}" stop-opacity="0.58"/>
            <stop offset="100%" stop-color="${pal.glow}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle class="egg-aura-glow" cx="60" cy="58" r="46" fill="url(#${auraId})"/>
        <ellipse cx="60" cy="96" rx="28" ry="6" fill="${pal.glow}" opacity="0.34"/>
        <path d="M 60 16 C 84 16, 94 52, 90 74 C 86 92, 74 96, 60 96 C 46 96, 34 92, 30 74 C 26 52, 36 16, 60 16 Z"
          fill="url(#${gradId})" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="44" cy="44" r="6" fill="${pal.spots}" opacity="0.62"/>
        <circle cx="74" cy="38" r="4.5" fill="${pal.spots}" opacity="0.62"/>
        <circle cx="76" cy="74" r="7" fill="${pal.spots}" opacity="0.55"/>
        <ellipse cx="47" cy="33" rx="4" ry="8.5" transform="rotate(-20 47 33)" fill="#ffffff" opacity="0.4"/>
        ${cracks}
        <g class="egg-sparkles-layer">
          <path class="egg-sparkle s1" d="M 24 24 L 25.8 28.2 L 30 30 L 25.8 31.8 L 24 36 L 22.2 31.8 L 18 30 L 22.2 28.2 Z" fill="${pal.sparkle}"/>
          <path class="egg-sparkle s2" d="M 96 22 L 97.6 25.9 L 101.5 27.5 L 97.6 29.1 L 96 33 L 94.4 29.1 L 90.5 27.5 L 94.4 25.9 Z" fill="#fef08a"/>
          <path class="egg-sparkle s3" d="M 98 71 L 99.4 74.6 L 103 76 L 99.4 77.4 L 98 81 L 96.6 77.4 L 93 76 L 96.6 74.6 Z" fill="${pal.sparkle}"/>
          <path class="egg-sparkle s4" d="M 21 68 L 22.3 71.2 L 25.5 72.5 L 22.3 73.8 L 21 77 L 19.7 73.8 L 16.5 72.5 L 19.7 71.2 Z" fill="#67e8f9"/>
          <circle class="egg-sparkle s2" cx="35" cy="18" r="2" fill="#ffffff"/>
          <circle class="egg-sparkle s3" cx="85" cy="16" r="1.8" fill="#f472b6"/>
        </g>
      </svg>
    `;
  }

  const EXTRA_PET_SPECS = {
    "bp-pet-griffin":    { head: "#f59e0b", muzzle: "#fef3c7", ear: "wings",  accent: "#38bdf8" },
    "bp-pet-kitsune":    { head: "#22d3ee", muzzle: "#ecfeff", ear: "fox",    accent: "#a855f7" },
    "bp-pet-pegasus":    { head: "#f8fafc", muzzle: "#fce7f3", ear: "unicorn",accent: "#38bdf8" },
    "bp-pet-hydra":      { head: "#ec4899", muzzle: "#fbcfe8", ear: "dragon", accent: "#fde047" },
    "bp-pet-emperor":    { head: "#a855f7", muzzle: "#fde047", ear: "crown",  accent: "#38bdf8" },
    "shop-pet-hedgehog": { head: "#a16207", muzzle: "#fde68a", ear: "spikes", accent: "#fb923c" },
    "shop-pet-hamster":  { head: "#fb923c", muzzle: "#fff7ed", ear: "round",  accent: "#fda4af" },
    "shop-pet-narwhal":  { head: "#38bdf8", muzzle: "#e0f2fe", ear: "horn",   accent: "#fde047" },
    "shop-pet-tiger":    { head: "#f97316", muzzle: "#fef3c7", ear: "cat",    accent: "#1e293b" },
    "shop-pet-gecko":    { head: "#4ade80", muzzle: "#d9f99d", ear: "round",  accent: "#a855f7" },
    "shop-pet-octopus":  { head: "#ec4899", muzzle: "#fbcfe8", ear: "tent",   accent: "#22d3ee" },
    "shop-pet-wolf":     { head: "#94a3b8", muzzle: "#f1f5f9", ear: "fox",    accent: "#38bdf8" },
    "shop-pet-sloth":    { head: "#a8a29e", muzzle: "#fef3c7", ear: "round",  accent: "#57534e" },
    "shop-pet-toucan":   { head: "#1e293b", muzzle: "#fb923c", ear: "beak",   accent: "#fde047" },
    "shop-pet-bee":      { head: "#facc15", muzzle: "#fef9c3", ear: "ant",    accent: "#1e293b" },
    "shop-pet-dolphin":  { head: "#67e8f9", muzzle: "#ecfeff", ear: "fin",    accent: "#3b82f6" },
    "shop-pet-husky":    { head: "#64748b", muzzle: "#f8fafc", ear: "fox",    accent: "#38bdf8" },
    "shop-pet-bat":      { head: "#4c1d95", muzzle: "#c4b5fd", ear: "wings",  accent: "#f472b6" },
    "shop-pet-bunnybot": { head: "#cbd5e1", muzzle: "#e0f2fe", ear: "bunny",  accent: "#22d3ee" },
    "shop-pet-shiba":    { head: "#f59e0b", muzzle: "#fffbeb", ear: "fox",    accent: "#ef4444" },
    "shop-pet-starwhale":{ head: "#6366f1", muzzle: "#e0e7ff", ear: "fin",    accent: "#fde047" }
  };

  function renderParametricPet(spec, suitTorso) {
    const hc = spec.head;
    const mc = spec.muzzle;
    const ac = spec.accent;
    let ears = `<circle cx="42" cy="34" r="7.5" fill="${hc}"/><circle cx="78" cy="34" r="7.5" fill="${hc}"/>`;
    if (spec.ear === "fox") {
      ears = `<polygon points="36,40 42,18 55,34" fill="${hc}"/><polygon points="84,40 78,18 65,34" fill="${hc}"/>
              <polygon points="40,36 43,24 51,34" fill="${ac}"/><polygon points="80,36 77,24 69,34" fill="${ac}"/>`;
    } else if (spec.ear === "bunny") {
      ears = `<rect x="42" y="10" width="9" height="24" rx="4.5" fill="${hc}" stroke="${ac}" stroke-width="1.8"/>
              <rect x="69" y="10" width="9" height="24" rx="4.5" fill="${hc}" stroke="${ac}" stroke-width="1.8"/>`;
    } else if (spec.ear === "horn" || spec.ear === "unicorn") {
      ears = `<polygon points="56,30 60,8 64,30" fill="${ac}" stroke="#fff" stroke-width="1.5"/>
              <circle cx="42" cy="36" r="7" fill="${hc}"/><circle cx="78" cy="36" r="7" fill="${hc}"/>`;
    } else if (spec.ear === "wings") {
      ears = `<polygon points="38,44 20,24 44,32" fill="${ac}" stroke="#fff" stroke-width="1.5"/>
              <polygon points="82,44 100,24 76,32" fill="${ac}" stroke="#fff" stroke-width="1.5"/>`;
    } else if (spec.ear === "spikes" || spec.ear === "dragon" || spec.ear === "crown") {
      ears = `<polygon points="38,38 30,20 48,28" fill="${ac}"/><polygon points="54,28 60,12 66,28" fill="${ac}"/><polygon points="82,38 90,20 72,28" fill="${ac}"/>`;
    } else if (spec.ear === "ant") {
      ears = `<line x1="48" y1="30" x2="42" y2="14" stroke="${ac}" stroke-width="3"/><circle cx="42" cy="14" r="4" fill="#fde047"/>
              <line x1="72" y1="30" x2="78" y2="14" stroke="${ac}" stroke-width="3"/><circle cx="78" cy="14" r="4" fill="#fde047"/>`;
    } else if (spec.ear === "fin") {
      ears = `<path d="M 52 32 Q 60 12 72 30 Z" fill="${ac}" stroke="#fff" stroke-width="1.5"/>`;
    }
    const snout =
      spec.ear === "beak"
        ? `<polygon points="54,52 66,52 60,62" fill="${mc}"/>`
        : `<ellipse cx="60" cy="56" rx="12" ry="8" fill="${mc}"/><circle cx="60" cy="53" r="2.8" fill="#1e293b"/>`;
    return `
      ${ears}
      ${suitTorso}
      <circle cx="60" cy="50" r="21" fill="${hc}" stroke="#ffffff" stroke-width="1.5"/>
      ${snout}
      <g class="pet-eyes">
        <circle cx="51" cy="46" r="3.4" fill="#0f172a"/><circle cx="69" cy="46" r="3.4" fill="#0f172a"/>
        <circle cx="52" cy="45" r="1.2" fill="#fff"/><circle cx="70" cy="45" r="1.2" fill="#fff"/>
      </g>
    `;
  }

  function renderPet(config) {
    const rewards = window.GAME_REWARDS;
    const petId = (config && config.petId) || "astro-pup";
    const suit = findById(rewards.petSuits, config && config.petSuitId);
    const hat = findById(rewards.petHats, config && config.petHatId);
    const aura = findById(rewards.petAuras, config && config.petAuraId);
    const animClass = (config && config.petAnimId) || "anim-dance";

    const petDefs = [];
    const sc = resolveGradientFill(suit, suit.color, petDefs, "petSuitGrad");
    const st = suit.trim;

    const suitTorso = `
      <rect x="42" y="72" width="36" height="28" rx="14" fill="${sc}" stroke="#fff" stroke-width="2"/>
      <rect x="48" y="80" width="24" height="8" rx="4" fill="${st}"/>
    `;

    let creature = "";
    switch (petId) {
      case "cosmo-cat":
        creature = `
          <polygon points="39,40 44,20 55,34" fill="#a855f7"/>
          <polygon points="81,40 76,20 65,34" fill="#a855f7"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="21" fill="#c084fc"/>
          <g class="pet-eyes">
            <circle cx="52" cy="47" r="3.5" fill="#1e293b"/><circle cx="68" cy="47" r="3.5" fill="#1e293b"/>
            <circle cx="53" cy="46" r="1.2" fill="#fff"/><circle cx="69" cy="46" r="1.2" fill="#fff"/>
          </g>
          <polygon points="57,53 63,53 60,56" fill="#f43f5e"/>
          <line x1="36" y1="52" x2="48" y2="53" stroke="#fff" stroke-width="1.5"/>
          <line x1="72" y1="53" x2="84" y2="52" stroke="#fff" stroke-width="1.5"/>
        `;
        break;

      case "byte-bunny":
        creature = `
          <ellipse cx="48" cy="24" rx="6" ry="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
          <ellipse cx="72" cy="24" rx="6" ry="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
          <ellipse cx="48" cy="24" rx="3" ry="10" fill="#fda4af"/>
          <ellipse cx="72" cy="24" rx="3" ry="10" fill="#fda4af"/>
          ${suitTorso}
          <circle cx="60" cy="52" r="20" fill="#f8fafc"/>
          <g class="pet-eyes">
            <circle cx="52" cy="49" r="3.5" fill="#1e293b"/><circle cx="68" cy="49" r="3.5" fill="#1e293b"/>
          </g>
          <circle cx="60" cy="54" r="2.6" fill="#fb7185"/>
          <path d="M 55 59 Q 60 63 65 59" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "star-fox":
        creature = `
          <polygon points="36,42 40,18 56,33" fill="#ea580c"/>
          <polygon points="84,42 80,18 64,33" fill="#ea580c"/>
          <polygon points="41,38 43,24 52,34" fill="#fed7aa"/>
          <polygon points="79,38 77,24 68,34" fill="#fed7aa"/>
          ${suitTorso}
          <circle cx="60" cy="51" r="21" fill="#f97316"/>
          <path d="M 41 54 Q 60 72 79 54 Q 60 64 41 54 Z" fill="#fff7ed"/>
          <g class="pet-eyes">
            <circle cx="51" cy="47" r="3.5" fill="#1e293b"/><circle cx="69" cy="47" r="3.5" fill="#1e293b"/>
            <circle cx="52" cy="46" r="1.2" fill="#fff"/><circle cx="70" cy="46" r="1.2" fill="#fff"/>
          </g>
          <circle cx="60" cy="55" r="3" fill="#1e293b"/>
        `;
        break;

      case "luna-panda":
        creature = `
          <circle cx="42" cy="34" r="8" fill="#1e293b"/>
          <circle cx="78" cy="34" r="8" fill="#1e293b"/>
          ${suitTorso}
          <circle cx="60" cy="51" r="21" fill="#f8fafc"/>
          <ellipse cx="51" cy="48" rx="6.5" ry="5" transform="rotate(-15 51 48)" fill="#1e293b"/>
          <ellipse cx="69" cy="48" rx="6.5" ry="5" transform="rotate(15 69 48)" fill="#1e293b"/>
          <g class="pet-eyes">
            <circle cx="51" cy="48" r="2.3" fill="#fff"/><circle cx="69" cy="48" r="2.3" fill="#fff"/>
            <circle cx="51" cy="48" r="1" fill="#0f172a"/><circle cx="69" cy="48" r="1" fill="#0f172a"/>
          </g>
          <ellipse cx="60" cy="55" rx="3.5" ry="2.2" fill="#1e293b"/>
          <path d="M 55 59 Q 60 63 65 59" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "nebula-dino":
        creature = `
          <polygon points="44,30 50,20 56,28" fill="#fbbf24"/>
          <polygon points="55,27 61,17 67,27" fill="#fbbf24"/>
          <polygon points="65,30 72,21 76,32" fill="#fbbf24"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="22" fill="#22c55e"/>
          <ellipse cx="60" cy="58" rx="13" ry="8" fill="#bbf7d0"/>
          <g class="pet-eyes">
            <circle cx="51" cy="45" r="3.8" fill="#1e293b"/><circle cx="69" cy="45" r="3.8" fill="#1e293b"/>
            <circle cx="52" cy="44" r="1.2" fill="#fff"/><circle cx="70" cy="44" r="1.2" fill="#fff"/>
          </g>
          <path d="M 53 56 Q 60 63 67 56" fill="none" stroke="#14532d" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "turbo-turtle":
        creature = `
          <ellipse cx="60" cy="84" rx="22" ry="15" fill="#0f766e" stroke="#fde047" stroke-width="2"/>
          <rect x="44" y="74" width="32" height="24" rx="12" fill="${sc}" stroke="#fff" stroke-width="1.8" opacity="0.85"/>
          <circle cx="60" cy="50" r="20" fill="#14b8a6"/>
          <ellipse cx="60" cy="56" rx="12" ry="7" fill="#99f6e4"/>
          <g class="pet-eyes">
            <circle cx="52" cy="46" r="3.6" fill="#1e293b"/><circle cx="68" cy="46" r="3.6" fill="#1e293b"/>
            <circle cx="53" cy="45" r="1.2" fill="#fff"/><circle cx="69" cy="45" r="1.2" fill="#fff"/>
          </g>
          <path d="M 54 56 Q 60 61 66 56" fill="none" stroke="#134e4a" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "plasma-penguin":
        creature = `
          <ellipse cx="40" cy="84" rx="7" ry="12" transform="rotate(15 40 84)" fill="#1e293b"/>
          <ellipse cx="80" cy="84" rx="7" ry="12" transform="rotate(-15 80 84)" fill="#1e293b"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="21" fill="#1e293b"/>
          <ellipse cx="60" cy="54" rx="14" ry="13" fill="#f8fafc"/>
          <g class="pet-eyes">
            <circle cx="52" cy="47" r="3.4" fill="#0f172a"/><circle cx="68" cy="47" r="3.4" fill="#0f172a"/>
            <circle cx="53" cy="46" r="1.1" fill="#fff"/><circle cx="69" cy="46" r="1.1" fill="#fff"/>
          </g>
          <polygon points="55,53 65,53 60,59" fill="#fb923c"/>
        `;
        break;

      case "comet-frog":
        creature = `
          ${suitTorso}
          <circle cx="48" cy="36" r="8" fill="#84cc16"/>
          <circle cx="72" cy="36" r="8" fill="#84cc16"/>
          <ellipse cx="60" cy="53" rx="22" ry="17" fill="#84cc16"/>
          <g class="pet-eyes">
            <circle cx="48" cy="36" r="4.2" fill="#fff"/><circle cx="72" cy="36" r="4.2" fill="#fff"/>
            <circle cx="48" cy="36" r="2.2" fill="#0f172a"/><circle cx="72" cy="36" r="2.2" fill="#0f172a"/>
          </g>
          <circle cx="47" cy="55" r="3" fill="#fda4af" opacity="0.7"/>
          <circle cx="73" cy="55" r="3" fill="#fda4af" opacity="0.7"/>
          <path d="M 50 56 Q 60 64 70 56" fill="none" stroke="#1a2e05" stroke-width="2.2" stroke-linecap="round"/>
        `;
        break;

      case "robo-owl":
        creature = `
          <polygon points="40,36 46,24 54,34" fill="#64748b"/>
          <polygon points="80,36 74,24 66,34" fill="#64748b"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="22" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
          <g class="pet-eyes">
            <circle cx="51" cy="48" r="7" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
            <circle cx="69" cy="48" r="7" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
            <circle cx="51" cy="48" r="2.8" fill="#38bdf8"/><circle cx="69" cy="48" r="2.8" fill="#38bdf8"/>
          </g>
          <polygon points="56,55 64,55 60,61" fill="#f59e0b"/>
        `;
        break;

      case "glitch-dragon":
        creature = `
          <polygon points="32,76 44,68 44,88" fill="#fbbf24"/>
          <polygon points="88,76 76,68 76,88" fill="#fbbf24"/>
          <polygon points="44,32 48,18 56,30" fill="#fde047"/>
          <polygon points="76,32 72,18 64,30" fill="#fde047"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="21" fill="#ef4444"/>
          <ellipse cx="60" cy="57" rx="12" ry="7" fill="#fecaca"/>
          <g class="pet-eyes">
            <circle cx="51" cy="46" r="3.6" fill="#fef08a"/><circle cx="69" cy="46" r="3.6" fill="#fef08a"/>
            <circle cx="51" cy="46" r="1.8" fill="#1e293b"/><circle cx="69" cy="46" r="1.8" fill="#1e293b"/>
          </g>
          <path d="M 54 57 Q 60 62 66 57" fill="none" stroke="#7f1d1d" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "galaxy-axolotl":
        creature = `
          <path d="M 38 42 L 26 36 M 37 49 L 24 49 M 38 56 L 26 61" stroke="#db2777" stroke-width="4" stroke-linecap="round"/>
          <path d="M 82 42 L 94 36 M 83 49 L 96 49 M 82 56 L 94 61" stroke="#db2777" stroke-width="4" stroke-linecap="round"/>
          ${suitTorso}
          <ellipse cx="60" cy="51" rx="22" ry="19" fill="#f9a8d4"/>
          <g class="pet-eyes">
            <circle cx="50" cy="47" r="3.4" fill="#1e293b"/><circle cx="70" cy="47" r="3.4" fill="#1e293b"/>
            <circle cx="51" cy="46" r="1.1" fill="#fff"/><circle cx="71" cy="46" r="1.1" fill="#fff"/>
          </g>
          <path d="M 53 55 Q 60 62 67 55" fill="none" stroke="#831843" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "quantum-koala":
        creature = `
          <circle cx="37" cy="46" r="11" fill="#94a3b8"/>
          <circle cx="83" cy="46" r="11" fill="#94a3b8"/>
          <circle cx="37" cy="46" r="6" fill="#e2e8f0"/>
          <circle cx="83" cy="46" r="6" fill="#e2e8f0"/>
          ${suitTorso}
          <circle cx="60" cy="51" r="20" fill="#cbd5e1"/>
          <g class="pet-eyes">
            <circle cx="51" cy="47" r="3.2" fill="#1e293b"/><circle cx="69" cy="47" r="3.2" fill="#1e293b"/>
          </g>
          <ellipse cx="60" cy="53" rx="4.5" ry="6" fill="#334155"/>
        `;
        break;

      case "solar-lion":
        creature = `
          <circle cx="60" cy="50" r="27" fill="#d97706"/>
          <circle cx="42" cy="32" r="6" fill="#f59e0b"/>
          <circle cx="78" cy="32" r="6" fill="#f59e0b"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="19" fill="#fcd34d"/>
          <g class="pet-eyes">
            <circle cx="52" cy="47" r="3.4" fill="#1e293b"/><circle cx="68" cy="47" r="3.4" fill="#1e293b"/>
            <circle cx="53" cy="46" r="1.1" fill="#fff"/><circle cx="69" cy="46" r="1.1" fill="#fff"/>
          </g>
          <polygon points="57,52 63,52 60,56" fill="#78350f"/>
          <path d="M 55 58 Q 60 62 65 58" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "starlight-unicorn":
        creature = `
          <polygon points="55,30 65,30 60,10" fill="#fde047" stroke="#f472b6" stroke-width="1.5"/>
          <polygon points="41,38 45,23 53,33" fill="#f472b6"/>
          <polygon points="79,38 75,23 67,33" fill="#38bdf8"/>
          ${suitTorso}
          <circle cx="60" cy="51" r="20" fill="#f8fafc"/>
          <ellipse cx="60" cy="58" rx="12" ry="7" fill="#fbcfe8"/>
          <g class="pet-eyes">
            <circle cx="52" cy="47" r="3.5" fill="#4c1d95"/><circle cx="68" cy="47" r="3.5" fill="#4c1d95"/>
            <circle cx="53" cy="46" r="1.2" fill="#fff"/><circle cx="69" cy="46" r="1.2" fill="#fff"/>
          </g>
          <path d="M 55 58 Q 60 62 65 58" fill="none" stroke="#831843" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "shop-pet-otter":
        creature = `
          <circle cx="40" cy="38" r="7" fill="#78350f"/>
          <circle cx="80" cy="38" r="7" fill="#78350f"/>
          ${suitTorso}
          <ellipse cx="60" cy="52" rx="22" ry="18" fill="#a16207"/>
          <ellipse cx="60" cy="56" rx="15" ry="11" fill="#fef3c7"/>
          <g class="pet-eyes">
            <circle cx="51" cy="48" r="3.4" fill="#1e293b"/><circle cx="69" cy="48" r="3.4" fill="#1e293b"/>
            <circle cx="52" cy="47" r="1.1" fill="#fff"/><circle cx="70" cy="47" r="1.1" fill="#fff"/>
          </g>
          <ellipse cx="60" cy="54" rx="4.2" ry="2.8" fill="#1e293b"/>
          <path d="M 55 59 Q 60 63 65 59" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "shop-pet-redpanda":
        creature = `
          <polygon points="36,39 40,21 53,33" fill="#c2410c"/>
          <polygon points="84,39 80,21 67,33" fill="#c2410c"/>
          <polygon points="39,37 42,26 49,33" fill="#fff7ed"/>
          <polygon points="81,37 78,26 71,33" fill="#fff7ed"/>
          ${suitTorso}
          <ellipse cx="60" cy="51" rx="22" ry="19" fill="#ea580c"/>
          <ellipse cx="50" cy="51" rx="6" ry="5" fill="#7c2d12"/>
          <ellipse cx="70" cy="51" rx="6" ry="5" fill="#7c2d12"/>
          <ellipse cx="60" cy="58" rx="11" ry="8" fill="#fff7ed"/>
          <g class="pet-eyes">
            <circle cx="51" cy="49" r="3.2" fill="#0f172a"/><circle cx="69" cy="49" r="3.2" fill="#0f172a"/>
            <circle cx="52" cy="48" r="1.1" fill="#fff"/><circle cx="70" cy="48" r="1.1" fill="#fff"/>
          </g>
          <ellipse cx="60" cy="55" rx="3.2" ry="2.2" fill="#0f172a"/>
        `;
        break;

      case "shop-pet-chameleon":
        creature = `
          <path d="M 78 86 Q 102 82 96 64 Q 90 54 82 64" fill="none" stroke="#10b981" stroke-width="5" stroke-linecap="round"/>
          ${suitTorso}
          <ellipse cx="60" cy="52" rx="22" ry="18" fill="#34d399" stroke="#22d3ee" stroke-width="2"/>
          <circle cx="48" cy="46" r="7" fill="#a7f3d0" stroke="#059669" stroke-width="1.8"/>
          <circle cx="72" cy="46" r="7" fill="#a7f3d0" stroke="#059669" stroke-width="1.8"/>
          <g class="pet-eyes">
            <circle cx="48" cy="46" r="3.2" fill="#1e293b"/><circle cx="72" cy="46" r="3.2" fill="#1e293b"/>
            <circle cx="49" cy="45" r="1" fill="#fff"/><circle cx="73" cy="45" r="1" fill="#fff"/>
          </g>
          <path d="M 53 58 Q 60 63 67 58" fill="none" stroke="#065f46" stroke-width="2" stroke-linecap="round"/>
        `;
        break;

      case "shop-pet-phoenix":
        creature = `
          <polygon points="50,32 60,12 70,32" fill="#fbbf24"/>
          <polygon points="40,42 26,32 36,54" fill="#f43f5e"/>
          <polygon points="80,42 94,32 84,54" fill="#f43f5e"/>
          ${suitTorso}
          <circle cx="60" cy="51" r="20" fill="#fb923c" stroke="#fde047" stroke-width="2"/>
          <g class="pet-eyes">
            <circle cx="51" cy="47" r="3.4" fill="#1e293b"/><circle cx="69" cy="47" r="3.4" fill="#1e293b"/>
            <circle cx="52" cy="46" r="1.2" fill="#fff"/><circle cx="70" cy="46" r="1.2" fill="#fff"/>
          </g>
          <polygon points="56,52 64,52 60,59" fill="#fef08a"/>
        `;
        break;

      default:
        if (EXTRA_PET_SPECS[petId]) {
          creature = renderParametricPet(EXTRA_PET_SPECS[petId], suitTorso);
          break;
        }
        // astro-pup
        creature = `
          <ellipse cx="38" cy="48" rx="9" ry="15" transform="rotate(-15 38 48)" fill="#92400e"/>
          <ellipse cx="82" cy="48" rx="9" ry="15" transform="rotate(15 82 48)" fill="#92400e"/>
          ${suitTorso}
          <circle cx="60" cy="50" r="22" fill="#d97706"/>
          <ellipse cx="60" cy="56" rx="12" ry="9" fill="#fde68a"/>
          <g class="pet-eyes">
            <circle cx="52" cy="46" r="3.5" fill="#1e293b"/><circle cx="68" cy="46" r="3.5" fill="#1e293b"/>
            <circle cx="53" cy="45" r="1.2" fill="#fff"/><circle cx="69" cy="45" r="1.2" fill="#fff"/>
          </g>
          <ellipse cx="60" cy="53" rx="4" ry="2.8" fill="#1e293b"/>
          <path d="M 55 58 Q 60 63 65 58" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
        `;
    }

    const helmetGlass =
      hat.id === "hat-none"
        ? `<circle cx="60" cy="50" r="27" fill="#bae6fd" fill-opacity="0.22" stroke="#e0f2fe" stroke-width="2.2"/>`
        : "";

    const petDefsBlock = petDefs.length > 0 ? `<defs>${petDefs.join("")}</defs>` : "";
    return `
      <svg viewBox="0 0 120 112" class="pet-svg ${animClass}" aria-hidden="true">
        ${petDefsBlock}
        ${renderPetAura(aura)}
        <g class="pet-body">
          ${creature}
          ${helmetGlass}
          ${renderPetHat(hat.id)}
        </g>
      </svg>
    `;
  }

  function renderBoss(level) {
    const bosses = [
      // Level 1: Meteor Crab
      `
        <ellipse cx="60" cy="62" rx="34" ry="24" fill="#ea580c" stroke="#fff" stroke-width="2.5"/>
        <circle cx="46" cy="54" r="6" fill="#fef08a"/><circle cx="74" cy="54" r="6" fill="#fef08a"/>
        <circle cx="46" cy="54" r="2.5" fill="#0f172a"/><circle cx="74" cy="54" r="2.5" fill="#0f172a"/>
        <path d="M 22 44 Q 10 24 28 28 Q 34 38 30 48 Z" fill="#f97316" stroke="#fff" stroke-width="2"/>
        <path d="M 98 44 Q 110 24 92 28 Q 86 38 90 48 Z" fill="#f97316" stroke="#fff" stroke-width="2"/>
        <path d="M 46 72 L 54 67 L 60 73 L 66 67 L 74 72" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
      `,
      // Level 2: Laser Cyclops
      `
        <polygon points="34,34 24,14 48,26" fill="#a855f7"/>
        <polygon points="86,34 96,14 72,26" fill="#a855f7"/>
        <circle cx="60" cy="58" r="32" fill="#7c3aed" stroke="#fff" stroke-width="2.5"/>
        <circle cx="60" cy="50" r="14" fill="#fef08a" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="60" cy="50" r="6" fill="#ef4444"/>
        <path d="M 44 74 Q 60 66 76 74" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      `,
      // Level 3: Void Kraken
      `
        <path d="M 26 60 C 26 24, 94 24, 94 60 Z" fill="#0284c7" stroke="#fff" stroke-width="2.5"/>
        <path d="M 32 60 Q 26 86 36 94 M 48 60 Q 46 88 54 96 M 72 60 Q 74 88 66 96 M 88 60 Q 94 86 84 94"
          fill="none" stroke="#38bdf8" stroke-width="6" stroke-linecap="round"/>
        <circle cx="47" cy="48" r="5" fill="#fde047"/><circle cx="73" cy="48" r="5" fill="#fde047"/>
        <circle cx="47" cy="48" r="2" fill="#0f172a"/><circle cx="73" cy="48" r="2" fill="#0f172a"/>
      `,
      // Level 4: Cyber Mech
      `
        <rect x="28" y="26" width="64" height="62" rx="12" fill="#334155" stroke="#38bdf8" stroke-width="3"/>
        <rect x="38" y="42" width="44" height="14" rx="4" fill="#0f172a" stroke="#f43f5e" stroke-width="2"/>
        <circle cx="49" cy="49" r="4" fill="#f43f5e"/><circle cx="71" cy="49" r="4" fill="#f43f5e"/>
        <line x1="60" y1="26" x2="60" y2="12" stroke="#fde047" stroke-width="3"/>
        <circle cx="60" cy="11" r="5" fill="#f43f5e"/>
        <rect x="42" y="68" width="36" height="8" rx="3" fill="#94a3b8"/>
      `,
      // Level 5: Galaxy Overlord
      `
        <path d="M 28 32 L 38 12 L 50 26 L 60 8 L 70 26 L 82 12 L 92 32 Z" fill="#fbbf24" stroke="#fff" stroke-width="2"/>
        <circle cx="60" cy="60" r="31" fill="#be123c" stroke="#fde047" stroke-width="3"/>
        <polygon points="40,52 54,56 44,60" fill="#fde047"/>
        <polygon points="80,52 66,56 76,60" fill="#fde047"/>
        <path d="M 44 74 Q 60 64 76 74" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      `
    ];
    const idx = Math.max(0, Math.min(bosses.length - 1, (level || 1) - 1));
    return `<svg viewBox="0 0 120 108" aria-hidden="true">${bosses[idx]}</svg>`;
  }

  let crateGradientUid = 0;

  function renderShipCrate(shipId, opened) {
    const palettes = {
      "comet-cruiser":  { top: "#7dd3fc", body: "#0284c7", deep: "#0f172a", trim: "#fde047", glow: "#38bdf8", spark: "#bae6fd" },
      "nova-rocket":    { top: "#fb7185", body: "#e11d48", deep: "#1e1b4b", trim: "#fde047", glow: "#f43f5e", spark: "#fef08a" },
      "star-dart":      { top: "#67e8f9", body: "#2563eb", deep: "#0f172a", trim: "#38bdf8", glow: "#22d3ee", spark: "#ffffff" },
      "saucer-zing":    { top: "#e879f9", body: "#7e22ce", deep: "#1e1b4b", trim: "#67e8f9", glow: "#c084fc", spark: "#f5d0fe" },
      "astro-blimp":    { top: "#5eead4", body: "#0d9488", deep: "#0f172a", trim: "#fef08a", glow: "#2dd4bf", spark: "#ccfbf1" },
      "twin-pod":       { top: "#fdba74", body: "#ea580c", deep: "#1e1b4b", trim: "#fde047", glow: "#fb923c", spark: "#ffedd5" },
      "hyper-wing":     { top: "#93c5fd", body: "#4f46e5", deep: "#0f172a", trim: "#22d3ee", glow: "#818cf8", spark: "#67e8f9" },
      "solar-sailer":   { top: "#fde047", body: "#d97706", deep: "#271406", trim: "#ffffff", glow: "#fbbf24", spark: "#fef9c3" },
      "meteor-tank":    { top: "#cbd5e1", body: "#475569", deep: "#0f172a", trim: "#fb923c", glow: "#94a3b8", spark: "#fde047" },
      "quantum-orb":    { top: "#67e8f9", body: "#0891b2", deep: "#1e1b4b", trim: "#e879f9", glow: "#22d3ee", spark: "#f472b6" },
      "trident-jet":    { top: "#6ee7b7", body: "#059669", deep: "#064e3b", trim: "#fef08a", glow: "#34d399", spark: "#a7f3d0" },
      "nebula-whale":   { top: "#c4b5fd", body: "#6d28d9", deep: "#1e1b4b", trim: "#f472b6", glow: "#a78bfa", spark: "#fbcfe8" },
      "omega-shuttle":  { top: "#e2e8f0", body: "#334155", deep: "#090d1e", trim: "#38bdf8", glow: "#60a5fa", spark: "#bae6fd" },
      "galaxy-dragon":     { top: "#f472b6", body: "#be123c", deep: "#1e1b4b", trim: "#fbbf24", glow: "#ec4899", spark: "#fde047" },
      "cosmic-crown":      { top: "#fef08a", body: "#9333ea", deep: "#1e1b4b", trim: "#67e8f9", glow: "#fbbf24", spark: "#ffffff" },
      "bp-ship-pegasus":   { top: "#fde047", body: "#0284c7", deep: "#1e1b4b", trim: "#ffffff", glow: "#38bdf8", spark: "#fef08a" },
      "bp-ship-serpent":   { top: "#e879f9", body: "#5b21b6", deep: "#090d1e", trim: "#22d3ee", glow: "#c084fc", spark: "#67e8f9" },
      "bp-ship-chrono":    { top: "#7dd3fc", body: "#2563eb", deep: "#1e1b4b", trim: "#fde047", glow: "#38bdf8", spark: "#f472b6" },
      "bp-ship-titanx":    { top: "#fb7185", body: "#9f1239", deep: "#0f172a", trim: "#fde047", glow: "#f43f5e", spark: "#bae6fd" },
      "bp-ship-celestial": { top: "#ffffff", body: "#7c3aed", deep: "#1e1b4b", trim: "#fde047", glow: "#f472b6", spark: "#67e8f9" }
    };
    const pal = palettes[shipId] || palettes["nova-rocket"];
    const uid = ++crateGradientUid;
    const bodyGradId = `crateBodyGrad_${uid}`;
    const lidGradId = `crateLidGrad_${uid}`;
    const auraId = `crateAuraGrad_${uid}`;

    const lidOffset = opened ? -8 : 0;
    const beamOverlay = opened
      ? `
        <polygon points="30,44 90,44 106,12 14,12" fill="${pal.trim}" opacity="0.34"/>
        <line x1="25" y1="45" x2="95" y2="45" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
      `
      : "";

    const lockCore = opened
      ? `<circle cx="60" cy="65" r="10" fill="#fef08a" stroke="#ffffff" stroke-width="2"/>
         <path d="M 55 65 L 59 69 L 66 61" fill="none" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<polygon points="60,51 74,65 60,79 46,65" fill="#0f172a" stroke="${pal.trim}" stroke-width="2.4"/>
         <text x="60" y="70" text-anchor="middle" font-size="14" font-weight="900" fill="#ffffff">?</text>`;

    return `
      <svg viewBox="0 0 120 112" class="crate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${bodyGradId}" x1="12%" y1="15%" x2="88%" y2="92%">
            <stop offset="0%" stop-color="${pal.top}"/>
            <stop offset="48%" stop-color="${pal.body}"/>
            <stop offset="100%" stop-color="${pal.deep}"/>
          </linearGradient>
          <linearGradient id="${lidGradId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${pal.top}"/>
            <stop offset="100%" stop-color="${pal.body}"/>
          </linearGradient>
          <radialGradient id="${auraId}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${pal.glow}" stop-opacity="0.62"/>
            <stop offset="100%" stop-color="${pal.glow}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle class="crate-aura-glow" cx="60" cy="58" r="48" fill="url(#${auraId})"/>
        <ellipse cx="60" cy="96" rx="34" ry="6" fill="${pal.glow}" opacity="0.36"/>
        ${beamOverlay}
        <!-- Crate Lower Hull -->
        <rect x="22" y="42" width="76" height="49" rx="10" fill="url(#${bodyGradId})" stroke="#ffffff" stroke-width="2.4"/>
        <!-- Corner Steel Brackets & Rivets -->
        <rect x="25" y="46" width="12" height="41" rx="4" fill="#0f172a" opacity="0.4"/>
        <rect x="83" y="46" width="12" height="41" rx="4" fill="#0f172a" opacity="0.4"/>
        <circle cx="31" cy="52" r="2.2" fill="${pal.trim}"/>
        <circle cx="89" cy="52" r="2.2" fill="${pal.trim}"/>
        <circle cx="31" cy="81" r="2.2" fill="${pal.trim}"/>
        <circle cx="89" cy="81" r="2.2" fill="${pal.trim}"/>
        <!-- Neon Hardware Seam -->
        <rect x="26" y="43" width="68" height="4" rx="2" fill="${pal.glow}" opacity="0.9"/>
        <!-- Top Armored Lid -->
        <g transform="translate(0, ${lidOffset})">
          <path d="M 24 27 L 96 27 L 101 42 L 19 42 Z" fill="url(#${lidGradId})" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/>
          <rect x="44" y="24" width="32" height="6" rx="3" fill="${pal.trim}" stroke="#0f172a" stroke-width="1.5"/>
          <line x1="34" y1="35" x2="48" y2="35" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
          <line x1="72" y1="35" x2="86" y2="35" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
        </g>
        <!-- Center Lock Core -->
        ${lockCore}
        <!-- Orbiting Hardware Sparkles -->
        <g class="crate-sparkles-layer">
          <path class="egg-sparkle s1" d="M 16 30 L 17.8 34.2 L 22 36 L 17.8 37.8 L 16 42 L 14.2 37.8 L 10 36 L 14.2 34.2 Z" fill="${pal.spark}"/>
          <path class="egg-sparkle s2" d="M 103 26 L 104.6 29.9 L 108.5 31.5 L 104.6 33.1 L 103 37 L 101.4 33.1 L 97.5 31.5 L 101.4 29.9 Z" fill="#fef08a"/>
          <path class="egg-sparkle s3" d="M 104 72 L 105.4 75.6 L 109 77 L 105.4 78.4 L 104 82 L 102.6 78.4 L 99 77 L 102.6 75.6 Z" fill="${pal.spark}"/>
          <path class="egg-sparkle s4" d="M 15 73 L 16.3 76.2 L 19.5 77.5 L 16.3 78.8 L 15 82 L 13.7 78.8 L 10.5 77.5 L 13.7 76.2 Z" fill="#67e8f9"/>
          <circle class="egg-sparkle s2" cx="29" cy="18" r="2" fill="#ffffff"/>
          <circle class="egg-sparkle s3" cx="91" cy="17" r="1.9" fill="${pal.trim}"/>
        </g>
      </svg>
    `;
  }

  return { renderShip, renderPet, renderEgg, renderShipCrate, renderBoss };
})();
