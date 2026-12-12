// Cosmic Crash Junction 3D (Three.js Burnout-style Ramp & Chain-Reaction Stunt Prototype)
window.MiniGameLab.registerGame({
  id: "crash-junction",
  title: "Crash Junction 3D",
  icon: "💥",
  controlsHint: "Steer: ←/→ or Drag • Boost Ramp: ↑/W • Crashbreaker: Space / 💥 Button",
  create(ctx, api) {
    const MAX_SIM_ACTORS = 85;
    const CHAOS_DURATION = 13.5;
    const RAMP_START_Z = 26;
    const RAMP_END_Z = 12;
    const RAMP_HEIGHT = 4.6;
    const ARENA_X = 33;
    const ARENA_Z_MIN = -43;
    const ARENA_Z_MAX = 11;

    const CROSS_LANES = [
      { z: 2.2, dir: 1, speed: 12.5 },
      { z: -12.0, dir: -1, speed: 14.0 },
      { z: -24.5, dir: 1, speed: 13.0 }
    ];

    const keys = { left: false, right: false, up: false, down: false, boost: false };
    const activePointers = new Map();

    let w = 360;
    let h = 520;
    let renderer = null;
    let scene = null;
    let camera = null;
    let explosionLight = null;
    let worldGroup = null;

    // Resource tracking for clean disposal
    const createdGeometries = [];
    const createdMaterials = [];
    let sharedGeos = null;
    let sharedMats = null;

    let phase = "approach"; // "approach" | "airborne" | "crash" | "done"
    let score = 0;
    let multiplier = 1;
    let crashTimer = CHAOS_DURATION;
    let settleTimer = 0;
    let elapsed = 0;
    let trafficSpawnTimer = 0.5;
    let sfxCooldown = 0;
    let shakeMag = 0;
    let screenFlash = 0;
    let breakerCharge = 0;
    let breakerCount = 0;
    let smashCount = 0;
    let buildingsHit = 0;
    let maxCombo = 1;
    let hitStreak = 0;
    let streakTimer = 0;
    let camYawOffset = 0;

    let steerDrag = 0;
    let boostHold = false;
    let hasManualSteered = false;

    const player = {
      x: 0,
      y: 0.72,
      z: 60,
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
      halfL: 2.05,
      fuel: 1.0,
      smashed: false,
      mesh: null,
      flameMesh: null
    };

    const actors = [];
    const rings = [];
    const shockwaves = [];
    const particles = [];
    const popups = [];

    function trackGeo(geo) {
      createdGeometries.push(geo);
      return geo;
    }

    function trackMat(mat) {
      createdMaterials.push(mat);
      return mat;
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
        life: 1.25,
        maxLife: 1.25,
        color: color || "#fde047",
        size: size || 16
      });
      if (popups.length > 26) popups.shift();
    }

    function getActionButtonRect() {
      const bw = Math.min(182, Math.max(138, w * 0.44));
      const bh = 48;
      return {
        x: w - bw - 14,
        y: h - bh - 14,
        w: bw,
        h: bh
      };
    }

    function buildVehicleMesh(kind, bodyColorHex, roofColorHex) {
      if (!window.THREE || !sharedGeos) return null;
      const THREE = window.THREE;
      const g = new THREE.Group();
      const bodyMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: bodyColorHex,
          roughness: 0.38,
          metalness: 0.25
        })
      );

      let bw = 2.0;
      let bh = 0.8;
      let bl = 4.0;
      if (kind === "bus") {
        bw = 2.4;
        bh = 1.95;
        bl = 7.6;
      } else if (kind === "truck" || kind === "tanker") {
        bw = 2.45;
        bh = 1.1;
        bl = 6.6;
      } else if (kind === "stack") {
        bw = 1.95;
        bh = 0.72;
        bl = 3.6;
      }

      const chassis = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
      chassis.scale.set(bw, bh, bl);
      chassis.position.y = 0;
      g.add(chassis);

      if (kind === "bus") {
        const winStrip = new THREE.Mesh(sharedGeos.unitBox, sharedMats.glass);
        winStrip.scale.set(bw + 0.04, 0.55, bl * 0.84);
        winStrip.position.set(0, 0.35, -0.2);
        g.add(winStrip);
      } else if (kind === "truck") {
        const cargoMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: roofColorHex || "#e2e8f0",
            roughness: 0.55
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

      // 4 Wheels
      const wheelX = bw * 0.48;
      const wheelZ = bl * 0.32;
      const wheelY = -bh * 0.38;
      const positions = [
        [-wheelX, wheelY, -wheelZ],
        [wheelX, wheelY, -wheelZ],
        [-wheelX, wheelY, wheelZ],
        [wheelX, wheelY, wheelZ]
      ];
      for (const [wx, wy, wz] of positions) {
        const wheel = new THREE.Mesh(sharedGeos.wheel, sharedMats.tire);
        wheel.rotation.z = Math.PI * 0.5;
        wheel.position.set(wx, wy, wz);
        g.add(wheel);
      }

      // Headlights
      const hlL = new THREE.Mesh(sharedGeos.unitBox, sharedMats.headlight);
      hlL.scale.set(0.32, 0.18, 0.08);
      hlL.position.set(-bw * 0.3, 0.05, -bl * 0.51);
      g.add(hlL);
      const hlR = hlL.clone();
      hlR.position.x = bw * 0.3;
      g.add(hlR);

      return g;
    }

    function initThreeScene() {
      if (!window.THREE || typeof document === "undefined") return;
      const THREE = window.THREE;
      const container = api.getContainer ? api.getContainer() : null;
      if (!container) return;

      // Guard WebGL creation for restricted environments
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
      scene.background = new THREE.Color("#0b1029");
      scene.fog = new THREE.FogExp2("#0b1029", 0.0068);

      camera = new THREE.PerspectiveCamera(62, Math.max(0.4, w / Math.max(1, h)), 0.5, 220);
      camera.position.set(0, 7, 72);

      const hemi = new THREE.HemisphereLight("#bae6fd", "#1e1b4b", 0.95);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight("#fff7ed", 1.25);
      sun.position.set(22, 42, 26);
      scene.add(sun);
      const neonFill = new THREE.DirectionalLight("#38bdf8", 0.55);
      neonFill.position.set(-28, 18, -20);
      scene.add(neonFill);

      explosionLight = new THREE.PointLight("#fb923c", 0, 48, 1.5);
      explosionLight.position.set(0, 4, -10);
      scene.add(explosionLight);

      sharedGeos = {
        unitBox: trackGeo(new THREE.BoxGeometry(1, 1, 1)),
        wheel: trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10)),
        tankCyl: trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 1, 12)),
        barrelCyl: trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 1.45, 10)),
        flameCone: trackGeo(new THREE.ConeGeometry(0.42, 1.6, 8)),
        ringTorus: trackGeo(new THREE.TorusGeometry(2.5, 0.24, 10, 28)),
        shockSphere: trackGeo(new THREE.SphereGeometry(1, 18, 14)),
        particleBox: trackGeo(new THREE.BoxGeometry(0.55, 0.55, 0.55)),
        plane: trackGeo(new THREE.PlaneGeometry(1, 1))
      };

      sharedMats = {
        tire: trackMat(new THREE.MeshLambertMaterial({ color: "#0f172a" })),
        glass: trackMat(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.12, metalness: 0.7 })),
        headlight: trackMat(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
        tankerHazard: trackMat(new THREE.MeshStandardMaterial({ color: "#ef4444", roughness: 0.35 })),
        hazardStripe: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
        barrel: trackMat(new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.4 })),
        asphalt: trackMat(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.88 })),
        plaza: trackMat(new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.92 })),
        rampDeck: trackMat(new THREE.MeshStandardMaterial({ color: "#312e81", roughness: 0.45, metalness: 0.2 })),
        neonCyan: trackMat(new THREE.MeshBasicMaterial({ color: "#22d3ee" })),
        neonPink: trackMat(new THREE.MeshBasicMaterial({ color: "#f472b6" })),
        neonGold: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
        laneDash: trackMat(new THREE.MeshBasicMaterial({ color: "#e2e8f0" })),
        flame: trackMat(new THREE.MeshBasicMaterial({ color: "#fb923c" })),
        shock: trackMat(
          new THREE.MeshBasicMaterial({
            color: "#fb923c",
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide
          })
        )
      };

      worldGroup = new THREE.Group();
      scene.add(worldGroup);

      buildStaticEnvironment();
      buildPlayerVisuals();
    }

    function buildStaticEnvironment() {
      if (!window.THREE || !worldGroup) return;
      const THREE = window.THREE;

      // Ground plane beneath entire junction
      const ground = new THREE.Mesh(sharedGeos.plane, sharedMats.plaza);
      ground.rotation.x = -Math.PI * 0.5;
      ground.scale.set(160, 180, 1);
      ground.position.set(0, -0.02, -5);
      worldGroup.add(ground);

      // Approach Runway (z = +68 -> +26)
      const approachRoad = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
      approachRoad.scale.set(15.5, 0.2, 44);
      approachRoad.position.set(0, -0.1, 47);
      worldGroup.add(approachRoad);

      // Approach lane neon rails & center dashes
      for (const side of [-7.7, 7.7]) {
        const rail = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonCyan);
        rail.scale.set(0.32, 0.45, 58);
        rail.position.set(side, 0.3, 41);
        worldGroup.add(rail);
      }
      for (let z = 62; z >= 28; z -= 5) {
        const dash = new THREE.Mesh(sharedGeos.unitBox, sharedMats.laneDash);
        dash.scale.set(0.36, 0.05, 2.2);
        dash.position.set(0, 0.03, z);
        worldGroup.add(dash);
      }

      // Sloped Stunt Ramp (z = +26 -> +12, y = 0 -> 4.6)
      const rampLen = Math.hypot(RAMP_START_Z - RAMP_END_Z, RAMP_HEIGHT);
      const rampSlope = Math.atan2(RAMP_HEIGHT, RAMP_START_Z - RAMP_END_Z);
      const rampDeck = new THREE.Mesh(sharedGeos.unitBox, sharedMats.rampDeck);
      rampDeck.scale.set(15.5, 0.6, rampLen);
      rampDeck.position.set(0, RAMP_HEIGHT * 0.5 - 0.22, (RAMP_START_Z + RAMP_END_Z) * 0.5);
      rampDeck.rotation.x = rampSlope;
      worldGroup.add(rampDeck);

      // Glowing chevron boost strips on ramp
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        const cz = RAMP_START_Z - t * (RAMP_START_Z - RAMP_END_Z);
        const cy = t * RAMP_HEIGHT + 0.1;
        const strip = new THREE.Mesh(sharedGeos.unitBox, i % 2 === 0 ? sharedMats.neonGold : sharedMats.neonPink);
        strip.scale.set(10.5, 0.08, 0.85);
        strip.position.set(0, cy, cz);
        strip.rotation.x = rampSlope;
        worldGroup.add(strip);
      }

      // Ramp support wedge wall
      const rampBase = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
      rampBase.scale.set(15.4, RAMP_HEIGHT, 1.4);
      rampBase.position.set(0, RAMP_HEIGHT * 0.5, RAMP_END_Z + 0.7);
      worldGroup.add(rampBase);

      // 3 Cross-Traffic Highways in the Crash Zone
      for (const lane of CROSS_LANES) {
        const road = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
        road.scale.set(92, 0.12, 7.2);
        road.position.set(0, 0.01, lane.z);
        worldGroup.add(road);

        for (let x = -36; x <= 36; x += 6) {
          const dash = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonGold);
          dash.scale.set(2.4, 0.04, 0.28);
          dash.position.set(x, 0.08, lane.z);
          worldGroup.add(dash);
        }
      }

      // Northbound center stunt strip across intersection
      const midStrip = new THREE.Mesh(sharedGeos.unitBox, sharedMats.asphalt);
      midStrip.scale.set(14, 0.1, 56);
      midStrip.position.set(0, 0.0, -16);
      worldGroup.add(midStrip);

      // Perimeter skyline silhouette buildings (beyond playable bounds)
      const skyMat = trackMat(new THREE.MeshLambertMaterial({ color: "#1e1b4b" }));
      const skyConfigs = [
        [-38, 12, -52, 9, 24, 9],
        [-22, 16, -54, 11, 32, 10],
        [-4, 11, -55, 13, 22, 10],
        [15, 18, -53, 10, 36, 10],
        [34, 13, -51, 9, 26, 9]
      ];
      for (const [bx, by, bz, bw, bh, bd] of skyConfigs) {
        const tower = new THREE.Mesh(sharedGeos.unitBox, skyMat);
        tower.scale.set(bw, bh, bd);
        tower.position.set(bx, by, bz);
        worldGroup.add(tower);
        const cap = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonCyan);
        cap.scale.set(bw + 0.2, 0.5, bd + 0.2);
        cap.position.set(bx, bh - 0.5, bz);
        worldGroup.add(cap);
      }
    }

    function buildPlayerVisuals() {
      if (!window.THREE || !worldGroup) return;
      const THREE = window.THREE;
      const { carHex, accentHex } = parseAccentColor();
      player.mesh = buildVehicleMesh("car", carHex, accentHex);
      if (player.mesh) {
        // Turbo booster pods on rear
        const podMat = trackMat(new THREE.MeshBasicMaterial({ color: accentHex }));
        const pod = new THREE.Mesh(sharedGeos.unitBox, podMat);
        pod.scale.set(1.25, 0.42, 0.75);
        pod.position.set(0, 0.48, 1.55);
        player.mesh.add(pod);

        player.flameMesh = new THREE.Mesh(sharedGeos.flameCone, sharedMats.flame);
        player.flameMesh.rotation.x = Math.PI * 0.5;
        player.flameMesh.position.set(0, 0.3, 2.75);
        player.flameMesh.visible = false;
        player.mesh.add(player.flameMesh);

        worldGroup.add(player.mesh);
      }
    }

    function spawnActor(opts) {
      if (actors.length >= MAX_SIM_ACTORS) return null;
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
        mass: opts.mass || 1.0,
        value: opts.value || 60,
        explosive: Boolean(opts.explosive),
        smashed: false,
        color: opts.color || "#38bdf8",
        buildingGroupId: opts.buildingGroupId || null,
        row: opts.row || 0,
        despawnX: opts.despawnX || 0,
        mesh: null
      };

      if (worldGroup && window.THREE) {
        const THREE = window.THREE;
        if (a.kind === "barrel") {
          const m = new THREE.Mesh(sharedGeos.barrelCyl, sharedMats.barrel);
          m.position.set(a.x, a.y, a.z);
          worldGroup.add(m);
          a.mesh = m;
        } else if (a.kind === "building") {
          const mat = trackMat(
            new THREE.MeshStandardMaterial({
              color: a.color,
              roughness: 0.48,
              metalness: 0.15
            })
          );
          const m = new THREE.Mesh(sharedGeos.unitBox, mat);
          m.scale.set(a.halfW * 2, a.halfH * 2, a.halfL * 2);
          m.position.set(a.x, a.y, a.z);
          worldGroup.add(m);
          a.mesh = m;
        } else {
          const m = buildVehicleMesh(a.kind, a.color, opts.roofColor);
          if (m) {
            m.position.set(a.x, a.y, a.z);
            m.rotation.y = a.ry;
            worldGroup.add(m);
            a.mesh = m;
          }
        }
      }

      actors.push(a);
      return a;
    }

    function spawnBuildingTower(centerX, centerZ, cols, rows, palette, groupId) {
      const bw = 1.65;
      const bh = 1.45;
      const bd = 1.65;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const offsetX = (c - (cols - 1) * 0.5) * (bw * 2 + 0.18);
          spawnActor({
            kind: "building",
            x: centerX + offsetX,
            y: bh + r * (bh * 2 + 0.08),
            z: centerZ,
            halfW: bw,
            halfH: bh,
            halfL: bd,
            mass: 1.15,
            value: 45 + r * 12,
            color: palette[(r + c) % palette.length],
            buildingGroupId: groupId,
            row: r
          });
        }
      }
    }

    function spawnCarStack(centerX, centerZ) {
      const stackColors = ["#facc15", "#ef4444", "#38bdf8", "#a855f7", "#22c55e", "#f97316"];
      const rows = [
        { count: 3, y: 0.72 },
        { count: 2, y: 2.18 },
        { count: 1, y: 3.64 }
      ];
      let idx = 0;
      for (const tier of rows) {
        for (let c = 0; c < tier.count; c++) {
          const offsetX = (c - (tier.count - 1) * 0.5) * 2.25;
          spawnActor({
            kind: "stack",
            x: centerX + offsetX,
            y: tier.y,
            z: centerZ,
            ry: ((c % 2) * 2 - 1) * 0.14,
            halfW: 1.0,
            halfH: 0.7,
            halfL: 1.85,
            mass: 0.9,
            value: 50,
            color: stackColors[idx % stackColors.length],
            roofColor: "#f8fafc"
          });
          idx++;
        }
      }
    }

    function spawnCrossVehicle(lane, xOverride) {
      const roll = Math.random();
      let kind = "car";
      let halfW = 1.05;
      let halfH = 0.72;
      let halfL = 2.0;
      let mass = 1.0;
      let value = 60;
      let explosive = false;
      let color = "#facc15";
      let roofColor = "#e2e8f0";

      if (roll < 0.22) {
        kind = "tanker";
        halfW = 1.25;
        halfH = 1.3;
        halfL = 3.35;
        mass = 1.9;
        value = 180;
        explosive = true;
        color = "#f97316";
      } else if (roll < 0.45) {
        kind = "bus";
        halfW = 1.22;
        halfH = 1.35;
        halfL = 3.85;
        mass = 1.75;
        value = 115;
        color = "#eab308";
      } else if (roll < 0.68) {
        kind = "truck";
        halfW = 1.25;
        halfH = 1.25;
        halfL = 3.25;
        mass = 1.5;
        value = 95;
        color = "#3b82f6";
        roofColor = "#f1f5f9";
      } else {
        const carColors = ["#facc15", "#ec4899", "#22d3ee", "#4ade80", "#f87171"];
        color = carColors[Math.floor(Math.random() * carColors.length)];
      }

      const startX = typeof xOverride === "number" ? xOverride : lane.dir > 0 ? -42 : 42;
      const speedJitter = lane.speed * (0.88 + Math.random() * 0.28);
      spawnActor({
        kind,
        x: startX,
        y: halfH,
        z: lane.z,
        vx: lane.dir * speedJitter,
        ry: lane.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5,
        halfW,
        halfH,
        halfL,
        mass,
        value,
        explosive,
        color,
        roofColor,
        despawnX: lane.dir > 0 ? 48 : -48
      });
    }

    function spawnParticles(x, y, z, count, colors) {
      if (!worldGroup || !sharedGeos) return;
      const THREE = window.THREE;
      for (let i = 0; i < count; i++) {
        if (particles.length >= 110) break;
        const c = colors[i % colors.length];
        const mat = trackMat(new THREE.MeshBasicMaterial({ color: c }));
        const mesh = new THREE.Mesh(sharedGeos.particleBox, mat);
        mesh.position.set(x, y, z);
        const s = 0.45 + Math.random() * 0.75;
        mesh.scale.set(s, s, s);
        worldGroup.add(mesh);
        particles.push({
          x,
          y,
          z,
          vx: (Math.random() - 0.5) * 26,
          vy: 6 + Math.random() * 18,
          vz: (Math.random() - 0.5) * 26,
          life: 0.7 + Math.random() * 0.55,
          mesh
        });
      }
    }

    function populateJunction() {
      // Initial cross-traffic vehicles placed nicely across all 3 lanes so intersection is lively immediately
      spawnCrossVehicle(CROSS_LANES[0], -12);
      spawnCrossVehicle(CROSS_LANES[0], 6);
      spawnCrossVehicle(CROSS_LANES[1], 14);
      spawnCrossVehicle(CROSS_LANES[1], -4);
      spawnCrossVehicle(CROSS_LANES[2], -18);
      spawnCrossVehicle(CROSS_LANES[2], 3);

      // Guarantee a high-value Fuel Tanker crossing near the ramp landing zone early
      spawnActor({
        kind: "tanker",
        x: -16,
        y: 1.3,
        z: CROSS_LANES[1].z,
        vx: 10.5,
        ry: -Math.PI * 0.5,
        halfW: 1.25,
        halfH: 1.3,
        halfL: 3.35,
        mass: 1.9,
        value: 180,
        explosive: true,
        color: "#f97316",
        despawnX: 48
      });

      // 2 Stacked Car Pyramids
      spawnCarStack(-11.5, -5.5);
      spawnCarStack(11.5, -18.5);

      // Explosive Fuel Drum Clusters
      for (const [bx, bz] of [
        [-7.5, -5.2],
        [-6.4, -4.4],
        [8.0, -17.5],
        [0, -6.2],
        [-15.5, -16.2]
      ]) {
        spawnActor({
          kind: "barrel",
          x: bx,
          y: 0.75,
          z: bz,
          halfW: 0.6,
          halfH: 0.75,
          halfL: 0.6,
          mass: 0.55,
          value: 75,
          explosive: true
        });
      }

      // 3 Destructible 3D Building Towers
      spawnBuildingTower(-19.5, -18.5, 2, 3, ["#ec4899", "#a855f7", "#38bdf8"], "bldg-west");
      spawnBuildingTower(19.5, -6.0, 2, 3, ["#38bdf8", "#22d3ee", "#818cf8"], "bldg-east");
      spawnBuildingTower(18.5, -28.0, 2, 2, ["#f59e0b", "#fb7185"], "bldg-north");

      // Mid-air Multiplier & Bonus Hoops past the ramp lip
      const ringSpecs = [
        { x: -4.8, y: 6.3, z: 3.0, label: "2x SCORE!", mult: 2, grantBreaker: false, color: "#facc15" },
        { x: 4.8, y: 7.0, z: -2.0, label: "💥 BREAKER!", mult: 1, grantBreaker: true, color: "#f472b6" },
        { x: 0.0, y: 7.6, z: -9.5, label: "3x MEGA!", mult: 3, grantBreaker: false, color: "#22d3ee" }
      ];
      for (const spec of ringSpecs) {
        const ring = { ...spec, collected: false, mesh: null };
        if (worldGroup && window.THREE && sharedGeos) {
          const mat = trackMat(new window.THREE.MeshBasicMaterial({ color: spec.color }));
          const m = new window.THREE.Mesh(sharedGeos.ringTorus, mat);
          m.position.set(spec.x, spec.y, spec.z);
          worldGroup.add(m);
          ring.mesh = m;
        }
        rings.push(ring);
      }
    }

    function smashActor(target, impVx, impVy, impVz, labelOverride) {
      if (!target || target.smashed) return;
      target.smashed = true;
      target.vx = impVx;
      target.vy = Math.max(4.5, impVy);
      target.vz = impVz;
      target.vrX = (Math.random() - 0.5) * 9;
      target.vrY = (Math.random() - 0.5) * 10;
      target.vrZ = (Math.random() - 0.5) * 9;

      smashCount++;
      hitStreak++;
      streakTimer = 2.4;
      if (hitStreak > maxCombo) maxCombo = hitStreak;

      if (target.kind === "building") buildingsHit++;

      const pts = Math.round(target.value * multiplier);
      score += pts;
      api.setScore(score);

      breakerCharge = Math.min(100, breakerCharge + (target.explosive ? 30 : 20));

      const tag =
        labelOverride ||
        (target.kind === "tanker"
          ? "TANKER BOOM!"
          : target.kind === "bus"
          ? "BUS SMASH!"
          : target.kind === "building"
          ? "TOWER CRASH!"
          : target.kind === "stack"
          ? "CAR STACK!"
          : "SMASH!");
      addPopup(`${tag} +${pts}`, target.x, target.y + 1.8, target.z, "#fde047", 15);
      spawnParticles(target.x, target.y + 0.6, target.z, 6, ["#fb923c", "#facc15", "#f8fafc"]);

      if (target.explosive) {
        triggerExplosion(target.x, target.y + 0.5, target.z, 14.5, 19, "🔥 TANKER CHAIN!");
      } else {
        playSound("smash");
      }
    }

    function triggerExplosion(cx, cy, cz, radius, force, title) {
      shakeMag = Math.max(shakeMag, 1.35);
      screenFlash = Math.max(screenFlash, 0.45);
      playSound("boom");

      if (explosionLight) {
        explosionLight.position.set(cx, cy + 3, cz);
        explosionLight.intensity = 10;
      }

      let mesh = null;
      if (worldGroup && window.THREE && sharedGeos) {
        const mat = sharedMats.shock.clone();
        trackMat(mat);
        mesh = new window.THREE.Mesh(sharedGeos.shockSphere, mat);
        mesh.position.set(cx, Math.max(0.5, cy), cz);
        worldGroup.add(mesh);
      }
      shockwaves.push({
        x: cx,
        y: cy,
        z: cz,
        r: 1.5,
        maxR: radius,
        life: 0.55,
        maxLife: 0.55,
        mesh,
        hitIds: new Set()
      });
      spawnParticles(cx, cy + 1, cz, 16, ["#fb923c", "#ef4444", "#fef08a", "#ffffff"]);
      if (title) {
        addPopup(title, cx, cy + 3.2, cz, "#fb7185", 19);
      }

      // Immediate blast impulse against intact targets in blast core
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
            dx * inv * force * falloff + (Math.random() - 0.5) * 4,
            force * 0.72 * falloff + 4,
            dz * inv * force * falloff + (Math.random() - 0.5) * 4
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
      // Extend chaos clock slightly on Crashbreaker detonation so players watch the mayhem
      crashTimer = Math.min(CHAOS_DURATION, crashTimer + 2.5);
      // Launch player stunt car upward too for extra mid-air Aftertouch fun!
      player.vy = Math.max(player.vy, 11);
      triggerExplosion(player.x, player.y + 0.6, player.z, 22, 24, "💥 CRASHBREAKER!");
      return true;
    }

    function rampSurfaceY(z) {
      if (z <= RAMP_END_Z) return RAMP_HEIGHT;
      if (z >= RAMP_START_Z) return 0;
      const t = (RAMP_START_Z - z) / (RAMP_START_Z - RAMP_END_Z);
      return t * RAMP_HEIGHT;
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
      const summary = `Smashed ${smashCount} targets • ${buildingsHit} building blocks • Max ${multiplier}x (${breakerCount} Crashbreakers)`;
      api.endRun(score, summary);
    }

    function init() {
      const sz = api.getSize();
      w = sz.width || 360;
      h = sz.height || 520;

      actors.length = 0;
      rings.length = 0;
      shockwaves.length = 0;
      particles.length = 0;
      popups.length = 0;

      phase = "approach";
      score = 0;
      multiplier = 1;
      crashTimer = CHAOS_DURATION;
      settleTimer = 0;
      elapsed = 0;
      trafficSpawnTimer = 0.8;
      sfxCooldown = 0;
      shakeMag = 0;
      screenFlash = 0;
      breakerCharge = 0;
      breakerCount = 0;
      smashCount = 0;
      buildingsHit = 0;
      maxCombo = 1;
      hitStreak = 0;
      streakTimer = 0;
      camYawOffset = 0;

      player.x = 0;
      player.y = 0.72;
      player.z = 60;
      player.vx = 0;
      player.vy = 0;
      player.vz = -19;
      player.rx = 0;
      player.ry = 0;
      player.rz = 0;
      player.vrX = 0;
      player.vrY = 0;
      player.vrZ = 0;
      player.fuel = 1.0;
      player.smashed = false;

      initThreeScene();
      populateJunction();
      api.setScore(0);
    }

    function update(dt) {
      if (phase === "done") return;
      elapsed += dt;
      if (sfxCooldown > 0) sfxCooldown = Math.max(0, sfxCooldown - dt);
      if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 2.8);
      if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 1.9);
      if (streakTimer > 0) {
        streakTimer -= dt;
        if (streakTimer <= 0) hitStreak = 0;
      }
      if (explosionLight && explosionLight.intensity > 0) {
        explosionLight.intensity = Math.max(0, explosionLight.intensity - dt * 22);
      }

      const keySteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const steer = Math.max(-1, Math.min(1, keySteer + steerDrag));
      if (Math.abs(steer) > 0.1) hasManualSteered = true;
      const isBoosting = (keys.up || keys.boost || boostHold) && player.fuel > 0;

      // 1. Player update by phase
      if (phase === "approach") {
        const targetForward = isBoosting ? 42 : 25;
        const accel = isBoosting ? 28 : 11;
        const curSpeed = -player.vz;
        const nextSpeed = curSpeed + (targetForward - curSpeed) * Math.min(1, accel * dt * 0.25);
        player.vz = -nextSpeed;
        if (isBoosting) {
          player.fuel = Math.max(0, player.fuel - dt * 0.42);
          screenFlash = Math.max(screenFlash, 0.06);
        }
        player.vx = steer * 12.5;
        player.x = Math.max(-6.4, Math.min(6.4, player.x + player.vx * dt));
        player.z += player.vz * dt;
        player.ry = -steer * 0.16;

        if (player.z <= RAMP_START_Z && player.z > RAMP_END_Z) {
          player.y = rampSurfaceY(player.z) + player.halfH;
          player.rx = 0.31;
        } else if (player.z <= RAMP_END_Z) {
          // LAUNCH OFF THE RAMP!
          phase = "airborne";
          const launchSpeed = -player.vz;
          player.vy = launchSpeed * 0.41;
          player.y = RAMP_HEIGHT + player.halfH;
          player.rx = 0.38;
          player.vrX = -0.35;
          score += 25;
          api.setScore(score);
          addPopup("🚀 STUNT LAUNCH! +25", player.x, player.y + 1.8, player.z, "#38bdf8", 16);
          playSound("smash");
        } else {
          player.y = player.halfH;
          player.rx = 0;
        }
      } else if (phase === "airborne") {
        // Subtle mid-air Aftertouch nudging toward Multiplier Rings & Traffic
        player.vx += steer * 13 * dt;
        player.vx *= Math.max(0, 1 - 1.1 * dt);
        player.vy -= 21 * dt;
        player.x = Math.max(-ARENA_X, Math.min(ARENA_X, player.x + player.vx * dt));
        player.y += player.vy * dt;
        player.z += player.vz * dt;
        player.rx += player.vrX * dt;
        player.ry = -steer * 0.25;

        // Collect Mid-Air Multiplier & Breaker Rings
        for (const r of rings) {
          if (r.collected) continue;
          const dist = Math.hypot(player.x - r.x, player.y - r.y, player.z - r.z);
          if (dist < 4.0) {
            r.collected = true;
            if (r.mesh) r.mesh.visible = false;
            if (r.mult > 1) {
              multiplier = Math.min(6, multiplier * r.mult);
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

        // Ground landing triggers active crash phase
        if (player.y <= player.halfH && player.z < RAMP_END_Z) {
          player.y = player.halfH;
          player.vy = Math.abs(player.vy) * 0.28;
          phase = "crash";
          player.smashed = true;
          shakeMag = Math.max(shakeMag, 0.75);
          spawnParticles(player.x, 0.8, player.z, 8, ["#fb923c", "#facc15"]);
          playSound("smash");
        }
      } else if (phase === "crash") {
        crashTimer -= dt;
        camYawOffset += dt * 0.16;

        // Aftertouch Steering while wreck slides or flies!
        const forwardNudge = (keys.up || keys.boost ? -1 : 0) + (keys.down ? 1 : 0);
        player.vx += steer * 18 * dt;
        player.vz += forwardNudge * 15 * dt;
        player.vy -= 23 * dt;

        player.x += player.vx * dt;
        player.y += player.vy * dt;
        player.z += player.vz * dt;
        player.rx += player.vrX * dt;
        player.ry += player.vrY * dt;
        player.rz += player.vrZ * dt;

        if (player.y <= player.halfH) {
          player.y = player.halfH;
          player.vy = Math.abs(player.vy) > 3.2 ? Math.abs(player.vy) * 0.35 : 0;
          player.vx *= Math.max(0, 1 - 1.55 * dt);
          player.vz *= Math.max(0, 1 - 1.55 * dt);
          player.vrX *= 0.88;
          player.vrZ *= 0.88;
        }
        if (player.x < -ARENA_X || player.x > ARENA_X) {
          player.x = Math.max(-ARENA_X, Math.min(ARENA_X, player.x));
          player.vx *= -0.55;
        }
        if (player.z < ARENA_Z_MIN || player.z > ARENA_Z_MAX) {
          player.z = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, player.z));
          player.vz *= -0.55;
        }

        if (crashTimer <= 0) {
          settleTimer += dt;
          if (settleTimer >= 0.65) {
            finishCrashRun();
          }
        }
      }

      // Rotate floating rings for visual sparkle
      for (const r of rings) {
        if (!r.collected && r.mesh) {
          r.mesh.rotation.y += dt * 1.4;
        }
      }

      // 2. Spawn continuous cross-traffic into the pileup!
      if (phase === "approach" || phase === "airborne" || (phase === "crash" && crashTimer > 1.5)) {
        trafficSpawnTimer -= dt;
        if (trafficSpawnTimer <= 0) {
          trafficSpawnTimer = phase === "crash" ? 0.95 : 1.35;
          const lane = CROSS_LANES[Math.floor(Math.random() * CROSS_LANES.length)];
          spawnCrossVehicle(lane);
        }
      }

      // 3. Check player collisions against intact actors (both airborne direct hits & crash slides)
      if (phase === "airborne" || phase === "crash") {
        for (const a of actors) {
          if (a.smashed) continue;
          if (
            checkAABB(
              player.x,
              player.y,
              player.z,
              player.halfW + 0.25,
              player.halfH + 0.25,
              player.halfL + 0.25,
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
              player.vrX = 3.5;
              player.vrY = 2.8;
              shakeMag = Math.max(shakeMag, 1.0);
            }
            const pushX = (a.x - player.x) * 2.2 + player.vx * 0.65;
            const pushZ = (a.z - player.z) * 2.2 + player.vz * 0.65;
            smashActor(a, pushX, 9.5 + Math.random() * 6, pushZ);
            player.vx *= 0.72;
            player.vz *= 0.72;
            player.vy = Math.max(player.vy, 3.5);
          }
        }
      }

      // 4. Update actors (live moving cross-traffic + flying smashed wreckage + building gravity)
      const buildingBlocks = [];
      for (let i = actors.length - 1; i >= 0; i--) {
        const a = actors[i];
        if (!a.smashed) {
          if (a.vx !== 0) {
            a.x += a.vx * dt;
            if ((a.despawnX > 0 && a.x > a.despawnX) || (a.despawnX < 0 && a.x < a.despawnX)) {
              if (a.mesh && worldGroup) worldGroup.remove(a.mesh);
              actors.splice(i, 1);
              continue;
            }
          }
          if (a.kind === "building" && a.row > 0) {
            buildingBlocks.push(a);
          }
        } else {
          a.vy -= 22 * dt;
          a.x += a.vx * dt;
          a.y += a.vy * dt;
          a.z += a.vz * dt;
          a.rx += a.vrX * dt;
          a.ry += a.vrY * dt;
          a.rz += a.vrZ * dt;

          if (a.y <= a.halfH) {
            a.y = a.halfH;
            a.vy = Math.abs(a.vy) > 3.5 ? Math.abs(a.vy) * 0.36 : 0;
            a.vx *= Math.max(0, 1 - 2.4 * dt);
            a.vz *= Math.max(0, 1 - 2.4 * dt);
            a.vrX *= 0.85;
            a.vrZ *= 0.85;
          }
          if (a.x < -ARENA_X || a.x > ARENA_X) {
            a.x = Math.max(-ARENA_X, Math.min(ARENA_X, a.x));
            a.vx *= -0.5;
          }
          if (a.z < ARENA_Z_MIN || a.z > ARENA_Z_MAX) {
            a.z = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, a.z));
            a.vz *= -0.5;
          }

          // Chain-reaction: moving smashed vehicles/chunks smash into intact cross-traffic, stacks, & buildings!
          const speedSq = a.vx * a.vx + a.vy * a.vy + a.vz * a.vz;
          if (speedSq > 20) {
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
                  a.vx * 0.65 + (other.x - a.x) * 2.4,
                  6.5 + Math.random() * 5,
                  a.vz * 0.65 + (other.z - a.z) * 2.4,
                  other.vx !== 0 ? "PILEUP!" : null
                );
              }
            }
          }
        }

        // Also check incoming live cross-traffic crashing directly into stationary smashed pileups ("Traffic Check!")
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
              smashActor(a, -a.vx * 0.45, 7.5, (Math.random() - 0.5) * 8, "🚦 PILEUP!");
              break;
            }
          }
        }
      }

      // Upper building blocks collapse when base support blocks are knocked away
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

      // 5. Update shockwaves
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
          if (sw.mesh && worldGroup) worldGroup.remove(sw.mesh);
          shockwaves.splice(i, 1);
        }
      }

      // 6. Update particles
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
          if (p.mesh && worldGroup) worldGroup.remove(p.mesh);
          particles.splice(i, 1);
        }
      }

      // 7. Update floating score popups
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        popups[i].wy += dt * 2.2;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }

      // 8. Sync 3D transforms & camera
      syncThreeTransforms(dt, isBoosting);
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

      const sx = (Math.random() - 0.5) * shakeMag * 1.4;
      const sy = (Math.random() - 0.5) * shakeMag * 1.1;

      if (phase === "approach") {
        camera.fov += ((isBoosting ? 71 : 62) - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
        camera.position.set(player.x * 0.55 + sx, player.y + 4.4 + sy, player.z + 10.2);
        camera.lookAt(player.x * 0.4, player.y + 1.2, player.z - 16);
      } else if (phase === "airborne") {
        camera.fov += (66 - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
        camera.position.set(player.x * 0.7 + 4.5 + sx, Math.max(9.5, player.y + 5.2) + sy, player.z + 13.5);
        camera.lookAt(player.x * 0.4, 2.2, player.z - 14);
      } else {
        camera.fov += (60 - camera.fov) * Math.min(1, dt * 4);
        camera.updateProjectionMatrix();
        const orbitR = 23;
        const cx = player.x * 0.5 + Math.sin(camYawOffset) * orbitR;
        const cz = Math.max(-18, player.z * 0.5) + Math.cos(camYawOffset) * orbitR;
        camera.position.set(cx + sx, 16.5 + sy, cz);
        camera.lookAt(player.x * 0.45, 2.5, Math.min(0, player.z * 0.65 - 6));
      }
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
      // Headless / 2D fallback projection
      return {
        x: w * 0.5 + wx * 6,
        y: h * 0.58 - wy * 10 + (wz + 12) * 3,
        visible: true
      };
    }

    function drawFallbackScene(targetCtx) {
      const grad = targetCtx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#0b1029");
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
        if (targetCtx.clearRect) {
          targetCtx.clearRect(0, 0, w, h);
        }
        renderer.render(scene, camera);
      } else {
        drawFallbackScene(targetCtx);
      }

      // Flash tint on big explosion
      if (screenFlash > 0.02) {
        targetCtx.save();
        targetCtx.globalAlpha = Math.min(0.45, screenFlash);
        targetCtx.fillStyle = "#fed7aa";
        targetCtx.fillRect(0, 0, w, h);
        targetCtx.restore();
      }

      // Top HUD pill row: Dollar Damage & Multiplier + Chaos Clock / Ramp Speed
      targetCtx.save();
      const dollarDamage = score * 1000;
      targetCtx.fillStyle = "rgba(15, 23, 42, 0.78)";
      targetCtx.beginPath();
      targetCtx.roundRect(10, 10, Math.min(w - 20, 224), 46, 12);
      targetCtx.fill();
      targetCtx.strokeStyle = multiplier > 1 ? "#facc15" : "rgba(56, 189, 248, 0.55)";
      targetCtx.lineWidth = 1.6;
      targetCtx.stroke();

      targetCtx.fillStyle = "#fde047";
      targetCtx.font = "800 15px system-ui, sans-serif";
      targetCtx.textAlign = "left";
      targetCtx.fillText(`💥 $${dollarDamage.toLocaleString()} DAMAGE`, 20, 31);
      targetCtx.fillStyle = "#cbd5e1";
      targetCtx.font = "700 12px system-ui, sans-serif";
      const phaseLabel =
        phase === "approach"
          ? `SPEED ${Math.round(-player.vz * 3.1)} MPH • NITRO ${Math.round(player.fuel * 100)}%`
          : phase === "airborne"
          ? `STUNT AIR! AIM FOR RINGS & TRAFFIC!`
          : `CHAOS TIME: ${Math.max(0, crashTimer).toFixed(1)}s • ${multiplier}x MULT`;
      targetCtx.fillText(phaseLabel, 20, 48);

      // Crashbreaker Meter Bar (top right)
      const meterW = Math.min(126, w * 0.34);
      const meterX = w - meterW - 10;
      targetCtx.fillStyle = "rgba(15, 23, 42, 0.78)";
      targetCtx.beginPath();
      targetCtx.roundRect(meterX, 10, meterW, 46, 12);
      targetCtx.fill();

      targetCtx.fillStyle = breakerCharge >= 100 ? "#fb7185" : "#94a3b8";
      targetCtx.font = "800 11px system-ui, sans-serif";
      targetCtx.textAlign = "center";
      targetCtx.fillText(
        breakerCharge >= 100 ? "💥 BREAKER READY!" : `BREAKER ${Math.floor(breakerCharge)}%`,
        meterX + meterW * 0.5,
        26
      );
      targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
      targetCtx.fillRect(meterX + 10, 34, meterW - 20, 10);
      targetCtx.fillStyle = breakerCharge >= 100 ? "#f43f5e" : "#f97316";
      targetCtx.fillRect(meterX + 10, 34, ((meterW - 20) * Math.min(100, breakerCharge)) / 100, 10);

      // Onboarding hint during ramp approach
      if (phase === "approach" && !hasManualSteered && elapsed < 3.2) {
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.85)";
        targetCtx.beginPath();
        targetCtx.roundRect(w * 0.5 - 135, 68, 270, 36, 12);
        targetCtx.fill();
        targetCtx.fillStyle = "#f8fafc";
        targetCtx.font = "700 13px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.fillText("⬅️ DRAG TO STEER • HOLD 🔥 BOOST! ➡️", w * 0.5, 91);
      } else if (phase === "crash" && breakerCharge >= 100) {
        targetCtx.fillStyle = "#fef08a";
        targetCtx.font = "900 15px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.fillText("🔥 TAP 💥 CRASHBREAKER OR PRESS SPACE! 🔥", w * 0.5, 78);
      }

      // Floating 3D-projected score popups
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

      // Bottom-left mini control hint pill (Aftertouch / Steer)
      targetCtx.fillStyle = "rgba(15, 23, 42, 0.72)";
      targetCtx.beginPath();
      targetCtx.roundRect(14, h - 54, Math.min(165, w * 0.42), 40, 12);
      targetCtx.fill();
      targetCtx.fillStyle = "#cbd5e1";
      targetCtx.font = "700 12px system-ui, sans-serif";
      targetCtx.textAlign = "center";
      targetCtx.fillText(
        phase === "crash" ? "◀▶ DRAG: AFTERTOUCH" : "◀▶ DRAG TO AIM RAMP",
        14 + Math.min(165, w * 0.42) * 0.5,
        h - 30
      );

      // Bottom-right ergonomic Action Button (BOOST during Approach, CRASHBREAKER during Crash)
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
        ? "🛸 STUNT AIR!"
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
        activePointers.set(id, { mode: "action", startX: px, lastX: px });
        if (phase === "approach") {
          boostHold = true;
          playSound("click");
        } else if (phase === "crash" && breakerCharge >= 100) {
          detonateCrashbreaker();
        }
        return;
      }
      activePointers.set(id, { mode: "steer", startX: px, lastX: px });
      steerDrag = Math.max(-1, Math.min(1, ((px / Math.max(1, w)) - 0.5) * 1.9));
      hasManualSteered = true;
    }

    function onPointerMove(px, py, pointerId) {
      const id = pointerId != null ? pointerId : "mouse";
      const info = activePointers.get(id);
      if (!info || info.mode !== "steer") return;
      const dx = px - info.startX;
      steerDrag = Math.max(-1, Math.min(1, dx / 52));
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
      destroy
    };
  }
});
