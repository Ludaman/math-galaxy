// Cosmic Crash Junction 3D (Three.js Burnout-style Ramp & Single-Concept Stunt Game)
(function () {
  const SCENARIOS = [
    { id: "stack", icon: "🚗", label: "CAR STACK", goalText: "🎯 GOAL: Launch into the 10-Car Pyramid!" },
    { id: "roadway", icon: "🚦", label: "RUSH HOUR", goalText: "🎯 GOAL: T-Bone Cross Traffic + VIP Hauler!" },
    { id: "building", icon: "🏢", label: "NEON TOWER", goalText: "🎯 GOAL: Smash & Topple the Skyscraper!" },
    { id: "freeway", icon: "🛣️", label: "FREEWAY DROP", goalText: "🎯 GOAL: Pileup 4 Fast Opposing Lanes!" },
    { id: "train", icon: "🚂", label: "TRAIN CROSSING", goalText: "🎯 GOAL: Knock Cars Into the Express Train!" },
    { id: "cliff", icon: "🏔️", label: "CLIFF KNOCK-OFF", goalText: "🎯 GOAL: Blast Buses & Vans Over the Cliff!" }
  ];

  window.MiniGameLab.registerGame({
    id: "crash-junction",
    title: "Crash Junction 3D",
    icon: "💥",
    labOnly: true,
    tagline:
      "Three.js Burnout-style stunt ramp! Pick any of 6 Crash Junction scenarios in Test Lab (random for kids).",
    controlsHint: "Steer the Skyway & Aim the Ramp: ←/→ or Drag • Boost: ↑/W • Crashbreaker: Space / 💥",
    scenarios: SCENARIOS.map((s) => ({ id: s.id, icon: s.icon, label: s.label })),
    create(ctx, api, createOpts) {
      const DECK_Y = 3.0;
      const RAMP_TOP_Y = 6.2;
      const SKYWAY_START_Z = 108;
      const CURVE_START_Z = 86;
      const RAMP_START_Z = 26;
      const RAMP_END_Z = 12;
      const SKYWAY_HALF_W = 4.6;
      const RAMP_HALF_W = 3.85;
      const ARENA_X = 34;
      const ARENA_Z_MIN = -48;
      const ARENA_Z_MAX = 10;
      const CLIFF_HALF_X = 20;
      const CLIFF_MIN_Z = -32;
      const CHAOS_DURATION = 11.5;

      const ROADWAY_LANES = [
        { z: -6.0, dir: 1, speed: 12.0 },
        { z: -13.0, dir: -1, speed: 13.0 },
        { z: -20.5, dir: 1, speed: 12.6 },
        { z: -28.0, dir: -1, speed: 13.8 },
        { z: -35.0, dir: 1, speed: 12.4 }
      ];

      const FREEWAY_LANES = [
        { z: -8.0, dir: 1, speed: 15.0 },
        { z: -15.0, dir: 1, speed: 17.5 },
        { z: -24.0, dir: -1, speed: 17.8 },
        { z: -31.0, dir: -1, speed: 15.2 }
      ];

      const TRAIN_Z = -21.0;
      const MEDAL_THRESHOLDS = [
        { score: 950, icon: "🥇", label: "GOLD" },
        { score: 550, icon: "🥈", label: "SILVER" },
        { score: 250, icon: "🥉", label: "BRONZE" }
      ];

      const keys = { left: false, right: false, up: false, down: false, boost: false };
      const activePointers = new Map();

      let w = 360;
      let h = 520;
      let currentScenario = SCENARIOS[0];

      let renderer = null;
      let scene = null;
      let camera = null;
      let explosionLight = null;
      let worldGroup = null;
      let scenarioGroup = null;

      const createdGeometries = [];
      const createdMaterials = [];
      let sharedGeos = null;
      let sharedMats = null;

      let phase = "approach"; // "approach" | "airborne" | "crash" | "offtrack" | "done"
      let score = 0;
      let multiplier = 1;
      let crashTimer = CHAOS_DURATION;
      let settleTimer = 0;
      let offtrackTimer = 0;
      let failReason = "";
      let elapsed = 0;
      let trafficSpawnTimer = 0.7;
      let sfxCooldown = 0;
      let hitStopTimer = 0;
      let shakeMag = 0;
      let screenFlash = 0;
      let breakerCharge = 0;
      let breakerCount = 0;
      let smashCount = 0;
      let cliffDrops = 0;
      let trainHits = 0;

      let steerDrag = 0;
      let steerSmooth = 0;
      let boostHold = false;
      let hasManualSteered = false;
      let smokeTimer = 0;

      const camPos = { x: 0, y: 8, z: 108 };
      const camLook = { x: 0, y: 3, z: 74 };

      const player = {
        x: 0,
        y: DECK_Y + 0.72,
        z: SKYWAY_START_Z - 2,
        vx: 0,
        vy: 0,
        vz: -18,
        rx: 0,
        ry: 0,
        rz: 0,
        vrX: 0,
        vrY: 0,
        vrZ: 0,
        halfW: 1.05,
        halfH: 0.72,
        halfL: 2.0,
        fuel: 1.0,
        smashed: false,
        damagePoints: 0,
        damageLevel: 0,
        damageParts: null,
        baseColor: "#38bdf8",
        mesh: null,
        flameMesh: null
      };

      const train = {
        active: false,
        x: -60,
        speed: 30,
        cooldown: 2.4,
        halfLen: 15,
        mesh: null
      };

      const actors = [];
      const boostPads = [];
      const pathBlockers = [];
      const rings = [];
      const shockwaves = [];
      const particles = [];
      const popups = [];

      // Dead-straight 22m launch zone (z = 108..86), then smooth sweeping canyon bend (max 12 u/s lateral rate at full boost)
      function roadCenterX(z) {
        if (z <= RAMP_START_Z || z >= CURVE_START_Z) return 0;
        const u = (z - RAMP_START_Z) / (CURVE_START_Z - RAMP_START_Z);
        return Math.pow(Math.sin(u * Math.PI), 2) * 6.2;
      }

      function rampSurfaceY(z) {
        if (z >= RAMP_START_Z) return DECK_Y;
        if (z <= RAMP_END_Z) return RAMP_TOP_Y;
        const t = (RAMP_START_Z - z) / (RAMP_START_Z - RAMP_END_Z);
        return DECK_Y + t * (RAMP_TOP_Y - DECK_Y);
      }

      function trackGeo(geo) {
        createdGeometries.push(geo);
        return geo;
      }

      function trackMat(mat) {
        createdMaterials.push(mat);
        return mat;
      }

      function getMedalStatus(val) {
        for (const m of MEDAL_THRESHOLDS) {
          if (val >= m.score) return m;
        }
        return null;
      }

      function parseAccentColor() {
        const equipped = api.getEquipped ? api.getEquipped() || {} : {};
        const rewards = window.GAME_REWARDS || {};
        const trails = Array.isArray(rewards.shipTrails) ? rewards.shipTrails : [];
        const weapons = Array.isArray(rewards.shipWeapons) ? rewards.shipWeapons : [];
        const trail = trails.find((t) => t.id === equipped.shipTrailId);
        const weapon = weapons.find((wp) => wp.id === equipped.shipWeaponId);
        return {
          carHex: (trail && trail.color) || "#38bdf8",
          accentHex: (weapon && weapon.color) || "#f97316"
        };
      }

      function playSound(kind) {
        if (!api.sound || sfxCooldown > 0) return;
        if (kind === "smash") {
          api.sound.correct && api.sound.correct();
          sfxCooldown = 0.08;
        } else if (kind === "boom") {
          api.sound.unlock && api.sound.unlock();
          sfxCooldown = 0.14;
        } else if (kind === "click") {
          api.sound.click && api.sound.click();
          sfxCooldown = 0.06;
        } else if (kind === "wrong") {
          api.sound.wrong && api.sound.wrong();
          sfxCooldown = 0.12;
        }
      }

      function addPopup(text, worldX, worldY, worldZ, color, size) {
        popups.push({
          text,
          wx: worldX,
          wy: worldY,
          wz: worldZ,
          life: 1.2,
          maxLife: 1.2,
          color: color || "#fde047",
          size: size || 15
        });
        if (popups.length > 22) popups.shift();
      }

      function getActionButtonRect() {
        const bw = Math.min(184, Math.max(140, w * 0.44));
        const bh = 48;
        return { x: w - bw - 14, y: h - bh - 14, w: bw, h: bh };
      }

      function buildVehicleMesh(kind, bodyColorHex, roofColorHex, isVip) {
        if (!window.THREE || !sharedGeos) return null;
        const THREE = window.THREE;
        const g = new THREE.Group();
        const bodyMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: isVip ? "#facc15" : bodyColorHex,
            roughness: isVip ? 0.22 : 0.36,
            metalness: isVip ? 0.55 : 0.25
          })
        );

        let bw = 2.0;
        let bh = 0.8;
        let bl = 4.0;
        if (kind === "bus") {
          bw = 2.4;
          bh = 1.9;
          bl = 7.4;
        } else if (kind === "truck" || kind === "tanker") {
          bw = 2.45;
          bh = 1.1;
          bl = 6.5;
        } else if (kind === "stack") {
          bw = 2.05;
          bh = 0.74;
          bl = 3.7;
        }

        const chassis = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
        chassis.scale.set(bw, bh, bl);
        g.add(chassis);

        if (kind === "bus") {
          const winStrip = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
          winStrip.scale.set(bw + 0.04, 0.55, bl * 0.84);
          winStrip.position.set(0, 0.35, -0.2);
          g.add(winStrip);
        } else if (kind === "truck") {
          const cargoMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: isVip ? "#fde047" : roofColorHex || "#e2e8f0",
              roughness: 0.5
            })
          );
          const cargo = new THREE.Mesh(sharedGeos.unitBox, cargoMat);
          cargo.scale.set(bw + 0.08, 1.75, bl * 0.68);
          cargo.position.set(0, 0.75, 0.75);
          g.add(cargo);
          const cab = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
          cab.scale.set(bw * 0.86, 0.7, 1.2);
          cab.position.set(0, 0.65, -bl * 0.3);
          g.add(cab);
        } else if (kind === "tanker") {
          const tank = new THREE.Mesh(sharedGeos.tankCyl, sharedMats.tankerHazard);
          tank.rotation.x = Math.PI * 0.5;
          tank.scale.set(1.08, bl * 0.68, 1.08);
          tank.position.set(0, 0.82, 0.7);
          g.add(tank);
          const band = new THREE.Mesh(sharedGeos.unitBox, sharedMats.hazardStripe);
          band.scale.set(2.26, 0.25, bl * 0.56);
          band.position.set(0, 0.85, 0.7);
          g.add(band);
        } else {
          const cabinMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: roofColorHex || "#cbd5e1",
              roughness: 0.3
            })
          );
          const cabin = new THREE.Mesh(sharedGeos.unitBox, cabinMat);
          cabin.scale.set(bw * 0.82, bh * 0.68, bl * 0.46);
          cabin.position.set(0, bh * 0.65, 0.12);
          g.add(cabin);

          const glass = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
          glass.scale.set(bw * 0.84, bh * 0.42, bl * 0.48);
          glass.position.set(0, bh * 0.62, 0.12);
          g.add(glass);
        }

        if (isVip) {
          const beacon = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
          beacon.scale.set(1.1, 0.55, 1.1);
          beacon.position.set(0, bh + 1.0, 0);
          g.add(beacon);
        }

        const wheelX = bw * 0.48;
        const wheelZ = bl * 0.32;
        const wheelY = -bh * 0.38;
        for (const [wx, wy, wz] of [
          [-wheelX, wheelY, -wheelZ],
          [wheelX, wheelY, -wheelZ],
          [-wheelX, wheelY, wheelZ],
          [wheelX, wheelY, wheelZ]
        ]) {
          const wheel = new THREE.Mesh(sharedGeos.wheel, sharedMats.tire);
          wheel.rotation.z = Math.PI * 0.5;
          wheel.position.set(wx, wy, wz);
          g.add(wheel);

          if (sharedGeos.rim && sharedMats.rim) {
            const rim = new THREE.Mesh(sharedGeos.rim, sharedMats.rim);
            rim.rotation.z = Math.PI * 0.5;
            rim.position.set(wx + (wx > 0 ? 0.04 : -0.04), wy, wz);
            g.add(rim);
          }
        }

        // Front bumper bar & headlights
        const grille = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
        grille.scale.set(bw * 0.62, 0.24, 0.14);
        grille.position.set(0, -bh * 0.16, -bl * 0.51);
        g.add(grille);

        const hlL = new THREE.Mesh(sharedGeos.unitBox, sharedMats.headlight);
        hlL.scale.set(0.32, 0.18, 0.08);
        hlL.position.set(-bw * 0.3, 0.06, -bl * 0.52);
        g.add(hlL);
        const hlR = hlL.clone();
        hlR.position.x = bw * 0.3;
        g.add(hlR);

        // Rear red brake lights
        if (sharedMats.taillight) {
          const tlL = new THREE.Mesh(sharedGeos.unitBox, sharedMats.taillight);
          tlL.scale.set(0.36, 0.16, 0.08);
          tlL.position.set(-bw * 0.3, 0.08, bl * 0.51);
          g.add(tlL);
          const tlR = tlL.clone();
          tlR.position.x = bw * 0.3;
          g.add(tlR);
        }

        return g;
      }

      function buildTrainMesh() {
        if (!window.THREE || !sharedGeos) return null;
        const THREE = window.THREE;
        const g = new THREE.Group();
        const locoMat = trackMat(new THREE.MeshStandardMaterial({ color: "#e11d48", roughness: 0.3, metalness: 0.4 }));
        const carMat = trackMat(new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.38, metalness: 0.3 }));

        // Locomotive + 3 long cargo coaches spanning ~30 units along X axis
        const loco = new THREE.Mesh(sharedGeos.unitBox, locoMat);
        loco.scale.set(8.2, 3.2, 3.1);
        loco.position.set(10.5, 1.8, 0);
        g.add(loco);

        const beam = new THREE.Mesh(sharedGeos.unitBox, sharedMats.headlight);
        beam.scale.set(0.3, 0.9, 2.2);
        beam.position.set(14.7, 1.6, 0);
        g.add(beam);

        for (let c = 0; c < 3; c++) {
          const coach = new THREE.Mesh(sharedGeos.unitBox, carMat);
          coach.scale.set(6.4, 2.7, 2.9);
          coach.position.set(2.8 - c * 7.2, 1.55, 0);
          g.add(coach);
        }
        return g;
      }

      function initThreeScene() {
        if (!window.THREE || typeof document === "undefined") return;
        const THREE = window.THREE;
        const container = api.getContainer ? api.getContainer() : null;
        if (!container) return;

        let testCanvas = null;
        let gl = null;
        try {
          testCanvas = document.createElement("canvas");
          gl =
            testCanvas.getContext("webgl2", { antialias: true }) ||
            testCanvas.getContext("webgl", { antialias: true });
        } catch (e) {
          gl = null;
        }
        if (!gl) return;

        try {
          renderer = new THREE.WebGLRenderer({
            canvas: testCanvas,
            context: gl,
            antialias: true,
            powerPreference: "high-performance"
          });
        } catch (e) {
          renderer = null;
          return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        renderer.domElement.style.cssText =
          "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;";
        const mgCanvas = container.querySelector("#mg-canvas");
        if (mgCanvas) {
          mgCanvas.style.position = "relative";
          mgCanvas.style.zIndex = "1";
          container.insertBefore(renderer.domElement, mgCanvas);
        } else {
          container.appendChild(renderer.domElement);
        }

        scene = new THREE.Scene();
        scene.background = new THREE.Color("#090d24");
        scene.fog = new THREE.FogExp2("#090d24", 0.0052);

        camera = new THREE.PerspectiveCamera(62, Math.max(0.4, w / Math.max(1, h)), 0.5, 250);
        camera.position.set(camPos.x, camPos.y, camPos.z);

        const hemi = new THREE.HemisphereLight("#bae6fd", "#1e1b4b", 1.0);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight("#fff7ed", 1.25);
        sun.position.set(22, 46, 28);
        scene.add(sun);
        const rim = new THREE.DirectionalLight("#38bdf8", 0.5);
        rim.position.set(-28, 16, -24);
        scene.add(rim);

        explosionLight = new THREE.PointLight("#fb923c", 0, 54, 1.4);
        explosionLight.position.set(0, 5, -12);
        scene.add(explosionLight);

        sharedGeos = {
          unitBox: trackGeo(new THREE.BoxGeometry(1, 1, 1)),
          wheel: trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12)),
          rim: trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.35, 10)),
          tankCyl: trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 1, 12)),
          barrelCyl: trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 1.45, 10)),
          flameCone: trackGeo(new THREE.ConeGeometry(0.42, 1.6, 8)),
          ringTorus: trackGeo(new THREE.TorusGeometry(2.6, 0.25, 10, 28)),
          trapSphere: trackGeo(new THREE.SphereGeometry(1.5, 12, 10)),
          shockSphere: trackGeo(new THREE.SphereGeometry(1, 18, 14)),
          particleBox: trackGeo(new THREE.BoxGeometry(0.55, 0.55, 0.55)),
          plane: trackGeo(new THREE.PlaneGeometry(1, 1))
        };

        sharedMats = {
          tire: trackMat(new THREE.MeshLambertMaterial({ color: "#0f172a" })),
          rim: trackMat(new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.2, metalness: 0.85 })),
          glass: trackMat(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.12, metalness: 0.78 })),
          headlight: trackMat(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
          taillight: trackMat(new THREE.MeshBasicMaterial({ color: "#fb7185" })),
          tankerHazard: trackMat(new THREE.MeshStandardMaterial({ color: "#ef4444", roughness: 0.35 })),
          hazardStripe: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
          barrel: trackMat(new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.4 })),
          asphalt: trackMat(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.88 })),
          plaza: trackMat(new THREE.MeshStandardMaterial({ color: "#0b1120", roughness: 0.94 })),
          canyonCliff: trackMat(new THREE.MeshStandardMaterial({ color: "#1e1b4b", roughness: 0.9 })),
          rampDeck: trackMat(new THREE.MeshStandardMaterial({ color: "#312e81", roughness: 0.4, metalness: 0.2 })),
          concrete: trackMat(new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.75 })),
          railSteel: trackMat(new THREE.MeshStandardMaterial({ color: "#94a3b8", metalness: 0.8, roughness: 0.2 })),
          neonCyan: trackMat(new THREE.MeshBasicMaterial({ color: "#22d3ee" })),
          neonPink: trackMat(new THREE.MeshBasicMaterial({ color: "#f472b6" })),
          neonGold: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
          neonGreen: trackMat(new THREE.MeshBasicMaterial({ color: "#4ade80" })),
          neonRed: trackMat(new THREE.MeshBasicMaterial({ color: "#ef4444" })),
          laneDash: trackMat(new THREE.MeshBasicMaterial({ color: "#e2e8f0" })),
          flame: trackMat(new THREE.MeshBasicMaterial({ color: "#fb923c" })),
          trapIce: trackMat(
            new THREE.MeshBasicMaterial({ color: "#60a5fa", wireframe: true })
          ),
          shock: trackMat(
            new THREE.MeshBasicMaterial({
              color: "#fb923c",
              transparent: true,
              opacity: 0.68,
              side: THREE.DoubleSide
            })
          )
        };

        worldGroup = new THREE.Group();
        scene.add(worldGroup);
        scenarioGroup = new THREE.Group();
        scene.add(scenarioGroup);

        buildStaticSkyway();
        buildPlayerVisuals();
      }

      function buildStaticSkyway() {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;

        // Ground plane (omitted beneath cliff abyss in cliff scenario visually, handled by scenario floor)
        if (currentScenario.id !== "cliff") {
          const ground = new THREE.Mesh(sharedGeos.plane, sharedMats.plaza);
          ground.rotation.x = -Math.PI * 0.5;
          ground.scale.set(170, 210, 1);
          ground.position.set(0, -0.04, 15);
          worldGroup.add(ground);
        }

        const segStep = 3.5;
        for (let z = SKYWAY_START_Z + 2; z > RAMP_START_Z; z -= segStep) {
          const zNext = Math.max(RAMP_START_Z, z - segStep);
          const zMid = (z + zNext) * 0.5;
          const x1 = roadCenterX(z);
          const x2 = roadCenterX(zNext);
          const xMid = (x1 + x2) * 0.5;
          const yaw = Math.atan2(x1 - x2, z - zNext);
          const segLen = Math.hypot(x1 - x2, z - zNext) + 0.35;

          const deck = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
          deck.scale.set(SKYWAY_HALF_W * 2, 0.5, segLen);
          deck.position.set(xMid, DECK_Y - 0.25, zMid);
          deck.rotation.y = yaw;
          worldGroup.add(deck);

          for (const side of [-SKYWAY_HALF_W, SKYWAY_HALF_W]) {
            const edge = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonCyan);
            edge.scale.set(0.24, 0.22, segLen);
            edge.position.set(xMid + Math.cos(yaw) * side, DECK_Y + 0.08, zMid - Math.sin(yaw) * side);
            edge.rotation.y = yaw;
            worldGroup.add(edge);
          }

          if (Math.round(z) % 7 === 0) {
            const dash = new THREE.Mesh(sharedGeos.unitBox, sharedMats.laneDash);
            dash.scale.set(0.32, 0.04, 1.9);
            dash.position.set(xMid, DECK_Y + 0.04, zMid);
            dash.rotation.y = yaw;
            worldGroup.add(dash);
          }
        }

        const rampLen = Math.hypot(RAMP_START_Z - RAMP_END_Z, RAMP_TOP_Y - DECK_Y);
        const rampSlope = Math.atan2(RAMP_TOP_Y - DECK_Y, RAMP_START_Z - RAMP_END_Z);
        const rampDeck = new THREE.Mesh(sharedGeos.unitBox, sharedMats.rampDeck);
        rampDeck.scale.set(RAMP_HALF_W * 2, 0.55, rampLen);
        rampDeck.position.set(0, (DECK_Y + RAMP_TOP_Y) * 0.5 - 0.2, (RAMP_START_Z + RAMP_END_Z) * 0.5);
        rampDeck.rotation.x = rampSlope;
        worldGroup.add(rampDeck);

        for (let i = 0; i < 4; i++) {
          const t = (i + 0.5) / 4;
          const cz = RAMP_START_Z - t * (RAMP_START_Z - RAMP_END_Z);
          const cy = DECK_Y + t * (RAMP_TOP_Y - DECK_Y) + 0.08;
          const chevron = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
          chevron.scale.set(RAMP_HALF_W * 1.45, 0.08, 0.75);
          chevron.position.set(0, cy, cz);
          chevron.rotation.x = rampSlope;
          worldGroup.add(chevron);
        }

        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(sharedGeos.unitBox, sharedMats.concrete);
          wall.scale.set(2.4, 1.8, 2.2);
          wall.position.set(side * (RAMP_HALF_W + 1.3), DECK_Y + 0.9, RAMP_END_Z + 1.0);
          worldGroup.add(wall);
          const cap = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonPink);
          cap.scale.set(2.5, 0.3, 2.3);
          cap.position.set(side * (RAMP_HALF_W + 1.3), DECK_Y + 1.9, RAMP_END_Z + 1.0);
          worldGroup.add(cap);
        }

        const pillar = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
        pillar.scale.set(RAMP_HALF_W * 1.9, RAMP_TOP_Y, 1.6);
        pillar.position.set(0, RAMP_TOP_Y * 0.5, RAMP_END_Z + 0.8);
        worldGroup.add(pillar);
      }

      function applyVisualDamage(amount) {
        player.damagePoints = Math.min(6, (player.damagePoints || 0) + (amount || 1));
        player.damageLevel = Math.min(4, Math.floor(player.damagePoints));
        const parts = player.damageParts;
        if (!parts || !window.THREE) return;

        const lvl = player.damageLevel;
        if (parts.hood) {
          parts.hood.rotation.x = lvl >= 2 ? 0.22 : lvl >= 1 ? 0.08 : 0;
          parts.hood.rotation.z = lvl >= 2 ? -0.09 : lvl >= 1 ? 0.04 : 0;
          parts.hood.position.y = 0.26 + (lvl >= 2 ? 0.08 : 0);
          parts.hood.position.z = -1.25 + (lvl >= 2 ? 0.14 : lvl >= 1 ? 0.05 : 0);
        }
        if (parts.bumper) {
          parts.bumper.rotation.z = lvl >= 2 ? 0.14 : lvl >= 1 ? -0.05 : 0;
          parts.bumper.position.y = -0.18 - (lvl >= 2 ? 0.06 : 0);
          parts.bumper.position.z = -2.06 + (lvl >= 1 ? 0.12 : 0);
        }
        if (parts.headlightL) parts.headlightL.visible = lvl < 1;
        if (parts.headlightR) parts.headlightR.visible = lvl < 2;
        if (parts.spoiler) {
          parts.spoiler.visible = lvl < 3;
          parts.spoiler.rotation.z = lvl >= 2 ? -0.2 : lvl >= 1 ? 0.06 : 0;
        }
        if (parts.cabin) {
          parts.cabin.scale.y = lvl >= 3 ? 0.85 : 1.0;
          parts.cabin.rotation.z = lvl >= 3 ? 0.08 : 0;
        }
        if (parts.bodyMat) {
          const base = new window.THREE.Color(player.baseColor || "#38bdf8");
          const char = new window.THREE.Color("#334155");
          parts.bodyMat.color.copy(base).lerp(char, Math.min(0.72, lvl * 0.17));
          parts.bodyMat.roughness = Math.min(0.95, 0.28 + lvl * 0.16);
        }
      }

      function buildPlayerVisuals() {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const { carHex, accentHex } = parseAccentColor();
        player.baseColor = carHex;

        const carGroup = new THREE.Group();
        const bodyMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: carHex,
            roughness: 0.28,
            metalness: 0.42
          })
        );
        const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3 }));
        const darkTrim = sharedMats.tire;

        // Lower widebody chassis tub
        const lowerTub = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
        lowerTub.scale.set(2.06, 0.56, 4.15);
        lowerTub.position.set(0, 0.0, 0);
        carGroup.add(lowerTub);

        // Front aerodynamic splitter & grille (deforms separately on damage!)
        const bumperGroup = new THREE.Group();
        bumperGroup.position.set(0, -0.18, -2.06);
        const splitter = new THREE.Mesh(sharedGeos.unitBox, darkTrim);
        splitter.scale.set(2.1, 0.24, 0.34);
        bumperGroup.add(splitter);
        const grille = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
        grille.scale.set(1.2, 0.24, 0.24);
        grille.position.set(0, 0.18, -0.02);
        bumperGroup.add(grille);
        carGroup.add(bumperGroup);

        // Sculpted hood + racing stripe + cowl intake (crumples upward on front hits!)
        const hoodGroup = new THREE.Group();
        hoodGroup.position.set(0, 0.26, -1.25);
        const hood = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
        hood.scale.set(1.88, 0.18, 1.65);
        hood.rotation.x = 0.06;
        hoodGroup.add(hood);
        const stripe = new THREE.Mesh(sharedGeos.unitBox, stripeMat);
        stripe.scale.set(0.46, 0.2, 1.66);
        stripe.rotation.x = 0.06;
        hoodGroup.add(stripe);
        carGroup.add(hoodGroup);

        // Twin headlights
        const hlL = new THREE.Mesh(sharedGeos.unitBox, sharedMats.headlight);
        hlL.scale.set(0.36, 0.16, 0.12);
        hlL.position.set(-0.68, 0.12, -2.07);
        carGroup.add(hlL);
        const hlR = hlL.clone();
        hlR.position.x = 0.68;
        carGroup.add(hlR);

        // Raked sports coupe cabin + wraparound tinted glass
        const cabinGroup = new THREE.Group();
        cabinGroup.position.set(0, 0.52, 0.25);
        const cabinRoof = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
        cabinRoof.scale.set(1.56, 0.44, 1.75);
        cabinRoof.position.y = 0.08;
        cabinGroup.add(cabinRoof);
        const windshield = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
        windshield.scale.set(1.5, 0.36, 0.85);
        windshield.position.set(0, 0.04, -0.78);
        windshield.rotation.x = 0.46;
        cabinGroup.add(windshield);
        const sideGlass = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
        sideGlass.scale.set(1.6, 0.32, 1.4);
        sideGlass.position.set(0, 0.06, 0.08);
        cabinGroup.add(sideGlass);
        carGroup.add(cabinGroup);

        // Rear GT spoiler wing + pylons (tilts and breaks off cleanly at damage level 3!)
        const spoilerGroup = new THREE.Group();
        spoilerGroup.position.set(0, 0.62, 1.82);
        const wingBlade = new THREE.Mesh(sharedGeos.unitBox, stripeMat);
        wingBlade.scale.set(2.04, 0.1, 0.42);
        spoilerGroup.add(wingBlade);
        for (const px of [-0.62, 0.62]) {
          const pylon = new THREE.Mesh(sharedGeos.unitBox, darkTrim);
          pylon.scale.set(0.1, 0.36, 0.24);
          pylon.position.set(px, -0.18, 0);
          spoilerGroup.add(pylon);
        }
        carGroup.add(spoilerGroup);

        // Rear taillights & dual chrome exhausts
        for (const tx of [-0.66, 0.66]) {
          const tl = new THREE.Mesh(sharedGeos.unitBox, sharedMats.taillight);
          tl.scale.set(0.42, 0.16, 0.1);
          tl.position.set(tx, 0.14, 2.09);
          carGroup.add(tl);
        }
        for (const ex of [-0.42, 0.42]) {
          const pipe = new THREE.Mesh(sharedGeos.wheel, sharedMats.rim);
          pipe.rotation.x = Math.PI * 0.5;
          pipe.scale.set(0.28, 0.4, 0.28);
          pipe.position.set(ex, -0.18, 2.12);
          carGroup.add(pipe);
        }

        // 4 wider sports wheels with metallic alloy rims
        for (const [wx, wy, wz] of [
          [-0.98, -0.26, -1.32],
          [0.98, -0.26, -1.32],
          [-0.98, -0.26, 1.32],
          [0.98, -0.26, 1.32]
        ]) {
          const wheel = new THREE.Mesh(sharedGeos.wheel, darkTrim);
          wheel.rotation.z = Math.PI * 0.5;
          wheel.position.set(wx, wy, wz);
          carGroup.add(wheel);
          const rim = new THREE.Mesh(sharedGeos.rim, sharedMats.rim);
          rim.rotation.z = Math.PI * 0.5;
          rim.position.set(wx + (wx > 0 ? 0.03 : -0.03), wy, wz);
          carGroup.add(rim);
        }

        // Nitro afterburner flame
        player.flameMesh = new THREE.Mesh(sharedGeos.flameCone, sharedMats.flame);
        player.flameMesh.rotation.x = Math.PI * 0.5;
        player.flameMesh.position.set(0, -0.12, 2.8);
        player.flameMesh.visible = false;
        carGroup.add(player.flameMesh);

        player.mesh = carGroup;
        player.damageParts = {
          bodyMat,
          hood: hoodGroup,
          bumper: bumperGroup,
          cabin: cabinGroup,
          spoiler: spoilerGroup,
          headlightL: hlL,
          headlightR: hlR
        };
        worldGroup.add(player.mesh);
      }

      function spawnActor(opts) {
        const a = {
          id: opts.id || actors.length + 1,
          kind: opts.kind || "car",
          x: opts.x || 0,
          y: opts.y || 0.72,
          z: opts.z || 0,
          vx: opts.vx || 0,
          vy: opts.vy || 0,
          vz: opts.vz || 0,
          rx: 0,
          ry: opts.ry || 0,
          rz: 0,
          vrX: 0,
          vrY: 0,
          vrZ: 0,
          halfW: opts.halfW || 1.0,
          halfH: opts.halfH || 0.72,
          halfL: opts.halfL || 1.9,
          value: opts.value || 65,
          explosive: Boolean(opts.explosive),
          isVip: Boolean(opts.isVip),
          smashed: false,
          cliffScored: false,
          trainScored: false,
          color: opts.color || "#38bdf8",
          buildingGroupId: opts.buildingGroupId || null,
          row: opts.row || 0,
          despawnX: opts.despawnX || 0,
          mesh: null
        };

        if (scenarioGroup && window.THREE) {
          const THREE = window.THREE;
          if (a.kind === "barrel") {
            const m = new THREE.Mesh(sharedGeos.barrelCyl, sharedMats.barrel);
            m.position.set(a.x, a.y, a.z);
            scenarioGroup.add(m);
            a.mesh = m;
          } else if (a.kind === "building") {
            const mat = trackMat(
              new THREE.MeshStandardMaterial({
                color: a.color,
                roughness: 0.42,
                metalness: 0.18
              })
            );
            const m = new THREE.Mesh(sharedGeos.unitBox, mat);
            m.scale.set(a.halfW * 2, a.halfH * 2, a.halfL * 2);
            m.position.set(a.x, a.y, a.z);
            scenarioGroup.add(m);
            a.mesh = m;
          } else {
            const m = buildVehicleMesh(a.kind, a.color, opts.roofColor, a.isVip);
            if (m) {
              m.position.set(a.x, a.y, a.z);
              m.rotation.y = a.ry;
              scenarioGroup.add(m);
              a.mesh = m;
            }
          }
        }

        actors.push(a);
        return a;
      }

      function spawnCrossVehicle(lane, xOverride, forceKind) {
        const roll = Math.random();
        let kind = forceKind || "car";
        let halfW = 1.05;
        let halfH = 0.72;
        let halfL = 2.0;
        let value = 75;
        let explosive = false;
        let color = "#facc15";
        let roofColor = "#f1f5f9";

        if (!forceKind) {
          if (roll < 0.2) kind = "tanker";
          else if (roll < 0.46) kind = "bus";
          else if (roll < 0.7) kind = "truck";
          else kind = "car";
        }

        if (kind === "tanker") {
          halfW = 1.25;
          halfH = 1.3;
          halfL = 3.35;
          value = 210;
          explosive = true;
          color = "#f97316";
        } else if (kind === "bus") {
          halfW = 1.22;
          halfH = 1.35;
          halfL = 3.75;
          value = 135;
          color = "#eab308";
        } else if (kind === "truck") {
          halfW = 1.25;
          halfH = 1.25;
          halfL = 3.2;
          value = 110;
          color = "#3b82f6";
        } else {
          const carColors = ["#facc15", "#ec4899", "#22d3ee", "#4ade80", "#f87171"];
          color = carColors[Math.floor(Math.random() * carColors.length)];
        }

        const startX = typeof xOverride === "number" ? xOverride : lane.dir > 0 ? -42 : 42;
        spawnActor({
          kind,
          x: startX,
          y: halfH,
          z: lane.z,
          vx: lane.dir * lane.speed * (0.9 + Math.random() * 0.2),
          ry: lane.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5,
          halfW,
          halfH,
          halfL,
          value,
          explosive,
          color,
          roofColor,
          despawnX: lane.dir > 0 ? 46 : -46
        });
      }

      function populateApproachCourse() {
        for (const bz of [64, 46]) {
          const pad = { x: roadCenterX(bz), y: DECK_Y + 0.08, z: bz, r: 2.3, used: false, mesh: null };
          if (scenarioGroup && window.THREE && sharedGeos) {
            const m = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGreen);
            m.scale.set(3.2, 0.08, 3.0);
            m.position.set(pad.x, pad.y, pad.z);
            scenarioGroup.add(m);
            pad.mesh = m;
          }
          boostPads.push(pad);
        }

        for (const [zPos, latOffset] of [
          [74, -1.7],
          [36, 1.7]
        ]) {
          const bx = roadCenterX(zPos) + latOffset;
          const blk = { x: bx, y: DECK_Y + 0.7, z: zPos, hit: false, mesh: null };
          if (scenarioGroup && window.THREE && sharedGeos) {
            const m = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.tankerHazard);
            m.scale.set(2.0, 1.1, 1.0);
            m.position.set(blk.x, blk.y, blk.z);
            scenarioGroup.add(m);
            blk.mesh = m;
          }
          pathBlockers.push(blk);
        }
      }

      function addAerialToken(opts) {
        const ring = {
          x: opts.x,
          y: opts.y,
          z: opts.z,
          label: opts.label,
          mult: opts.mult || 1,
          grantBreaker: Boolean(opts.grantBreaker),
          isTrap: Boolean(opts.isTrap),
          collected: false,
          color: opts.color || "#facc15",
          mesh: null
        };
        if (scenarioGroup && window.THREE && sharedGeos) {
          const m = ring.isTrap
            ? new window.THREE.Mesh(sharedGeos.trapSphere, sharedMats.trapIce)
            : new window.THREE.Mesh(
                sharedGeos.ringTorus,
                trackMat(new window.THREE.MeshBasicMaterial({ color: ring.color }))
              );
          m.position.set(ring.x, ring.y, ring.z);
          scenarioGroup.add(m);
          ring.mesh = m;
        }
        rings.push(ring);
      }

      function populateSingleScenario() {
        populateApproachCourse();

        if (currentScenario.id === "stack") {
          if (scenarioGroup && window.THREE && sharedGeos) {
            const pad = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
            pad.scale.set(30, 0.14, 34);
            pad.position.set(0, 0.05, -20);
            scenarioGroup.add(pad);
          }
          const palette = ["#facc15", "#ef4444", "#38bdf8", "#a855f7", "#22c55e", "#f97316"];
          // Giant 5-wide x 6-tall Front Car Wall (reaches y ~ 8.75m so boosted jumps plow straight through the middle!)
          let idx = 0;
          for (let tier = 0; tier < 6; tier++) {
            const cols = tier < 4 ? 5 : 3;
            const yPos = 0.72 + tier * 1.46;
            for (let c = 0; c < cols; c++) {
              const ox = (c - (cols - 1) * 0.5) * 2.25;
              spawnActor({
                kind: "stack",
                x: ox,
                y: yPos,
                z: -16.5,
                ry: Math.PI * 0.5,
                halfW: 1.85,
                halfH: 0.7,
                halfL: 1.0,
                value: 70 + tier * 12,
                color: palette[idx % palette.length],
                roofColor: "#f8fafc"
              });
              idx++;
            }
          }
          // Secondary 4->3->2 Pyramid behind the main wall for deep boosted jumps
          const backRows = [
            { count: 4, y: 0.72 },
            { count: 3, y: 2.18 },
            { count: 2, y: 3.64 }
          ];
          for (const tier of backRows) {
            for (let c = 0; c < tier.count; c++) {
              const ox = (c - (tier.count - 1) * 0.5) * 2.35;
              spawnActor({
                kind: "stack",
                x: ox,
                y: tier.y,
                z: -26.5,
                ry: Math.PI * 0.5,
                halfW: 1.85,
                halfH: 0.7,
                halfL: 1.0,
                value: 80,
                color: palette[idx % palette.length],
                roofColor: "#f8fafc"
              });
              idx++;
            }
          }
          for (const [bx, bz] of [
            [-7.2, -16.0],
            [7.2, -16.0],
            [0, -21.5]
          ]) {
            spawnActor({
              kind: "barrel",
              x: bx,
              y: 0.75,
              z: bz,
              halfW: 0.65,
              halfH: 0.75,
              halfL: 0.65,
              value: 95,
              explosive: true
            });
          }
          addAerialToken({ x: 0, y: 7.4, z: -2.0, label: "🔥 2x SCORE!", mult: 2, color: "#facc15" });
          addAerialToken({ x: 5.5, y: 8.2, z: -8.0, label: "⚡ 4x MEGA!", mult: 4, color: "#22d3ee" });
          addAerialToken({ x: -6.2, y: 6.8, z: -4.0, label: "❄️ ICE TRAP ÷2!", isTrap: true, color: "#60a5fa" });
        } else if (currentScenario.id === "roadway") {
          if (scenarioGroup && window.THREE && sharedGeos) {
            for (const lane of ROADWAY_LANES) {
              const road = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
              road.scale.set(96, 0.14, 6.2);
              road.position.set(0, 0.04, lane.z);
              scenarioGroup.add(road);
              for (let x = -34; x <= 34; x += 6) {
                const dash = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
                dash.scale.set(2.5, 0.05, 0.28);
                dash.position.set(x, 0.12, lane.z);
                scenarioGroup.add(dash);
              }
            }
          }
          for (let li = 0; li < ROADWAY_LANES.length; li++) {
            const lane = ROADWAY_LANES[li];
            spawnCrossVehicle(lane, -16 + (li % 2) * 5);
            spawnCrossVehicle(lane, -2);
            spawnCrossVehicle(lane, 14 - (li % 2) * 4);
          }
          spawnActor({
            kind: "tanker",
            x: -10,
            y: 1.3,
            z: ROADWAY_LANES[2].z,
            vx: 11.2,
            ry: -Math.PI * 0.5,
            halfW: 1.25,
            halfH: 1.3,
            halfL: 3.35,
            value: 210,
            explosive: true,
            color: "#f97316",
            despawnX: 46
          });
          spawnActor({
            kind: "truck",
            x: 18,
            y: 1.25,
            z: ROADWAY_LANES[3].z,
            vx: -12.0,
            ry: Math.PI * 0.5,
            halfW: 1.25,
            halfH: 1.25,
            halfL: 3.2,
            value: 250,
            isVip: true,
            color: "#facc15",
            despawnX: -46
          });
          addAerialToken({ x: 0, y: 7.2, z: -2.0, label: "💥 2x PILEUP!", mult: 2, color: "#38bdf8" });
          addAerialToken({ x: -5.5, y: 7.8, z: -8.0, label: "💥 INSTANT BREAKER!", grantBreaker: true, color: "#f472b6" });
        } else if (currentScenario.id === "building") {
          if (scenarioGroup && window.THREE && sharedGeos) {
            const pad = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
            pad.scale.set(28, 0.14, 28);
            pad.position.set(0, 0.05, -20);
            scenarioGroup.add(pad);
          }
          const palette = ["#ec4899", "#a855f7", "#38bdf8", "#22d3ee"];
          const bw = 1.65;
          const bh = 1.45;
          const bd = 1.65;
          for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 3; c++) {
              const ox = (c - 1) * (bw * 2 + 0.18);
              spawnActor({
                kind: "building",
                x: ox,
                y: bh + r * (bh * 2 + 0.08),
                z: -19.0,
                halfW: bw,
                halfH: bh,
                halfL: bd,
                value: 60 + r * 15,
                color: palette[(r + c) % palette.length],
                buildingGroupId: "neon-skyscraper",
                row: r
              });
            }
          }
          addAerialToken({ x: 0, y: 7.8, z: -3.0, label: "🏢 2x DEMOLITION!", mult: 2, color: "#f472b6" });
          addAerialToken({ x: 6.2, y: 7.0, z: -6.0, label: "❄️ ICE TRAP ÷2!", isTrap: true, color: "#60a5fa" });
        } else if (currentScenario.id === "freeway") {
          if (scenarioGroup && window.THREE && sharedGeos) {
            for (const lane of FREEWAY_LANES) {
              const road = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
              road.scale.set(96, 0.14, 5.4);
              road.position.set(0, 0.04, lane.z);
              scenarioGroup.add(road);
            }
            const median = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
            median.scale.set(96, 0.35, 0.65);
            median.position.set(0, 0.2, -19.5);
            scenarioGroup.add(median);
          }
          for (const lane of FREEWAY_LANES) {
            spawnCrossVehicle(lane, -18 * lane.dir);
            spawnCrossVehicle(lane, -2);
            spawnCrossVehicle(lane, 14 * lane.dir);
          }
          spawnActor({
            kind: "bus",
            x: 24,
            y: 1.35,
            z: FREEWAY_LANES[2].z,
            vx: -16.5,
            ry: Math.PI * 0.5,
            halfW: 1.22,
            halfH: 1.35,
            halfL: 3.75,
            value: 260,
            isVip: true,
            color: "#facc15",
            despawnX: -46
          });
          addAerialToken({ x: 0, y: 7.2, z: -2.0, label: "🔥 2x FREEWAY!", mult: 2, color: "#facc15" });
          addAerialToken({ x: 5.0, y: 8.0, z: -8.0, label: "💥 INSTANT BREAKER!", grantBreaker: true, color: "#f472b6" });
        } else if (currentScenario.id === "train") {
          if (scenarioGroup && window.THREE && sharedGeos) {
            for (const rz of [-9.5, -31.5]) {
              const road = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
              road.scale.set(92, 0.14, 6.8);
              road.position.set(0, 0.04, rz);
              scenarioGroup.add(road);
            }

            const trackBed = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.concrete);
            trackBed.scale.set(110, 0.2, 5.4);
            trackBed.position.set(0, 0.08, TRAIN_Z);
            scenarioGroup.add(trackBed);

            for (const rz of [TRAIN_Z - 1.2, TRAIN_Z + 1.2]) {
              const rail = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.railSteel);
              rail.scale.set(110, 0.2, 0.28);
              rail.position.set(0, 0.24, rz);
              scenarioGroup.add(rail);
            }
            for (const gx of [-14, 14]) {
              const post = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.neonRed);
              post.scale.set(0.5, 4.4, 0.5);
              post.position.set(gx, 2.2, TRAIN_Z + 3.2);
              scenarioGroup.add(post);
            }

            train.mesh = buildTrainMesh();
            if (train.mesh) {
              train.mesh.position.set(train.x, 0.35, TRAIN_Z);
              scenarioGroup.add(train.mesh);
            }
          }
          for (const roadLane of [
            { z: -9.5, dir: 1, speed: 11.8 },
            { z: -31.5, dir: -1, speed: 12.2 }
          ]) {
            spawnCrossVehicle(roadLane, -14);
            spawnCrossVehicle(roadLane, -1);
            spawnCrossVehicle(roadLane, 12);
          }
          for (const sx of [-7.5, 0, 7.5]) {
            spawnActor({
              kind: sx === 0 ? "tanker" : "bus",
              x: sx,
              y: 1.35,
              z: TRAIN_Z,
              ry: 0,
              halfW: 1.22,
              halfH: 1.35,
              halfL: 3.4,
              value: sx === 0 ? 220 : 150,
              explosive: sx === 0,
              isVip: sx === 7.5,
              color: sx === 0 ? "#f97316" : "#eab308"
            });
          }
          addAerialToken({ x: 0, y: 7.2, z: -2.0, label: "🚂 2x EXPRESS!", mult: 2, color: "#38bdf8" });
        } else {
          if (scenarioGroup && window.THREE && sharedGeos) {
            const cliffTop = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
            cliffTop.scale.set(CLIFF_HALF_X * 2, 16, 46);
            cliffTop.position.set(0, -7.95, -9);
            scenarioGroup.add(cliffTop);

            const brink = new window.THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
            brink.scale.set(CLIFF_HALF_X * 2, 0.24, 0.7);
            brink.position.set(0, 0.14, CLIFF_MIN_Z + 0.35);
            scenarioGroup.add(brink);

            const abyss = new window.THREE.Mesh(sharedGeos.plane, sharedMats.canyonCliff);
            abyss.rotation.x = -Math.PI * 0.5;
            abyss.scale.set(180, 180, 1);
            abyss.position.set(0, -18, -32);
            scenarioGroup.add(abyss);
          }
          const cliffTargets = [
            { kind: "bus", x: -10.5, z: -25.5, color: "#eab308", val: 150 },
            { kind: "truck", x: -3.5, z: -27.0, color: "#38bdf8", val: 130 },
            { kind: "tanker", x: 3.5, z: -25.0, color: "#f97316", val: 200, exp: true },
            { kind: "bus", x: 10.5, z: -26.5, color: "#facc15", val: 240, vip: true },
            { kind: "car", x: -7.0, z: -15.5, color: "#ec4899", val: 95 },
            { kind: "car", x: 0.0, z: -16.5, color: "#4ade80", val: 95 },
            { kind: "car", x: 7.0, z: -15.5, color: "#22d3ee", val: 95 }
          ];
          for (const t of cliffTargets) {
            spawnActor({
              kind: t.kind,
              x: t.x,
              y: t.kind === "car" ? 0.72 : 1.3,
              z: t.z,
              ry: Math.PI * 0.5,
              halfW: t.kind === "car" ? 1.9 : 3.4,
              halfH: t.kind === "car" ? 0.72 : 1.3,
              halfL: 1.25,
              value: t.val,
              explosive: Boolean(t.exp),
              isVip: Boolean(t.vip),
              color: t.color
            });
          }
          addAerialToken({ x: 0, y: 7.2, z: -2.0, label: "🏔️ 2x CLIFF!", mult: 2, color: "#facc15" });
          addAerialToken({ x: -5.5, y: 7.8, z: -8.0, label: "💥 INSTANT BREAKER!", grantBreaker: true, color: "#f472b6" });
        }
      }

      function spawnParticles(x, y, z, count, colors) {
        if (!scenarioGroup || !sharedGeos) return;
        const THREE = window.THREE;
        for (let i = 0; i < count; i++) {
          if (particles.length >= 90) break;
          const c = colors[i % colors.length];
          const mat = trackMat(new THREE.MeshBasicMaterial({ color: c }));
          const mesh = new THREE.Mesh(sharedGeos.particleBox, mat);
          mesh.position.set(x, y, z);
          const s = 0.45 + Math.random() * 0.65;
          mesh.scale.set(s, s, s);
          scenarioGroup.add(mesh);
          particles.push({
            x,
            y,
            z,
            vx: (Math.random() - 0.5) * 24,
            vy: 5 + Math.random() * 16,
            vz: (Math.random() - 0.5) * 24,
            life: 0.65 + Math.random() * 0.45,
            mesh
          });
        }
      }

      function smashActor(target, impVx, impVy, impVz, labelOverride) {
        if (!target || target.smashed) return;
        target.smashed = true;
        target.vx = impVx;
        target.vy = Math.max(4.5, impVy);
        target.vz = impVz;
        target.vrX = (Math.random() - 0.5) * 5.2;
        target.vrY = (Math.random() - 0.5) * 5.5;
        target.vrZ = (Math.random() - 0.5) * 5.2;

        smashCount++;
        const vipBonus = target.isVip ? 250 : 0;
        const pts = Math.round((target.value + vipBonus) * multiplier);
        score += pts;
        api.setScore(score);

        breakerCharge = Math.min(100, breakerCharge + (target.explosive ? 35 : 25));

        const tag =
          labelOverride ||
          (target.isVip
            ? "👑 VIP TAKEDOWN!"
            : target.kind === "tanker"
            ? "TANKER BOOM!"
            : target.kind === "bus"
            ? "BUS SMASH!"
            : target.kind === "building"
            ? "FLOOR SHATTER!"
            : target.kind === "stack"
            ? "CAR STACK!"
            : "SMASH!");
        addPopup(`${tag} +${pts}`, target.x, target.y + 1.8, target.z, target.isVip ? "#facc15" : "#fde047", 15);
        spawnParticles(target.x, target.y + 0.6, target.z, 5, ["#fb923c", "#facc15", "#f8fafc"]);

        if (target.explosive) {
          triggerExplosion(target.x, target.y + 0.5, target.z, 15.0, 18, "🔥 FUEL BOOM!");
        } else {
          playSound(target.isVip ? "boom" : "smash");
        }
      }

      function triggerExplosion(cx, cy, cz, radius, force, title) {
        shakeMag = Math.max(shakeMag, 1.15);
        screenFlash = Math.max(screenFlash, 0.42);
        hitStopTimer = Math.max(hitStopTimer, 0.08);
        playSound("boom");

        if (explosionLight) {
          explosionLight.position.set(cx, cy + 3, cz);
          explosionLight.intensity = 10;
        }

        let mesh = null;
        if (scenarioGroup && window.THREE && sharedGeos) {
          const mat = sharedMats.shock.clone();
          trackMat(mat);
          mesh = new window.THREE.Mesh(sharedGeos.shockSphere, mat);
          mesh.position.set(cx, Math.max(0.5, cy), cz);
          scenarioGroup.add(mesh);
        }
        shockwaves.push({ x: cx, y: cy, z: cz, r: 1.5, maxR: radius, life: 0.52, maxLife: 0.52, mesh });
        spawnParticles(cx, cy + 1, cz, 14, ["#fb923c", "#ef4444", "#fef08a", "#ffffff"]);
        if (title) addPopup(title, cx, cy + 3.0, cz, "#fb7185", 18);

        for (const a of actors) {
          if (a.smashed) continue;
          const dx = a.x - cx;
          const dy = a.y - cy;
          const dz = a.z - cz;
          const dist = Math.hypot(dx, dy, dz);
          if (dist <= radius) {
            const inv = 1 / Math.max(1.2, dist);
            const falloff = Math.max(0.35, 1 - dist / (radius * 1.1));
            smashActor(
              a,
              dx * inv * force * falloff + (Math.random() - 0.5) * 3,
              force * 0.65 * falloff + 3.5,
              dz * inv * force * falloff + (Math.random() - 0.5) * 3
            );
          }
        }
      }

      function detonateCrashbreaker() {
        if (phase !== "crash" || breakerCharge < 100) return false;
        breakerCharge = 0;
        breakerCount++;
        multiplier = Math.min(5, multiplier + 1);
        score += 120;
        api.setScore(score);
        if (breakerCount <= 2) {
          crashTimer = Math.min(CHAOS_DURATION, crashTimer + 2.0);
        }
        player.vy = Math.max(player.vy, 10.5);
        applyVisualDamage(2);
        triggerExplosion(player.x, player.y + 0.6, player.z, 22, 23, "💥 CRASHBREAKER!");
        return true;
      }

      function checkAABB(ax, ay, az, aw, ah, al, bx, by, bz, bw, bh, bl) {
        return (
          Math.abs(ax - bx) <= aw + bw &&
          Math.abs(ay - by) <= ah + bh &&
          Math.abs(az - bz) <= al + bl
        );
      }

      function finishCrashRun() {
        if (phase === "done") return;
        phase = "done";
        const medal = getMedalStatus(score);
        const medalTag = medal ? ` • ${medal.icon} ${medal.label}` : "";
        const extra =
          cliffDrops > 0
            ? ` • ${cliffDrops} Cliff Drops`
            : trainHits > 0
            ? ` • ${trainHits} Train Hits`
            : "";
        const summary = failReason
          ? `${failReason} • Mode: ${currentScenario.label}`
          : `${currentScenario.label}: Smashed ${smashCount} targets${extra} • Max ${multiplier}x${medalTag}`;
        api.endRun(score, summary);
      }

      function resolveScenarioChoice() {
        const fromApi = api.getLaunchOpts ? api.getLaunchOpts() : null;
        const opts = createOpts || fromApi || {};
        if (opts.scenarioId) {
          const matched = SCENARIOS.find((s) => s.id === opts.scenarioId);
          if (matched) return matched;
        }
        return SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
      }

      function init() {
        destroy();
        const sz = api.getSize();
        w = sz.width || 360;
        h = sz.height || 520;

        currentScenario = resolveScenarioChoice();

        actors.length = 0;
        boostPads.length = 0;
        pathBlockers.length = 0;
        rings.length = 0;
        shockwaves.length = 0;
        particles.length = 0;
        popups.length = 0;

        phase = "approach";
        score = 0;
        multiplier = 1;
        crashTimer = CHAOS_DURATION;
        settleTimer = 0;
        offtrackTimer = 0;
        failReason = "";
        elapsed = 0;
        trafficSpawnTimer = 0.65;
        sfxCooldown = 0;
        hitStopTimer = 0;
        shakeMag = 0;
        screenFlash = 0;
        breakerCharge = 0;
        breakerCount = 0;
        smashCount = 0;
        cliffDrops = 0;
        trainHits = 0;

        train.active = false;
        train.x = -60;
        train.cooldown = 2.6;
        train.mesh = null;

        player.x = 0;
        player.y = DECK_Y + player.halfH;
        player.z = SKYWAY_START_Z - 2;
        player.vx = 0;
        player.vy = 0;
        player.vz = -18;
        player.rx = 0;
        player.ry = 0;
        player.rz = 0;
        player.vrX = 0;
        player.vrY = 0;
        player.vrZ = 0;
        player.fuel = 1.0;
        player.smashed = false;
        player.damagePoints = 0;
        player.damageLevel = 0;
        player.damageParts = null;
        steerDrag = 0;
        steerSmooth = 0;
        smokeTimer = 0;

        camPos.x = 0;
        camPos.y = DECK_Y + 4.8;
        camPos.z = player.z + 10.5;
        camLook.x = 0;
        camLook.y = DECK_Y + 1.2;
        camLook.z = player.z - 16;

        initThreeScene();
        populateSingleScenario();
        api.setScore(0);
      }

      function updateTrain(dt) {
        if (currentScenario.id !== "train") return;
        if (!train.active) {
          train.cooldown -= dt;
          if (train.cooldown <= 0) {
            train.active = true;
            train.x = -58;
            addPopup("🚂 EXPRESS TRAIN COMING!", 0, 5.0, TRAIN_Z, "#f43f5e", 17);
            playSound("boom");
          }
        } else {
          train.x += train.speed * dt;
          if (train.mesh) train.mesh.position.set(train.x, 0.35, TRAIN_Z);

          // Plow through anything on the railroad tracks!
          for (const a of actors) {
            if (Math.abs(a.z - TRAIN_Z) < 3.2 && Math.abs(a.x - train.x) < train.halfLen + a.halfW && a.y < 4.5) {
              if (!a.smashed) {
                smashActor(a, 16, 14, (Math.random() - 0.5) * 18, "🚂 TRAIN WRECK!");
                trainHits++;
              } else if (!a.trainScored) {
                a.trainScored = true;
                trainHits++;
                a.vx = 18;
                a.vy = 13;
                a.vz = (Math.random() - 0.5) * 16;
                const bonus = Math.round(150 * multiplier);
                score += bonus;
                api.setScore(score);
                addPopup(`🚂 DOUBLE HIT! +${bonus}`, a.x, a.y + 2, a.z, "#fb7185", 16);
                spawnParticles(a.x, a.y + 1, a.z, 8, ["#fb923c", "#facc15", "#ffffff"]);
              }
            }
          }

          // Toss player stunt car skyward if sitting on tracks for awesome Aftertouch!
          if (
            (phase === "airborne" || phase === "crash") &&
            Math.abs(player.z - TRAIN_Z) < 2.8 &&
            Math.abs(player.x - train.x) < train.halfLen + 1.5 &&
            player.y < 3.8
          ) {
            phase = "crash";
            player.smashed = true;
            player.vx = 14;
            player.vy = 13;
            player.vz = (Math.random() > 0.5 ? 1 : -1) * 8;
            shakeMag = Math.max(shakeMag, 1.2);
            playSound("boom");
          }

          if (train.x > 62) {
            train.active = false;
            train.cooldown = 3.2;
          }
        }
      }

      function update(dt) {
        if (phase === "done") return;
        elapsed += dt;
        if (sfxCooldown > 0) sfxCooldown = Math.max(0, sfxCooldown - dt);
        if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 2.8);
        if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 2.1);
        if (explosionLight && explosionLight.intensity > 0) {
          explosionLight.intensity = Math.max(0, explosionLight.intensity - dt * 22);
        }

        if (hitStopTimer > 0) {
          hitStopTimer -= dt;
          syncThreeTransforms(dt, false);
          return;
        }

        // Smooth pointer hold + drag steering without snap jumps
        let holdSteer = 0;
        for (const p of activePointers.values()) {
          if (p.mode === "steer") {
            p.heldSec = (p.heldSec || 0) + dt;
            if (!p.moved && p.heldSec > 0.09) {
              holdSteer = p.startX < w * 0.44 ? -0.65 : p.startX > w * 0.56 ? 0.65 : 0;
            }
          }
        }
        const keySteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const rawSteer = Math.max(-1, Math.min(1, keySteer + (steerDrag !== 0 ? steerDrag : holdSteer)));
        steerSmooth += (rawSteer - steerSmooth) * (1 - Math.exp(-9.5 * Math.max(0.008, dt)));
        const steer = steerSmooth;
        if (Math.abs(rawSteer) > 0.08) hasManualSteered = true;
        const isBoosting = (keys.up || keys.boost || boostHold) && player.fuel > 0;

        // Progressive visual engine smoke & sparks as cosmetic damage accrues (zero performance impact!)
        if (player.damageLevel >= 1 && (phase === "approach" || phase === "airborne" || phase === "crash")) {
          smokeTimer -= dt;
          if (smokeTimer <= 0) {
            smokeTimer = player.damageLevel >= 3 ? 0.08 : 0.14;
            const smokeCols =
              player.damageLevel >= 3 ? ["#475569", "#fb923c", "#94a3b8"] : ["#94a3b8", "#64748b"];
            spawnParticles(player.x, player.y + 0.55, player.z - 1.1, 1, smokeCols);
          }
        }

        const isBraking = keys.down;

        if (phase === "approach") {
          const targetForward = isBoosting ? 37 : isBraking ? 15 : 23;
          const accel = isBoosting ? 24 : 12;
          const curSpeed = -player.vz;
          const nextSpeed = curSpeed + (targetForward - curSpeed) * Math.min(1, accel * dt * 0.28);
          player.vz = -nextSpeed;
          if (isBoosting) {
            player.fuel = Math.max(0, player.fuel - dt * 0.36);
          }

          const targetVx = steer * 17.5;
          player.vx += (targetVx - player.vx) * Math.min(1, dt * 11);
          player.x += player.vx * dt;
          player.z += player.vz * dt;
          player.ry = -steer * 0.2;
          player.rz = -steer * 0.08;

          for (const pad of boostPads) {
            if (!pad.used && Math.hypot(player.x - pad.x, player.z - pad.z) < pad.r) {
              pad.used = true;
              player.vz = Math.min(player.vz, -40);
              player.fuel = Math.min(1.0, player.fuel + 0.35);
              score += 35;
              api.setScore(score);
              addPopup("⚡ TURBO PAD! +35", player.x, player.y + 1.8, player.z, "#4ade80", 15);
              playSound("smash");
            }
          }

          for (const blk of pathBlockers) {
            if (!blk.hit && Math.abs(player.x - blk.x) < 1.9 && Math.abs(player.z - blk.z) < 1.4) {
              blk.hit = true;
              if (blk.mesh) blk.mesh.visible = false;
              player.vz *= 0.58;
              shakeMag = Math.max(shakeMag, 0.8);
              applyVisualDamage(1);
              addPopup("🚧 BARRIER HIT!", blk.x, blk.y + 1.5, blk.z, "#fb7185", 15);
              playSound("wrong");
            }
          }

          if (player.z > RAMP_START_Z) {
            player.y = DECK_Y + player.halfH;
            player.rx = 0;
            if (Math.abs(player.x - roadCenterX(player.z)) > SKYWAY_HALF_W + 0.35) {
              phase = "offtrack";
              player.smashed = true;
              player.vrZ = player.x > roadCenterX(player.z) ? -3.0 : 3.0;
              player.vrX = 2.0;
              failReason = "Drove off the skyway curve";
              addPopup("😱 OFF THE SKYWAY!", player.x, player.y + 1.8, player.z, "#fb7185", 17);
              playSound("wrong");
            }
          } else if (player.z > RAMP_END_Z) {
            if (Math.abs(player.x) > RAMP_HALF_W + 0.25) {
              phase = "offtrack";
              player.smashed = true;
              player.vz *= 0.25;
              player.vy = 4.0;
              player.vrY = 5.0;
              shakeMag = 1.0;
              failReason = "Missed the launch ramp wall";
              addPopup("🧱 HIT RAMP WALL!", player.x, player.y + 1.8, player.z, "#fb7185", 17);
              playSound("wrong");
            } else {
              player.y = rampSurfaceY(player.z) + player.halfH;
              player.rx = 0.24;
            }
          } else {
            phase = "airborne";
            const launchSpeed = -player.vz;
            // Flatter stunt arc (0.22 instead of 0.36) so boosted jumps plow straight through traffic & car walls
            player.vy = launchSpeed * 0.22;
            player.y = RAMP_TOP_Y + player.halfH;
            player.rx = 0.24;
            player.vrX = -0.2;
            score += 40;
            api.setScore(score);
            addPopup("🚀 RAMP LAUNCH! +40", player.x, player.y + 2.0, player.z, "#38bdf8", 16);
            playSound("smash");
          }
        } else if (phase === "offtrack") {
          offtrackTimer += dt;
          player.vy -= 24 * dt;
          player.x += player.vx * dt;
          player.y = Math.max(player.halfH, player.y + player.vy * dt);
          player.z += player.vz * dt;
          player.rx += player.vrX * dt;
          player.ry += player.vrY * dt;
          player.rz += player.vrZ * dt;
          if (offtrackTimer >= 1.05) {
            finishCrashRun();
          }
        } else if (phase === "airborne") {
          player.vx += steer * 11 * dt;
          player.vx *= Math.max(0, 1 - 1.0 * dt);
          player.vy -= 23 * dt;
          player.x = Math.max(-ARENA_X, Math.min(ARENA_X, player.x + player.vx * dt));
          player.y += player.vy * dt;
          player.z += player.vz * dt;
          player.rx += player.vrX * dt;
          player.ry = -steer * 0.22;

          for (const r of rings) {
            if (r.collected) continue;
            if (Math.hypot(player.x - r.x, player.y - r.y, player.z - r.z) < 4.2) {
              r.collected = true;
              if (r.mesh) r.mesh.visible = false;
              if (r.isTrap) {
                score = Math.floor(score * 0.5);
                api.setScore(score);
                addPopup(r.label, r.x, r.y + 1.5, r.z, r.color, 18);
                playSound("wrong");
              } else {
                if (r.mult > 1) {
                  multiplier = Math.min(6, Math.max(multiplier, r.mult));
                  score += 50 * r.mult;
                }
                if (r.grantBreaker) {
                  breakerCharge = 100;
                  score += 80;
                }
                api.setScore(score);
                addPopup(r.label, r.x, r.y + 1.5, r.z, r.color, 18);
                playSound("boom");
              }
            }
          }

            if (player.y <= player.halfH && player.z < RAMP_END_Z) {
              player.y = player.halfH;
              player.vy = Math.abs(player.vy) * 0.25;
              phase = "crash";
              player.smashed = true;
              applyVisualDamage(1);
              shakeMag = Math.max(shakeMag, 0.75);
              spawnParticles(player.x, 0.8, player.z, 8, ["#fb923c", "#facc15"]);
              playSound("smash");
            }
        } else if (phase === "crash") {
          crashTimer -= dt;
          const forwardNudge = (keys.up || keys.boost ? -1 : 0) + (keys.down ? 1 : 0);
          player.vx += steer * 17 * dt;
          player.vz += forwardNudge * 15 * dt;
          player.vy -= 23 * dt;

          player.x += player.vx * dt;
          player.y += player.vy * dt;
          player.z += player.vz * dt;
          player.rx += player.vrX * dt;
          player.ry += player.vrY * dt;
          player.rz += player.vrZ * dt;

          const cliffSafe =
            currentScenario.id === "cliff" &&
            (Math.abs(player.x) > CLIFF_HALF_X || player.z < CLIFF_MIN_Z);
          if (!cliffSafe && player.y <= player.halfH) {
            player.y = player.halfH;
            player.vy = Math.abs(player.vy) > 3.5 ? Math.abs(player.vy) * 0.3 : 0;
            player.vx *= Math.max(0, 1 - 2.0 * dt);
            player.vz *= Math.max(0, 1 - 2.0 * dt);
            player.vrX *= 0.8;
            player.vrY *= 0.85;
            player.vrZ *= 0.8;
          } else if (cliffSafe && player.y < -1.0) {
            // Keep player stunt car back atop overlook so kids can keep triggering Aftertouch / Crashbreaker!
            player.y = 4.0;
            player.x = Math.max(-CLIFF_HALF_X + 2, Math.min(CLIFF_HALF_X - 2, player.x));
            player.z = Math.max(CLIFF_MIN_Z + 3, player.z);
            player.vx *= -0.4;
            player.vz = 5;
          }

          if (player.x < -ARENA_X || player.x > ARENA_X) {
            player.x = Math.max(-ARENA_X, Math.min(ARENA_X, player.x));
            player.vx *= -0.5;
          }
          if (player.z < ARENA_Z_MIN || player.z > ARENA_Z_MAX) {
            player.z = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, player.z));
            player.vz *= -0.5;
          }

          if (crashTimer <= 0) {
            settleTimer += dt;
            if (settleTimer >= 0.65) {
              finishCrashRun();
            }
          }
        }

        for (const r of rings) {
          if (!r.collected && r.mesh) r.mesh.rotation.y += dt * 1.4;
        }

        // Live moving traffic for roadway / freeway / train scenarios
        if (
          (currentScenario.id === "roadway" ||
            currentScenario.id === "freeway" ||
            currentScenario.id === "train") &&
          (phase === "approach" || phase === "airborne" || (phase === "crash" && crashTimer > 1.5))
        ) {
          trafficSpawnTimer -= dt;
          if (trafficSpawnTimer <= 0) {
            const laneList =
              currentScenario.id === "freeway"
                ? FREEWAY_LANES
                : currentScenario.id === "train"
                ? [
                    { z: -9.5, dir: 1, speed: 12.0 },
                    { z: -31.5, dir: -1, speed: 12.4 }
                  ]
                : ROADWAY_LANES;
            trafficSpawnTimer =
              currentScenario.id === "freeway"
                ? 0.52
                : currentScenario.id === "roadway"
                ? 0.58
                : phase === "crash"
                ? 0.85
                : 1.15;
            const lane = laneList[Math.floor(Math.random() * laneList.length)];
            spawnCrossVehicle(lane);
          }
        }

        updateTrain(dt);

        // Player collides with scenario targets
        if (phase === "airborne" || phase === "crash") {
          for (const a of actors) {
            if (a.smashed) continue;
            if (
              checkAABB(
                player.x,
                player.y,
                player.z,
                player.halfW + 0.3,
                player.halfH + 0.3,
                player.halfL + 0.3,
                a.x,
                a.y,
                a.z,
                a.halfW,
                a.halfH,
                a.halfL
              )
            ) {
              if (phase === "airborne") {
                phase = "crash";
                player.smashed = true;
                player.vrX = 2.4;
                player.vrY = 2.1;
                hitStopTimer = 0.06;
                shakeMag = Math.max(shakeMag, 1.0);
              }
              const pushX = (a.x - player.x) * 2.1 + player.vx * 0.65;
              const pushZ = (a.z - player.z) * 2.1 + player.vz * 0.65;
              applyVisualDamage(0.65);
              smashActor(a, pushX, 9.5 + Math.random() * 5, pushZ);
              player.vx *= 0.72;
              player.vz *= 0.72;
              player.vy = Math.max(player.vy, 3.0);
            }
          }
        }

        const buildingBlocks = [];
        for (let i = actors.length - 1; i >= 0; i--) {
          const a = actors[i];
          if (!a.smashed) {
            if (a.vx !== 0) {
              a.x += a.vx * dt;
              if ((a.despawnX > 0 && a.x > a.despawnX) || (a.despawnX < 0 && a.x < a.despawnX)) {
                if (a.mesh && scenarioGroup) scenarioGroup.remove(a.mesh);
                actors.splice(i, 1);
                continue;
              }
            }
            if (a.kind === "building" && a.row > 0) buildingBlocks.push(a);
          } else {
            a.vy -= 22 * dt;
            a.x += a.vx * dt;
            a.y += a.vy * dt;
            a.z += a.vz * dt;
            a.rx += a.vrX * dt;
            a.ry += a.vrY * dt;
            a.rz += a.vrZ * dt;

            const overCliffEdge =
              currentScenario.id === "cliff" &&
              (Math.abs(a.x) > CLIFF_HALF_X || a.z < CLIFF_MIN_Z);

            if (!overCliffEdge) {
              if (a.y <= a.halfH) {
                a.y = a.halfH;
                a.vy = Math.abs(a.vy) > 3.5 ? Math.abs(a.vy) * 0.3 : 0;
                a.vx *= Math.max(0, 1 - 2.6 * dt);
                a.vz *= Math.max(0, 1 - 2.6 * dt);
                a.vrX *= 0.78;
                a.vrY *= 0.82;
                a.vrZ *= 0.78;
              }
              if (a.x < -ARENA_X || a.x > ARENA_X) {
                a.x = Math.max(-ARENA_X, Math.min(ARENA_X, a.x));
                a.vx *= -0.45;
              }
              if (a.z < ARENA_Z_MIN || a.z > ARENA_Z_MAX) {
                a.z = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, a.z));
                a.vz *= -0.45;
              }
            } else if (!a.cliffScored && a.y < -1.5) {
              a.cliffScored = true;
              cliffDrops++;
              const bonus = Math.round(200 * multiplier);
              score += bonus;
              api.setScore(score);
              addPopup(`🏔️ CLIFF DROP! +${bonus}`, a.x, 2.0, Math.max(CLIFF_MIN_Z, a.z), "#38bdf8", 17);
              playSound("boom");
            }

            const speedSq = a.vx * a.vx + a.vy * a.vy + a.vz * a.vz;
            if (speedSq > 16) {
              for (const other of actors) {
                if (other === a || other.smashed) continue;
                if (
                  checkAABB(
                    a.x,
                    a.y,
                    a.z,
                    a.halfW,
                    a.halfH,
                    a.halfL,
                    other.x,
                    other.y,
                    other.z,
                    other.halfW,
                    other.halfH,
                    other.halfL
                  )
                ) {
                  smashActor(
                    other,
                    a.vx * 0.65 + (other.x - a.x) * 2.2,
                    6.5 + Math.random() * 4.5,
                    a.vz * 0.65 + (other.z - a.z) * 2.2,
                    other.vx !== 0 ? "PILEUP!" : null
                  );
                }
              }
            }
          }

          if (!a.smashed && a.vx !== 0) {
            for (const pile of actors) {
              if (!pile.smashed) continue;
              if (
                checkAABB(
                  a.x,
                  a.y,
                  a.z,
                  a.halfW,
                  a.halfH,
                  a.halfL,
                  pile.x,
                  pile.y,
                  pile.z,
                  pile.halfW,
                  pile.halfH,
                  pile.halfL
                )
              ) {
                smashActor(a, -a.vx * 0.4, 7.5, (Math.random() - 0.5) * 8, "🚦 PILEUP!");
                break;
              }
            }
          }
        }

        for (const blk of buildingBlocks) {
          if (blk.smashed) continue;
          const hasSupport = actors.some(
            (sup) =>
              !sup.smashed &&
              sup.buildingGroupId === blk.buildingGroupId &&
              sup.row === blk.row - 1 &&
              Math.abs(sup.x - blk.x) < blk.halfW * 2.1
          );
          if (!hasSupport) {
            smashActor(blk, (Math.random() - 0.5) * 4, 2.0, (Math.random() - 0.5) * 4, "🏢 COLLAPSE!");
          }
        }

        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life -= dt;
          const prog = 1 - sw.life / sw.maxLife;
          sw.r = 1.5 + prog * sw.maxR;
          if (sw.mesh) {
            sw.mesh.scale.setScalar(sw.r);
            sw.mesh.material.opacity = Math.max(0, (1 - prog) * 0.72);
          }
          if (sw.life <= 0) {
            if (sw.mesh && scenarioGroup) scenarioGroup.remove(sw.mesh);
            shockwaves.splice(i, 1);
          }
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          p.vy -= 22 * dt;
          p.x += p.vx * dt;
          p.y = Math.max(0.2, p.y + p.vy * dt);
          p.z += p.vz * dt;
          if (p.mesh) {
            p.mesh.position.set(p.x, p.y, p.z);
            p.mesh.rotation.x += dt * 6;
            p.mesh.rotation.y += dt * 7;
            p.mesh.scale.setScalar(Math.max(0.05, p.life));
          }
          if (p.life <= 0) {
            if (p.mesh && scenarioGroup) scenarioGroup.remove(p.mesh);
            particles.splice(i, 1);
          }
        }

        for (let i = popups.length - 1; i >= 0; i--) {
          popups[i].life -= dt;
          popups[i].wy += dt * 2.2;
          if (popups[i].life <= 0) popups.splice(i, 1);
        }

        syncThreeTransforms(dt, isBoosting);
      }

      function lerp(a, b, alpha) {
        return a + (b - a) * alpha;
      }

      function syncThreeTransforms(dt, isBoosting) {
        if (!scene || !camera) return;

        if (player.mesh) {
          player.mesh.position.set(player.x, player.y, player.z);
          player.mesh.rotation.set(player.rx, player.ry, player.rz);
          if (player.flameMesh) {
            player.flameMesh.visible = phase === "approach" && (isBoosting || -player.vz > 20);
            const pulse = isBoosting ? 1.4 + Math.sin(elapsed * 42) * 0.35 : 0.75 + Math.sin(elapsed * 28) * 0.15;
            player.flameMesh.scale.set(isBoosting ? 1.3 : 0.9, pulse, isBoosting ? 1.3 : 0.9);
          }
        }

        for (const a of actors) {
          if (!a.mesh) continue;
          a.mesh.position.set(a.x, a.y, a.z);
          a.mesh.rotation.set(a.rx, a.ry, a.rz);
        }

        let targetCamX = 0;
        let targetCamY = 8;
        let targetCamZ = 70;
        let targetLookX = 0;
        let targetLookY = 3;
        let targetLookZ = 0;
        let targetFov = 62;

        if (phase === "approach") {
          targetFov = isBoosting ? 70 : 62;
          targetCamX = player.x * 0.78;
          targetCamY = player.y + 4.3;
          targetCamZ = player.z + 10.6;
          targetLookX = roadCenterX(Math.max(RAMP_END_Z, player.z - 16)) * 0.6 + player.x * 0.4;
          targetLookY = player.y + 0.9;
          targetLookZ = player.z - 16;
        } else if (phase === "airborne") {
          targetFov = 65;
          targetCamX = player.x * 0.55 + 4.5;
          targetCamY = Math.max(10.5, player.y + 5.0);
          targetCamZ = player.z + 13.5;
          targetLookX = player.x * 0.35;
          targetLookY = 2.6;
          targetLookZ = -12;
        } else if (phase === "offtrack") {
          targetCamX = player.x + 6;
          targetCamY = player.y + 6;
          targetCamZ = player.z + 10;
          targetLookX = player.x;
          targetLookY = player.y;
          targetLookZ = player.z;
        } else {
          targetFov = 58;
          targetCamX = 12.0 + player.x * 0.18;
          targetCamY = 18.0;
          targetCamZ = 9.0;
          targetLookX = player.x * 0.25;
          targetLookY = 2.0;
          targetLookZ = -13.5;
        }

        const camFollow = 1 - Math.exp(-8.5 * Math.max(0.008, dt));
        camPos.x = lerp(camPos.x, targetCamX, camFollow);
        camPos.y = lerp(camPos.y, targetCamY, camFollow);
        camPos.z = lerp(camPos.z, targetCamZ, camFollow);
        camLook.x = lerp(camLook.x, targetLookX, camFollow);
        camLook.y = lerp(camLook.y, targetLookY, camFollow);
        camLook.z = lerp(camLook.z, targetLookZ, camFollow);

        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();

        const sx = (Math.random() - 0.5) * shakeMag * 1.1;
        const sy = (Math.random() - 0.5) * shakeMag * 0.9;
        camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
        camera.lookAt(camLook.x, camLook.y, camLook.z);
      }

      function projectToScreen(wx, wy, wz) {
        if (camera && window.THREE) {
          const v = new window.THREE.Vector3(wx, wy, wz).project(camera);
          return {
            x: (v.x * 0.5 + 0.5) * w,
            y: (-v.y * 0.5 + 0.5) * h,
            visible: v.z <= 1
          };
        }
        return {
          x: w * 0.5 + wx * 6,
          y: h * 0.58 - wy * 10 + (wz + 12) * 3,
          visible: true
        };
      }

      function drawFallbackScene(targetCtx) {
        const grad = targetCtx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "#090d24");
        grad.addColorStop(1, "#1e1b4b");
        targetCtx.fillStyle = grad;
        targetCtx.fillRect(0, 0, w, h);

        targetCtx.fillStyle = "rgba(56, 189, 248, 0.25)";
        targetCtx.fillRect(w * 0.5 - 48, 40, 96, h - 80);

        for (const a of actors) {
          const pt = projectToScreen(a.x, a.y, a.z);
          targetCtx.fillStyle = a.smashed ? "#fb923c" : a.color;
          targetCtx.fillRect(pt.x - 10, pt.y - 6, 20, 12);
        }

        const pPt = projectToScreen(player.x, player.y, player.z);
        targetCtx.fillStyle = "#38bdf8";
        targetCtx.fillRect(pPt.x - 12, pPt.y - 8, 24, 16);
      }

      function draw(targetCtx, width, height) {
        w = width;
        h = height;

        if (renderer && scene && camera) {
          if (targetCtx.clearRect) targetCtx.clearRect(0, 0, w, h);
          renderer.render(scene, camera);
        } else {
          drawFallbackScene(targetCtx);
        }

        if (screenFlash > 0.02) {
          targetCtx.save();
          targetCtx.globalAlpha = Math.min(0.45, screenFlash);
          targetCtx.fillStyle = "#fed7aa";
          targetCtx.fillRect(0, 0, w, h);
          targetCtx.restore();
        }

        targetCtx.save();
        const dollarDamage = score * 1000;
        const medal = getMedalStatus(score);
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
        targetCtx.beginPath();
        targetCtx.roundRect(10, 10, Math.min(w - 20, 224), 54, 12);
        targetCtx.fill();
        targetCtx.strokeStyle = medal ? "#facc15" : "rgba(56, 189, 248, 0.55)";
        targetCtx.lineWidth = 1.6;
        targetCtx.stroke();

        targetCtx.fillStyle = "#fde047";
        targetCtx.font = "800 14.5px system-ui, sans-serif";
        targetCtx.textAlign = "left";
        targetCtx.fillText(`💥 $${dollarDamage.toLocaleString()} ${medal ? medal.icon : ""}`, 20, 29);

        targetCtx.fillStyle = "#cbd5e1";
        targetCtx.font = "700 11px system-ui, sans-serif";
        const phaseLabel =
          phase === "approach"
            ? `${currentScenario.label} • ${Math.round(-player.vz * 3)} MPH`
            : phase === "airborne"
            ? `${currentScenario.label} • STUNT AIR!`
            : phase === "offtrack"
            ? `WIPEOUT!`
            : `CHAOS ${Math.max(0, crashTimer).toFixed(1)}s • ${multiplier}x MULT`;
        targetCtx.fillText(phaseLabel, 20, 44);

        // Mini Bronze/Silver/Gold Medal progress bar inside left HUD card
        targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
        targetCtx.fillRect(20, 50, 198, 6);
        targetCtx.fillStyle = medal && medal.label === "GOLD" ? "#facc15" : "#38bdf8";
        targetCtx.fillRect(20, 50, (198 * Math.min(950, score)) / 950, 6);

        const meterW = Math.min(126, w * 0.34);
        const meterX = w - meterW - 10;
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
        targetCtx.beginPath();
        targetCtx.roundRect(meterX, 10, meterW, 54, 12);
        targetCtx.fill();

        targetCtx.fillStyle = breakerCharge >= 100 ? "#fb7185" : "#94a3b8";
        targetCtx.font = "800 11px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.fillText(
          breakerCharge >= 100 ? "💥 BREAKER READY!" : `BREAKER ${Math.floor(breakerCharge)}%`,
          meterX + meterW * 0.5,
          29
        );
        targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
        targetCtx.fillRect(meterX + 10, 38, meterW - 20, 10);
        targetCtx.fillStyle = breakerCharge >= 100 ? "#f43f5e" : "#f97316";
        targetCtx.fillRect(meterX + 10, 38, ((meterW - 20) * Math.min(100, breakerCharge)) / 100, 10);

        if (phase === "approach" && elapsed < 3.6) {
          const bannerW = Math.min(w - 28, 304);
          targetCtx.fillStyle = "rgba(15, 23, 42, 0.88)";
          targetCtx.beginPath();
          targetCtx.roundRect(w * 0.5 - bannerW * 0.5, 72, bannerW, 40, 12);
          targetCtx.fill();
          targetCtx.fillStyle = "#38bdf8";
          targetCtx.font = "800 12.5px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          targetCtx.fillText(currentScenario.goalText, w * 0.5, 90);
          targetCtx.fillStyle = "#f8fafc";
          targetCtx.font = "700 11px system-ui, sans-serif";
          targetCtx.fillText(
            hasManualSteered ? "Line up the Gold Ramp at the end!" : "Steer the curve & hit the Gold Ramp!",
            w * 0.5,
            105
          );
        } else if (phase === "crash" && breakerCharge >= 100) {
          targetCtx.fillStyle = "#fef08a";
          targetCtx.font = "900 14px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          targetCtx.fillText("🔥 TAP 💥 CRASHBREAKER OR PRESS SPACE! 🔥", w * 0.5, 82);
        }

        for (const p of popups) {
          const pt = projectToScreen(p.wx, p.wy, p.wz);
          if (!pt.visible) continue;
          targetCtx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
          targetCtx.font = `900 ${p.size}px system-ui, sans-serif`;
          targetCtx.textAlign = "center";
          targetCtx.strokeStyle = "#090d24";
          targetCtx.lineWidth = 4;
          if (targetCtx.strokeText) targetCtx.strokeText(p.text, pt.x, pt.y);
          targetCtx.fillStyle = p.color;
          targetCtx.fillText(p.text, pt.x, pt.y);
        }
        targetCtx.globalAlpha = 1;

        const leftW = Math.min(165, w * 0.42);
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.74)";
        targetCtx.beginPath();
        targetCtx.roundRect(14, h - 54, leftW, 40, 12);
        targetCtx.fill();
        targetCtx.fillStyle = "#cbd5e1";
        targetCtx.font = "700 12px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.fillText(
          phase === "crash" ? "◀▶ DRAG: AFTERTOUCH" : "◀▶ STEER THE CURVE",
          14 + leftW * 0.5,
          h - 30
        );

        const btn = getActionButtonRect();
        const canBreaker = phase === "crash" && breakerCharge >= 100;
        const isBoostMode = phase === "approach";
        const pulse = canBreaker ? 1 + Math.sin(elapsed * 14) * 0.04 : 1;

        targetCtx.translate(btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
        targetCtx.scale(pulse, pulse);
        targetCtx.fillStyle = canBreaker
          ? "#e11d48"
          : isBoostMode
          ? boostHold || keys.up
            ? "#ea580c"
            : "#0284c7"
          : "rgba(30, 41, 59, 0.85)";
        targetCtx.beginPath();
        targetCtx.roundRect(-btn.w * 0.5, -btn.h * 0.5, btn.w, btn.h, 14);
        targetCtx.fill();
        targetCtx.strokeStyle = canBreaker ? "#fef08a" : isBoostMode ? "#38bdf8" : "#475569";
        targetCtx.lineWidth = canBreaker ? 2.5 : 1.8;
        targetCtx.stroke();

        targetCtx.fillStyle = "#ffffff";
        targetCtx.font = "800 14px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        const btnText = isBoostMode
          ? "🔥 HOLD BOOST"
          : phase === "airborne"
          ? "🛸 AIRBOUND!"
          : canBreaker
          ? "💥 CRASHBREAKER!"
          : `⚡ CHARGE ${Math.floor(breakerCharge)}%`;
        targetCtx.fillText(btnText, 0, 5);
        targetCtx.restore();
      }

      function isInsideRect(px, py, rect) {
        return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
      }

      function onKeyDown(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
        if (key === "ArrowUp" || key === "w" || key === "W" || key === "Shift") keys.up = true;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = true;
        if (key === " " || key === "b" || key === "B") {
          if (phase === "crash" && breakerCharge >= 100) {
            detonateCrashbreaker();
          } else if (phase === "approach") {
            keys.boost = true;
          }
        }
      }

      function onKeyUp(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
        if (key === "ArrowUp" || key === "w" || key === "W" || key === "Shift") keys.up = false;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
        if (key === " " || key === "b" || key === "B") keys.boost = false;
      }

      function onPointerDown(px, py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const btn = getActionButtonRect();
        if (isInsideRect(px, py, btn)) {
          activePointers.set(id, { mode: "action", startX: px, lastX: px, heldSec: 0, moved: false });
          if (phase === "approach") {
            boostHold = true;
            playSound("click");
          } else if (phase === "crash" && breakerCharge >= 100) {
            detonateCrashbreaker();
          }
          return;
        }
        // Start relative drag cleanly with zero sudden steering snap on initial click!
        activePointers.set(id, { mode: "steer", startX: px, lastX: px, heldSec: 0, moved: false });
        hasManualSteered = true;
      }

      function onPointerMove(px, py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const info = activePointers.get(id);
        if (!info || info.mode !== "steer") return;
        const dx = px - info.startX;
        if (Math.abs(dx) >= 6) {
          info.moved = true;
          const adj = dx > 0 ? dx - 6 : dx + 6;
          steerDrag = Math.max(-1, Math.min(1, adj / 90));
        } else if (!info.moved) {
          steerDrag = 0;
        }
        info.lastX = px;
      }

      function onPointerUp(_px, _py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const info = activePointers.get(id);
        activePointers.delete(id);
        if (info && info.mode === "action") {
          boostHold = false;
        }
        const stillSteering = Array.from(activePointers.values()).some((p) => p.mode === "steer");
        if (!stillSteering) steerDrag = 0;
      }

      function onResize(newW, newH) {
        w = Math.max(260, newW || 360);
        h = Math.max(300, newH || 520);
        if (renderer && camera) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        }
      }

      function destroy() {
        if (renderer) {
          if (renderer.domElement && renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
          renderer.dispose();
          renderer = null;
        }
        for (const g of createdGeometries) {
          if (g && g.dispose) g.dispose();
        }
        for (const m of createdMaterials) {
          if (m && m.dispose) m.dispose();
        }
        createdGeometries.length = 0;
        createdMaterials.length = 0;
        scene = null;
        camera = null;
        worldGroup = null;
        scenarioGroup = null;
        sharedGeos = null;
        sharedMats = null;
        activePointers.clear();
      }

      return {
        init,
        update,
        draw,
        onKeyDown,
        onKeyUp,
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onResize,
        destroy,
        getDebugState: () => ({
          phase,
          scenario: currentScenario.id,
          x: player.x,
          z: player.z,
          roadX: roadCenterX(player.z),
          steerSmooth,
          damageLevel: player.damageLevel
        })
      };
    }
  });
})();
