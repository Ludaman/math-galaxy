// Mini-Game 15: Gate Blitz (Deterministic Lane Shooter + Interactive Level Builder - Test Lab Only)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "gate-blitz",
  title: "Gate Blitz",
  icon: "🚧",
  tagline: "Slide left/right & auto-fire forward through multiplier gates, crates, weapon drops & 5 scaling enemy types — plus a Level Builder!",
  controlsHint: "Drag Left/Right (or A/D / Arrows) • Character Auto-Shoots Forward",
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
    let zaps = [];
    let floatTexts = [];
    let scrollY = 0;
    let elapsed = 0;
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
    let editBtnRect = null;

    function cloneLevel(lv) {
      return LEVELS.parseLevelText(LEVELS.serializeLevelText(lv));
    }

    function resolveInitialLevel() {
      const opts = (api.getLaunchOpts && api.getLaunchOpts()) || extraOpts || {};
      const builtins = LEVELS.getBuiltinLevels();
      const custom = LEVELS.loadCustomLevels();
      if (opts.customLevel) {
        return { level: cloneLevel(opts.customLevel), isBuilder: false };
      }
      if (opts.scenarioId === "builder") {
        const starter = custom[0] ? cloneLevel(custom[0]) : cloneLevel(builtins[0]);
        if (!custom[0]) {
          starter.id = "custom-mission-1";
          starter.title = "My Custom Level";
          starter.icon = "🛠️";
        }
        return { level: starter, isBuilder: true };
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

    function startLevel(lvObj, fromBuilder) {
      activeLevel = cloneLevel(lvObj);
      cameFromBuilder = Boolean(fromBuilder);
      mode = "play";
      hideBuilderDom();

      rng = LEVELS.createSeededRng(activeLevel.seed || 101);
      const g = getBridgeGeom();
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
      zaps = [];
      floatTexts = [];
      scrollY = 0;
      elapsed = 0;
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
      editBtnRect = cameFromBuilder ? { x: w - 84, y: 58, w: 72, h: 24 } : null;

      api.setScore(0);
    }

    function hideBuilderDom() {
      if (builderOverlay && builderOverlay.parentNode) {
        builderOverlay.parentNode.removeChild(builderOverlay);
      }
      builderOverlay = null;
    }

    function openBuilderMode() {
      mode = "builder";
      over = false;
      const container = api.getContainer ? api.getContainer() : null;
      if (!container) return;
      renderBuilderDom(container);
    }

    function renderBuilderDom(container) {
      hideBuilderDom();
      const builtins = LEVELS.getBuiltinLevels();
      const customList = LEVELS.loadCustomLevels();
      const lv = builderLevel || cloneLevel(builtins[0]);
      builderLevel = lv;

      const wrap = document.createElement("div");
      wrap.className = "gb-builder-overlay";

      const stats = LEVELS.estimateLevelStats(lv);
      const allPresets = [
        ...builtins.map((b) => ({ group: "Built-in", lv: b })),
        ...customList.map((c) => ({ group: "Saved Custom", lv: c }))
      ];

      const presetOptsHtml = allPresets
        .map(
          (item) =>
            `<option value="${item.lv.id}" ${item.lv.id === lv.id ? "selected" : ""}>[${item.group}] ${item.lv.icon || "🗺️"} ${item.lv.title}</option>`
        )
        .join("");

      const enemyOptsHtml = Object.values(ENEMY_TYPES)
        .map((e) => `<option value="${e.id}">${e.icon} ${e.label} (${e.hpMult}x base)</option>`)
        .join("");

      const weaponOptsHtml = LEVELS.WEAPON_CATALOG.filter((wp) => wp.id !== "blaster")
        .map((wp) => `<option value="${wp.id}">${wp.icon} ${wp.label}</option>`)
        .join("");

      const defaultNextT =
        lv.events.length > 0 ? Number((lv.events[lv.events.length - 1].t + 1.8).toFixed(1)) : 0.0;

      wrap.innerHTML = `
        <div class="gb-builder-card">
          <div class="gb-builder-head">
            <div>
              <h3>🛠️ Gate Blitz Level Builder</h3>
              <div class="gb-stats-pill" id="gb-stats-pill">~${stats.durationSec}s • Total HP: ${stats.totalHp} • Enemies: ${stats.enemyCount} • Est. Max Squad: ${stats.estPeakSquad}x • ${stats.byteSize} B</div>
            </div>
            <div class="gb-head-actions">
              <button type="button" class="primary-btn gb-playtest-btn" id="gb-playtest-btn">▶ Playtest</button>
              <button type="button" class="secondary-btn" id="gb-save-btn">💾 Save Local</button>
            </div>
          </div>

          <div class="gb-row gb-meta-row">
            <label>Load:
              <select id="gb-preset-select">
                ${presetOptsHtml}
                <option value="__new__">➕ New Blank Level</option>
              </select>
            </label>
            <label>Name:
              <input id="gb-title-input" type="text" maxlength="40" value="${lv.title.replace(/"/g, "&quot;")}" />
            </label>
            <label>Seed:
              <input id="gb-seed-input" type="number" min="1" max="999999" value="${lv.seed}" style="width:76px;" />
            </label>
            <button type="button" class="ghost-btn" id="gb-delete-btn" title="Delete custom level">🗑️</button>
          </div>

          <div class="gb-palette">
            <div class="gb-palette-timing">
              <label>Time (s): <input id="gb-ev-time" type="number" step="0.5" min="0" max="300" value="${defaultNextT}" style="width:68px;" /></label>
              <button type="button" class="ghost-btn" id="gb-time-plus">+1.5s</button>
              <label>Lane:
                <select id="gb-ev-lane">
                  <option value="L">Left</option>
                  <option value="C" selected>Center</option>
                  <option value="R">Right</option>
                </select>
              </label>
            </div>

            <div class="gb-tool-grid">
              <div class="gb-tool-box">
                <strong>✖️ Boost Gate</strong>
                <div class="gb-tool-controls">
                  <select id="gb-gate-expr">
                    <option value="+2">+2</option>
                    <option value="+4">+4</option>
                    <option value="+6">+6</option>
                    <option value="x2">×2</option>
                    <option value="x3">×3</option>
                  </select>
                  <button type="button" class="ghost-btn" id="gb-add-gate">+ Add</button>
                </div>
              </div>

              <div class="gb-tool-box">
                <strong>➖ Subtraction</strong>
                <div class="gb-tool-controls">
                  <select id="gb-sub-expr">
                    <option value="-2">−2</option>
                    <option value="-4">−4</option>
                    <option value="-6">−6</option>
                    <option value="/2">÷2</option>
                  </select>
                  <button type="button" class="ghost-btn" id="gb-add-sub">+ Add</button>
                </div>
              </div>

              <div class="gb-tool-box">
                <strong>🚧 Roadblock Scenery</strong>
                <div class="gb-tool-controls">
                  <select id="gb-box-prop">
                    ${(LEVELS.PROP_CATALOG || []).map((p) => `<option value="${p.id}">${p.icon} ${p.label}</option>`).join("")}
                  </select>
                  <input id="gb-box-hp" type="number" min="5" max="500" value="30" style="width:54px;" title="Roadblock HP" />
                  <select id="gb-box-drop">
                    <option value="none">No Drop</option>
                    <option value="squad:+2">+2 Army</option>
                    <option value="squad:+4">+4 Army</option>
                    ${LEVELS.WEAPON_CATALOG.filter((wp) => wp.id !== "blaster").map((wp) => `<option value="weapon:${wp.id}">${wp.icon} ${wp.label}</option>`).join("")}
                  </select>
                  <button type="button" class="ghost-btn" id="gb-add-box">+ Add</button>
                </div>
              </div>

              <div class="gb-tool-box">
                <strong>🔫 Weapon Crate</strong>
                <div class="gb-tool-controls">
                  <select id="gb-weapon-id">${weaponOptsHtml}</select>
                  <input id="gb-weapon-hp" type="number" min="5" max="500" value="35" style="width:54px;" title="Weapon Crate HP" />
                  <button type="button" class="ghost-btn" id="gb-add-weapon">+ Add</button>
                </div>
              </div>

              <div class="gb-tool-box gb-tool-wide">
                <strong>👾 Enemy Wave (5 Types)</strong>
                <div class="gb-tool-controls">
                  <select id="gb-enemy-type">${enemyOptsHtml}</select>
                  <label>Qty:<input id="gb-enemy-count" type="number" min="1" max="15" value="4" style="width:46px;" /></label>
                  <label>HP:<input id="gb-enemy-hp" type="number" min="4" max="2000" value="20" style="width:56px;" /></label>
                  <button type="button" class="ghost-btn" id="gb-add-wave">+ Add</button>
                </div>
              </div>

              <div class="gb-tool-box">
                <strong>📈 HP Scaling</strong>
                <div class="gb-tool-controls">
                  <input id="gb-hp-mult" type="number" step="0.2" min="1.0" max="10" value="1.6" style="width:56px;" />
                  <button type="button" class="ghost-btn" id="gb-add-hp">+ Add</button>
                </div>
              </div>
            </div>
          </div>

          <div class="gb-timeline-head">
            <strong>📋 Level Timeline (${lv.events.length} items)</strong>
            <button type="button" class="ghost-btn" id="gb-clear-events">Clear All</button>
          </div>
          <div class="gb-timeline-list" id="gb-timeline-list"></div>

          <div class="gb-io-section">
            <div class="gb-io-actions">
              <button type="button" class="ghost-btn" id="gb-export-btn">📤 Export Text &amp; Copy</button>
              <button type="button" class="ghost-btn" id="gb-download-btn">⬇️ Download .txt</button>
              <button type="button" class="ghost-btn" id="gb-import-btn">📥 Load From Text</button>
              <span id="gb-builder-status" class="gb-status-msg"></span>
            </div>
            <textarea id="gb-level-text" class="gb-level-textarea" rows="5" aria-label="Level text definition">${LEVELS.serializeLevelText(lv)}</textarea>
          </div>
        </div>
      `;

      container.appendChild(wrap);
      builderOverlay = wrap;

      const q = (sel) => wrap.querySelector(sel);
      const on = (sel, evt, fn) => {
        const node = q(sel);
        if (node) node.addEventListener(evt, fn);
      };

      const setStatus = (msg) => {
        const el = q("#gb-builder-status");
        if (el) el.textContent = msg;
      };

      const syncMetaFromInputs = () => {
        const tNode = q("#gb-title-input");
        const sNode = q("#gb-seed-input");
        if (tNode && tNode.value.trim()) lv.title = tNode.value.trim();
        if (sNode && sNode.value) lv.seed = Math.max(1, parseInt(sNode.value, 10) || 101);
        if (!lv.id || LEVELS.getBuiltinLevels().some((b) => b.id === lv.id)) {
          const slug = lv.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom";
          lv.id = `custom-${slug}-${lv.seed % 1000}`;
        }
      };

      const refreshTimelineAndText = () => {
        lv.events.sort((a, b) => a.t - b.t);
        const st = LEVELS.estimateLevelStats(lv);
        const pill = q("#gb-stats-pill");
        if (pill) {
          pill.textContent = `~${st.durationSec}s • Total HP: ${st.totalHp} • Enemies: ${st.enemyCount} • Est. Max Squad: ${st.estPeakSquad}x • ${st.byteSize} B`;
        }
        const ta = q("#gb-level-text");
        if (ta) ta.value = LEVELS.serializeLevelText(lv);

        const listEl = q("#gb-timeline-list");
        if (!listEl) return;
        listEl.innerHTML = "";
        if (lv.events.length === 0) {
          listEl.innerHTML = `<div class="muted" style="padding:8px;">No events yet — add gates, boxes, weapons, enemies, or HP checkpoints above!</div>`;
          return;
        }
        lv.events.forEach((ev, idx) => {
          const row = document.createElement("div");
          row.className = "gb-ev-row";
          let badge = "";
          if (ev.kind === "gate") badge = `✖️ Gate [${ev.lane}] ${ev.op === "*" ? "×" : "+"}${ev.val}`;
          else if (ev.kind === "sub") badge = `➖ Sub [${ev.lane}] ${ev.op === "/" ? "÷" : "−"}${ev.val}`;
          else if (ev.kind === "box") badge = `🚧 ${ev.prop || "barrel"} [${ev.lane}] ${ev.hp}HP (${ev.drop})`;
          else if (ev.kind === "weapon") badge = `🔫 Weapon [${ev.lane}] ${ev.weaponId} (${ev.hp}HP)`;
          else if (ev.kind === "wave") {
            const spec = ENEMY_TYPES[ev.enemyType] || ENEMY_TYPES.grunt;
            badge = `${spec.icon} ${spec.label} [${ev.lane}] ×${ev.count} @ ${ev.hp}HP`;
          } else if (ev.kind === "hp") badge = `📈 HP Scale ×${Number(ev.mult).toFixed(2)}`;

          row.innerHTML = `
            <span class="gb-ev-time">@${Number(ev.t).toFixed(1)}s</span>
            <span class="gb-ev-label">${badge}</span>
            <div class="gb-ev-btns">
              <button type="button" class="ghost-btn" data-act="earlier" title="-0.5s">-0.5</button>
              <button type="button" class="ghost-btn" data-act="later" title="+0.5s">+0.5</button>
              <button type="button" class="ghost-btn" data-act="del" title="Remove">✕</button>
            </div>
          `;
          const btnEarlier = row.querySelector('[data-act="earlier"]');
          const btnLater = row.querySelector('[data-act="later"]');
          const btnDel = row.querySelector('[data-act="del"]');
          if (btnEarlier) {
            btnEarlier.addEventListener("click", () => {
              ev.t = Math.max(0, Number((ev.t - 0.5).toFixed(1)));
              refreshTimelineAndText();
            });
          }
          if (btnLater) {
            btnLater.addEventListener("click", () => {
              ev.t = Number((ev.t + 0.5).toFixed(1));
              refreshTimelineAndText();
            });
          }
          if (btnDel) {
            btnDel.addEventListener("click", () => {
              lv.events.splice(idx, 1);
              refreshTimelineAndText();
            });
          }
          listEl.appendChild(row);
        });
      };

      const readTimeAndLane = () => {
        const tNode = q("#gb-ev-time");
        const lNode = q("#gb-ev-lane");
        return {
          t: Math.max(0, Number(tNode && tNode.value) || 0),
          lane: (lNode && lNode.value) || "C"
        };
      };

      const bumpNextTime = () => {
        const elT = q("#gb-ev-time");
        if (elT) elT.value = Number((Number(elT.value || 0) + 1.5).toFixed(1));
      };

      on("#gb-time-plus", "click", bumpNextTime);

      on("#gb-add-gate", "click", () => {
        const { t, lane } = readTimeAndLane();
        const raw = (q("#gb-gate-expr") && q("#gb-gate-expr").value) || "+2";
        const op = raw.startsWith("x") ? "*" : "+";
        const val = Number(raw.slice(1)) || 2;
        lv.events.push({ t, kind: "gate", lane, op, val });
        bumpNextTime();
        refreshTimelineAndText();
      });

      on("#gb-add-sub", "click", () => {
        const { t, lane } = readTimeAndLane();
        const raw = (q("#gb-sub-expr") && q("#gb-sub-expr").value) || "-2";
        const op = raw.startsWith("/") ? "/" : "-";
        const val = Number(raw.slice(1)) || 2;
        lv.events.push({ t, kind: "sub", lane, op, val });
        bumpNextTime();
        refreshTimelineAndText();
      });

      on("#gb-add-box", "click", () => {
        const { t, lane } = readTimeAndLane();
        const hp = Math.max(5, Number(q("#gb-box-hp") && q("#gb-box-hp").value) || 30);
        const prop = (q("#gb-box-prop") && q("#gb-box-prop").value) || "barrel";
        const drop = (q("#gb-box-drop") && q("#gb-box-drop").value) || "none";
        lv.events.push({ t, kind: "box", lane, hp, prop, drop });
        bumpNextTime();
        refreshTimelineAndText();
      });

      on("#gb-add-weapon", "click", () => {
        const { t, lane } = readTimeAndLane();
        const weaponId = (q("#gb-weapon-id") && q("#gb-weapon-id").value) || "twin-pulse";
        const hp = Math.max(5, Number(q("#gb-weapon-hp") && q("#gb-weapon-hp").value) || 35);
        lv.events.push({ t, kind: "weapon", lane, weaponId, hp });
        bumpNextTime();
        refreshTimelineAndText();
      });

      on("#gb-add-wave", "click", () => {
        const { t, lane } = readTimeAndLane();
        const enemyType = (q("#gb-enemy-type") && q("#gb-enemy-type").value) || "grunt";
        const count = Math.max(1, Math.min(15, Number(q("#gb-enemy-count") && q("#gb-enemy-count").value) || 4));
        const hp = Math.max(4, Number(q("#gb-enemy-hp") && q("#gb-enemy-hp").value) || 20);
        lv.events.push({ t, kind: "wave", enemyType, lane, count, hp });
        bumpNextTime();
        refreshTimelineAndText();
      });

      on("#gb-add-hp", "click", () => {
        const { t } = readTimeAndLane();
        const mult = Math.max(0.5, Number(q("#gb-hp-mult") && q("#gb-hp-mult").value) || 1.5);
        lv.events.push({ t, kind: "hp", mult });
        refreshTimelineAndText();
      });

      on("#gb-clear-events", "click", () => {
        lv.events = [];
        refreshTimelineAndText();
      });

      on("#gb-preset-select", "change", (e) => {
        const picked = e.target.value;
        if (picked === "__new__") {
          builderLevel = {
            id: `custom-level-${Date.now() % 10000}`,
            title: "New Custom Level",
            icon: "🛠️",
            seed: 505,
            desc: "Custom layout",
            events: []
          };
          renderBuilderDom(container);
          return;
        }
        const match = [...builtins, ...LEVELS.loadCustomLevels()].find((x) => x.id === picked);
        if (match) {
          builderLevel = cloneLevel(match);
          renderBuilderDom(container);
        }
      });

      on("#gb-save-btn", "click", () => {
        syncMetaFromInputs();
        LEVELS.saveCustomLevel(lv);
        setStatus("Saved locally on this browser!");
        renderBuilderDom(container);
      });

      on("#gb-delete-btn", "click", () => {
        if (LEVELS.getBuiltinLevels().some((b) => b.id === lv.id)) {
          setStatus("Built-in templates cannot be deleted.");
          return;
        }
        LEVELS.deleteCustomLevel(lv.id);
        builderLevel = cloneLevel(builtins[0]);
        renderBuilderDom(container);
      });

      on("#gb-playtest-btn", "click", () => {
        syncMetaFromInputs();
        LEVELS.saveCustomLevel(lv);
        startLevel(lv, true);
      });

      on("#gb-export-btn", "click", () => {
        syncMetaFromInputs();
        const txt = LEVELS.serializeLevelText(lv);
        const ta = q("#gb-level-text");
        if (ta) ta.value = txt;
        if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(
            () => setStatus("Level text copied!"),
            () => setStatus("Text ready below to copy.")
          );
        } else {
          setStatus("Text ready below to copy.");
        }
      });

      on("#gb-download-btn", "click", () => {
        syncMetaFromInputs();
        const txt = LEVELS.serializeLevelText(lv);
        try {
          const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${lv.id || "gate-blitz-level"}.txt`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          setStatus("Downloaded .txt file!");
        } catch (_err) {
          setStatus("Copy text directly from box below.");
        }
      });

      on("#gb-import-btn", "click", () => {
        const ta = q("#gb-level-text");
        if (!ta || !ta.value.trim()) {
          setStatus("Paste level text first.");
          return;
        }
        builderLevel = LEVELS.parseLevelText(ta.value);
        renderBuilderDom(container);
      });

      refreshTimelineAndText();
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
          emitBurst(target.x, target.y, target.color, target.type === "boss" ? 22 : 7);
        } else {
          cratesBroken += 1;
          score += 30;
          emitBurst(target.x, target.y, "#fbbf24", 10);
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
        ? `Cleared ${activeLevel.title}! (${kills} defeated • ${player.squad}x squad left)`
        : reason || `Defeated on ${activeLevel.title}`;
      api.endRun(score, statusMsg, {
        mapId: activeLevel.id,
        timeSec: elapsed,
        completed: Boolean(won)
      });
    }

    function update(dt) {
      if (mode === "builder" || over || !player || !activeLevel) return;
      elapsed += dt;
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
      } else if (pointerActive && targetX !== null) {
        const dx = targetX - player.x;
        const step = Math.sign(dx) * Math.min(Math.abs(dx), 420 * dt);
        player.x += step;
        if (Math.abs(dx) > 2) player.bob += dt * 14;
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
                emitBurst(b.x, b.y, b.color, 8);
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

    function draw(c) {
      api.drawStarfield(c, w, h, stars, elapsed * 45);
      if (mode === "builder") return;

      const g = getBridgeGeom();

      // Bridge surface & 3 scrolling lanes
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.88)";
      c.fillRect(g.leftX, 0, g.bridgeW, h);

      c.strokeStyle = "rgba(56, 189, 248, 0.5)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(g.leftX, 0);
      c.lineTo(g.leftX, h);
      c.moveTo(g.rightX, 0);
      c.lineTo(g.rightX, h);
      c.stroke();

      c.strokeStyle = "rgba(148, 163, 184, 0.22)";
      c.lineWidth = 2;
      c.setLineDash([20, 28]);
      c.lineDashOffset = -scrollY;
      for (let lane = 1; lane <= 2; lane++) {
        const lx = g.leftX + g.laneW * lane;
        c.beginPath();
        c.moveTo(lx, 0);
        c.lineTo(lx, h);
        c.stroke();
      }
      c.setLineDash([]);
      c.restore();

      // Defense line
      c.strokeStyle = "rgba(56, 189, 248, 0.26)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(g.leftX, player.y + 18);
      c.lineTo(g.rightX, player.y + 18);
      c.stroke();

      // Colorful Glowing Oval Math Portals (+ / × = Grow Army, − / ÷ = Lose Army)
      const drawHpBar = (cx, topY, barW, hpVal, maxVal, fillCol) => {
        const pctHp = Math.max(0, Math.min(1, hpVal / Math.max(1, maxVal)));
        c.fillStyle = "rgba(2, 6, 23, 0.85)";
        c.fillRect(cx - barW * 0.5, topY, barW, 7);
        c.fillStyle = fillCol || "#ef4444";
        c.fillRect(cx - barW * 0.5 + 1, topY + 1, (barW - 2) * pctHp, 5);
        c.fillStyle = "#f8fafc";
        c.font = "bold 9px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "bottom";
        c.fillText(String(Math.ceil(hpVal)), cx, topY - 1);
      };

      for (let i = 0; i < gates.length; i++) {
        const gt = gates[i];
        const isGood = gt.kind === "gate";
        c.save();
        // Translucent colorful glowing oval
        c.fillStyle = isGood ? "rgba(16, 185, 129, 0.34)" : "rgba(239, 68, 68, 0.36)";
        c.strokeStyle = isGood ? "#4ade80" : "#f87171";
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(gt.x, gt.y, gt.w * 0.47, 17, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        c.strokeStyle = isGood ? "rgba(187, 247, 208, 0.65)" : "rgba(254, 202, 202, 0.65)";
        c.lineWidth = 1.4;
        c.beginPath();
        c.ellipse(gt.x, gt.y, gt.w * 0.41, 12, 0, 0, Math.PI * 2);
        c.stroke();

        c.fillStyle = "#ffffff";
        c.font = "bold 15px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(gt.label, gt.x, gt.y - 2);
        c.fillStyle = isGood ? "#bbf7d0" : "#fecaca";
        c.font = "bold 8px system-ui, sans-serif";
        c.fillText(isGood ? "ARMY BOOST" : "DANGER", gt.x, gt.y + 10);
        c.restore();
      }

      // Destructible Scenery Obstacles (Barrels, Fences, Walls, Wrecked Cars, Buses, Iron Gates, Weapon Lockers)
      for (let i = 0; i < boxes.length; i++) {
        const bx = boxes[i];
        const hasWeapon = bx.drop.startsWith("weapon:");
        const prop = bx.prop || "barrel";
        c.save();
        c.translate(bx.x, bx.y);
        const hw = bx.w * 0.5;
        const hh = bx.h * 0.5;

        if (bx.flash > 0) {
          c.fillStyle = "#fef08a";
          c.beginPath();
          c.roundRect(-hw, -hh, bx.w, bx.h, 6);
          c.fill();
        } else if (prop === "barrel") {
          for (const dx of [-hw * 0.42, hw * 0.42]) {
            c.fillStyle = "#dc2626";
            c.strokeStyle = "#fca5a5";
            c.lineWidth = 2;
            c.beginPath();
            c.ellipse(dx, 0, 12, 15, 0, 0, Math.PI * 2);
            c.fill();
            c.stroke();
            c.fillStyle = "#facc15";
            c.fillRect(dx - 9, -3, 18, 6);
          }
        } else if (prop === "fence") {
          c.fillStyle = "#78350f";
          c.fillRect(-hw, -4, bx.w, 8);
          c.fillStyle = "#facc15";
          for (let sx = -hw + 4; sx < hw - 4; sx += 14) {
            c.fillRect(sx, -hh + 3, 7, bx.h - 6);
          }
          c.strokeStyle = "#0f172a";
          c.lineWidth = 2;
          c.strokeRect(-hw, -hh + 2, bx.w, bx.h - 4);
        } else if (prop === "wall") {
          c.fillStyle = "#64748b";
          c.strokeStyle = "#cbd5e1";
          c.lineWidth = 2;
          c.fillRect(-hw, -hh + 3, bx.w, bx.h - 6);
          c.strokeRect(-hw, -hh + 3, bx.w, bx.h - 6);
          c.strokeStyle = "#334155";
          c.beginPath();
          c.moveTo(-hw, 0);
          c.lineTo(hw, 0);
          c.moveTo(0, -hh + 3);
          c.lineTo(0, 0);
          c.moveTo(-hw * 0.45, 0);
          c.lineTo(-hw * 0.45, hh - 3);
          c.moveTo(hw * 0.45, 0);
          c.lineTo(hw * 0.45, hh - 3);
          c.stroke();
        } else if (prop === "car" || prop === "bus") {
          const isBus = prop === "bus";
          c.fillStyle = "#0f172a";
          for (const wx of [-hw + 6, hw - 12]) {
            c.fillRect(wx, -hh - 2, 6, 8);
            c.fillRect(wx, hh - 6, 6, 8);
          }
          c.fillStyle = isBus ? "#ca8a04" : "#b45309";
          c.strokeStyle = isBus ? "#fde047" : "#fb923c";
          c.lineWidth = 2;
          c.beginPath();
          c.roundRect(-hw, -hh + 2, bx.w, bx.h - 4, 6);
          c.fill();
          c.stroke();
          // Cracked windshield & roof detail
          c.fillStyle = "#38bdf8";
          c.fillRect(-hw + 8, -hh + 6, bx.w - 16, 7);
          c.strokeStyle = "#0f172a";
          c.beginPath();
          c.moveTo(-6, -hh + 6);
          c.lineTo(4, -hh + 13);
          c.stroke();
        } else if (prop === "gate") {
          c.fillStyle = "#334155";
          c.strokeStyle = "#94a3b8";
          c.lineWidth = 2.5;
          c.fillRect(-hw, -hh + 4, bx.w, bx.h - 8);
          c.strokeRect(-hw, -hh + 4, bx.w, bx.h - 8);
          for (let gx = -hw + 8; gx < hw; gx += 10) {
            c.beginPath();
            c.moveTo(gx, -hh + 4);
            c.lineTo(gx, hh - 4);
            c.stroke();
          }
        } else {
          // Weapon Locker Crate
          c.fillStyle = "#312e81";
          c.strokeStyle = "#c084fc";
          c.lineWidth = 2.5;
          c.beginPath();
          c.roundRect(-hw, -hh, bx.w, bx.h, 7);
          c.fill();
          c.stroke();
        }

        if (hasWeapon) {
          const wSpec = WEAPONS[bx.drop.slice(7)];
          c.fillStyle = "#ffffff";
          c.font = "15px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(wSpec ? wSpec.icon : "🔫", 0, 1);
        } else if (bx.drop.startsWith("squad:")) {
          c.fillStyle = "#4ade80";
          c.font = "bold 10px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(`+${bx.drop.slice(7)} ARMY`, 0, 1);
        }
        c.restore();

        drawHpBar(bx.x, bx.y - hh - 9, Math.max(36, bx.w * 0.78), bx.hp, bx.maxHp, hasWeapon ? "#c084fc" : "#f59e0b");
      }

      // Collectible drops (Weapons or +Army Reinforcements)
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const isWep = d.drop.startsWith("weapon:");
        const wep = isWep ? WEAPONS[d.drop.slice(7)] : null;
        c.save();
        c.fillStyle = "rgba(15, 23, 42, 0.92)";
        c.strokeStyle = wep ? wep.color : "#4ade80";
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#ffffff";
        c.font = "13px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(wep ? wep.icon : "👥", d.x, d.y + 1);
        c.restore();
      }

      // 5 Expressive Alien Enemy Types + Health Bars
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        c.save();
        c.translate(en.x, en.y);
        const fill = en.flash > 0 ? "#ffffff" : en.color;

        if (en.type === "sprinter") {
          // Zapper Bug: wings + segmented body + pincers + glowing eyes
          c.fillStyle = "rgba(254, 240, 138, 0.55)";
          c.beginPath();
          c.ellipse(-en.r * 0.9, -2, en.r * 0.55, en.r * 0.3, -0.35, 0, Math.PI * 2);
          c.ellipse(en.r * 0.9, -2, en.r * 0.55, en.r * 0.3, 0.35, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = fill;
          c.strokeStyle = "#fef9c3";
          c.lineWidth = 1.8;
          c.beginPath();
          c.ellipse(0, 0, en.r * 0.78, en.r * 1.05, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          // Pincer mandibles pointing down toward player
          c.strokeStyle = "#fde047";
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(-4, en.r * 0.8);
          c.lineTo(-7, en.r * 1.25);
          c.moveTo(4, en.r * 0.8);
          c.lineTo(7, en.r * 1.25);
          c.stroke();
        } else if (en.type === "zigzag") {
          // Void Squid: dome + waving tentacles
          c.strokeStyle = fill;
          c.lineWidth = 2.4;
          for (let tIdx = -1; tIdx <= 1; tIdx++) {
            c.beginPath();
            c.moveTo(tIdx * 5, en.r * 0.3);
            c.lineTo(tIdx * 8 + Math.sin(en.phase + tIdx) * 3, en.r * 1.15);
            c.stroke();
          }
          c.fillStyle = fill;
          c.strokeStyle = "#e0f2fe";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, -2, en.r * 0.88, Math.PI, 0);
          c.lineTo(en.r * 0.88, en.r * 0.45);
          c.lineTo(-en.r * 0.88, en.r * 0.45);
          c.closePath();
          c.fill();
          c.stroke();
        } else if (en.type === "shield") {
          // Cyber Brute: horned armored monster
          c.fillStyle = "#e2e8f0";
          c.beginPath();
          c.moveTo(-en.r * 0.65, -en.r * 0.6);
          c.lineTo(-en.r * 1.05, -en.r * 1.2);
          c.lineTo(-en.r * 0.25, -en.r * 0.85);
          c.moveTo(en.r * 0.65, -en.r * 0.6);
          c.lineTo(en.r * 1.05, -en.r * 1.2);
          c.lineTo(en.r * 0.25, -en.r * 0.85);
          c.fill();
          c.fillStyle = fill;
          c.strokeStyle = "#e9d5ff";
          c.lineWidth = 2.4;
          c.beginPath();
          c.roundRect(-en.r * 0.92, -en.r * 0.82, en.r * 1.84, en.r * 1.64, 7);
          c.fill();
          c.stroke();
        } else if (en.type === "boss") {
          // Alien Mothership / War Boss: twin war horns, armored skull plates, 3 eyes & fangs
          c.fillStyle = "#fecaca";
          c.beginPath();
          c.moveTo(-en.r * 0.6, -en.r * 0.7);
          c.lineTo(-en.r * 1.15, -en.r * 1.25);
          c.lineTo(-en.r * 0.2, -en.r * 0.9);
          c.moveTo(en.r * 0.6, -en.r * 0.7);
          c.lineTo(en.r * 1.15, -en.r * 1.25);
          c.lineTo(en.r * 0.2, -en.r * 0.9);
          c.fill();
          c.fillStyle = fill;
          c.strokeStyle = "#fecaca";
          c.lineWidth = 3;
          c.beginPath();
          c.arc(0, 0, en.r, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          // Fangs
          c.fillStyle = "#ffffff";
          for (const fx of [-10, 0, 10]) {
            c.beginPath();
            c.moveTo(fx - 3, en.r * 0.35);
            c.lineTo(fx + 3, en.r * 0.35);
            c.lineTo(fx, en.r * 0.68);
            c.closePath();
            c.fill();
          }
        } else {
          // Slime Alien Grunt: antennae + lumpy alien head + toothy grin
          c.strokeStyle = "#bbf7d0";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(-5, -en.r * 0.75);
          c.lineTo(-9, -en.r * 1.25);
          c.moveTo(5, -en.r * 0.75);
          c.lineTo(9, -en.r * 1.25);
          c.stroke();
          c.fillStyle = fill;
          c.strokeStyle = "#dcfce7";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, 0, en.r, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = "#064e3b";
          c.fillRect(-6, 4, 12, 3);
        }

        // Alien glowing eyes
        c.fillStyle = en.type === "boss" || en.type === "sprinter" ? "#fef08a" : "#0f172a";
        if (en.type === "zigzag") {
          c.beginPath();
          c.arc(0, -1, 4.2, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#ef4444";
          c.beginPath();
          c.arc(0, -1, 1.8, 0, Math.PI * 2);
          c.fill();
        } else {
          const er = en.type === "boss" ? 4.2 : 2.6;
          c.beginPath();
          c.arc(-en.r * 0.35, -2, er, 0, Math.PI * 2);
          c.arc(en.r * 0.35, -2, er, 0, Math.PI * 2);
          c.fill();
          if (en.type === "boss") {
            c.beginPath();
            c.arc(0, -en.r * 0.35, 3.4, 0, Math.PI * 2);
            c.fill();
          }
        }
        c.restore();

        drawHpBar(
          en.x,
          en.y - en.r - 12,
          en.type === "boss" ? 68 : Math.max(26, en.r * 1.9),
          en.hp,
          en.maxHp,
          en.type === "boss" ? "#ef4444" : en.color
        );
      }

      // Bullets
      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        c.fillStyle = b.color;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
      }

      // Tesla arcs
      for (let i = 0; i < zaps.length; i++) {
        const z = zaps[i];
        c.save();
        c.strokeStyle = "#2dd4bf";
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(z.x1, z.y1);
        c.lineTo(z.x2, z.y2);
        c.stroke();
        c.restore();
      }

      // Particles
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        c.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        c.fill();
      }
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
        c.fillText(ft.text, ft.x, ft.y);
        c.restore();
      }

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
      if (cameFromBuilder) editBtnRect = { x: w - 84, y: 58, w: 72, h: 24 };
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function onPointerDown(x, y) {
      if (mode === "builder") return;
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

    function onPointerMove(x) {
      if (mode === "builder" || !pointerActive) return;
      targetX = x;
    }

    function onPointerUp() {
      pointerActive = false;
      targetX = null;
    }

    function getDebugState() {
      return {
        mode,
        levelId: activeLevel ? activeLevel.id : null,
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
      startCustomLevel: (lv) => startLevel(lv, true)
    };
  }
});
