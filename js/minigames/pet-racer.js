// Pet Racer 3D (Three.js Micro Machines / RC Pro-Am Inspired Top-Down RC Racer — Test Lab Only)
(function () {
  const TRACK_CTRL = [
    [-28, 30],
    [-28, 0],
    [-28, -28],
    [-16, -46],
    [12, -48],
    [34, -36],
    [36, -12],
    [16, -2],
    [14, 16],
    [32, 32],
    [22, 50],
    [-6, 52],
    [-26, 46]
  ];

  const DEFAULT_PETS = [
    { id: "astro-pup", name: "Astro Pup" },
    { id: "cosmo-cat", name: "Cosmo Cat" },
    { id: "byte-bunny", name: "Byte Bunny" },
    { id: "star-fox", name: "Star Fox" },
    { id: "luna-panda", name: "Luna Panda" },
    { id: "nebula-dino", name: "Nebula Dino" }
  ];

  const LIVERY_COLORS = ["#38bdf8", "#f43f5e", "#22c55e", "#facc15"];

  window.MiniGameLab.registerGame({
    id: "pet-racer",
    title: "Pet Racer 3D",
    icon: "🏎️",
    labOnly: true,
    tagline:
      "Three.js Micro Machines-style overhead RC racing! Drift corners, boost past Math Galaxy pet rivals & hit every gate.",
    controlsHint:
      "Mobile: Left Thumb Direction Circle + Right Drift/Nitro • Desktop: WASD/Arrows + Space Drift + Shift Nitro",
    create(ctx, api) {
      const SAMPLE_COUNT = 180;
      const NUM_GATES = 6;
      const TOTAL_LAPS = 3;
      const ROAD_HALF_W = 5.2;
      const CURB_OUTER_W = 6.35;
      const WALL_LIMIT_W = 9.4;
      const GATE_TRIGGER_R = 7.4;
      const CAR_RADIUS = 1.05;

      const keys = { left: false, right: false, up: false, down: false, drift: false, nitro: false };
      const activePointers = new Map();

      let w = 360;
      let h = 520;
      let renderer = null;
      let scene = null;
      let camera = null;
      let worldGroup = null;

      const createdGeometries = [];
      const createdMaterials = [];
      const createdTextures = [];
      let sharedGeos = null;
      let sharedMats = null;

      let trackSamples = [];
      let totalTrackLen = 1;
      let gateIndices = [];
      let gateMeshes = [];

      const cars = [];
      const skidPool = [];
      let skidCursor = 0;
      const particles = [];

      let phase = "countdown"; // "countdown" | "racing" | "done"
      let countdownTimer = 2.0;
      let raceTime = 0;
      let sfxCooldown = 0;
      let score = 0;
      let playerIdx = 0;
      let selectablePets = [];
      let activePetCursor = 0;

      // Single-thumb 360 directional joystick state + right-hand Drift/Nitro touch state
      const joy = {
        active: false,
        pointerId: null,
        dx: 0,
        dy: 0,
        mag: 0
      };
      let touchDrift = false;
      let touchNitro = false;

      const camPos = { x: -28, y: 21.5, z: 46 };
      const camLook = { x: -28, y: 0.6, z: 24 };

      function trackGeo(g) {
        createdGeometries.push(g);
        return g;
      }

      function trackMat(m) {
        createdMaterials.push(m);
        return m;
      }

      function trackTex(t) {
        createdTextures.push(t);
        return t;
      }

      function wrapAngle(a) {
        let out = a;
        while (out > Math.PI) out -= Math.PI * 2;
        while (out < -Math.PI) out += Math.PI * 2;
        return out;
      }

      function playSound(kind) {
        if (!api.sound || sfxCooldown > 0) return;
        if (kind === "gate") {
          api.sound.correct && api.sound.correct();
          sfxCooldown = 0.08;
        } else if (kind === "win" || kind === "lap") {
          api.sound.unlock && api.sound.unlock();
          sfxCooldown = 0.14;
        } else if (kind === "bump") {
          api.sound.wrong && api.sound.wrong();
          sfxCooldown = 0.12;
        } else if (kind === "click") {
          api.sound.click && api.sound.click();
          sfxCooldown = 0.06;
        }
      }

      function catmullRom(p0, p1, p2, p3, t) {
        const t2 = t * t;
        const t3 = t2 * t;
        return 0.5 * (
          2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3
        );
      }

      function buildTrackSpline() {
        const raw = [];
        const n = TRACK_CTRL.length;
        const perSeg = Math.max(8, Math.floor(SAMPLE_COUNT / n));
        for (let i = 0; i < n; i++) {
          const p0 = TRACK_CTRL[(i - 1 + n) % n];
          const p1 = TRACK_CTRL[i];
          const p2 = TRACK_CTRL[(i + 1) % n];
          const p3 = TRACK_CTRL[(i + 2) % n];
          for (let s = 0; s < perSeg; s++) {
            const t = s / perSeg;
            raw.push({
              x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
              z: catmullRom(p0[1], p1[1], p2[1], p3[1], t)
            });
          }
        }

        trackSamples = [];
        let accum = 0;
        const len = raw.length;
        for (let i = 0; i < len; i++) {
          const prev = raw[(i - 1 + len) % len];
          const cur = raw[i];
          const next = raw[(i + 1) % len];
          if (i > 0) accum += Math.hypot(cur.x - prev.x, cur.z - prev.z);

          const dx = next.x - prev.x;
          const dz = next.z - prev.z;
          const mag = Math.hypot(dx, dz) || 1;
          const tx = dx / mag;
          const tz = dz / mag;
          trackSamples.push({
            x: cur.x,
            z: cur.z,
            tx,
            tz,
            nx: -tz,
            nz: tx,
            dist: accum
          });
        }
        const closeStep = Math.hypot(raw[0].x - raw[len - 1].x, raw[0].z - raw[len - 1].z);
        totalTrackLen = accum + closeStep;

        gateIndices = [];
        for (let g = 0; g < NUM_GATES; g++) {
          gateIndices.push(Math.floor((g * trackSamples.length) / NUM_GATES) % trackSamples.length);
        }
      }

      function nearestTrackSample(px, pz) {
        let bestIdx = 0;
        let bestDistSq = Infinity;
        for (let i = 0; i < trackSamples.length; i++) {
          const s = trackSamples[i];
          const dx = px - s.x;
          const dz = pz - s.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
        return { sample: trackSamples[bestIdx], idx: bestIdx, dist: Math.sqrt(bestDistSq) };
      }

      function resolveSelectablePets() {
        const rewards = window.GAME_REWARDS || {};
        const pool = [];
        if (Array.isArray(rewards.pets) && rewards.pets.length > 0) pool.push(...rewards.pets);
        if (Array.isArray(rewards.shopPets) && rewards.shopPets.length > 0) pool.push(...rewards.shopPets);
        return pool.length >= 4 ? pool : DEFAULT_PETS.slice();
      }

      function parsePlayerColors() {
        const eq = api.getEquipped ? api.getEquipped() || {} : {};
        const rewards = window.GAME_REWARDS || {};
        const paints = Array.isArray(rewards.shipPaints) ? rewards.shipPaints : [];
        const paint = paints.find((p) => p.id === eq.shipPaintId);
        return {
          body: (paint && paint.primary) || LIVERY_COLORS[0],
          accent: (paint && paint.accent) || "#fde047"
        };
      }

      function createRoadTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = "#1e293b";
        g.fillRect(0, 0, 128, 128);
        // Subtle asphalt grain + center racing dashes
        g.fillStyle = "#334155";
        for (let i = 0; i < 42; i++) {
          g.fillRect((i * 29) % 124, (i * 47) % 124, 4, 4);
        }
        g.fillStyle = "#e2e8f0";
        g.fillRect(61, 14, 6, 44);
        g.fillRect(61, 78, 6, 44);
        const tex = new window.THREE.CanvasTexture(c);
        const rep = window.THREE.RepeatWrapping || 1000;
        tex.wrapS = rep;
        tex.wrapT = rep;
        return trackTex(tex);
      }

      function createCurbTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = "#ef4444";
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = "#f8fafc";
        g.fillRect(0, 64, 64, 64);
        const tex = new window.THREE.CanvasTexture(c);
        const rep = window.THREE.RepeatWrapping || 1000;
        tex.wrapS = rep;
        tex.wrapT = rep;
        return trackTex(tex);
      }

      function createStartGridTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 32;
        const g = c.getContext("2d");
        if (!g) return null;
        const cols = 16;
        const cw = 256 / cols;
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < cols; col++) {
            g.fillStyle = (r + col) % 2 === 0 ? "#ffffff" : "#0f172a";
            g.fillRect(col * cw, r * 16, cw, 16);
          }
        }
        return trackTex(new window.THREE.CanvasTexture(c));
      }

      function createPetDriverTexture(petId, accentColor) {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;

        // Instant crisp fallback pet badge until async SVG image decodes
        g.fillStyle = accentColor || "#38bdf8";
        g.beginPath();
        g.arc(64, 68, 42, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 6;
        g.strokeStyle = "#ffffff";
        g.stroke();
        g.fillStyle = "#0f172a";
        g.beginPath();
        g.arc(50, 62, 6, 0, Math.PI * 2);
        g.arc(78, 62, 6, 0, Math.PI * 2);
        g.fill();

        const tex = new window.THREE.CanvasTexture(c);
        trackTex(tex);

        if (window.SVGRenderer && typeof window.SVGRenderer.renderPet === "function" && typeof Image !== "undefined") {
          const svg = window.SVGRenderer.renderPet({ petId });
          const withXmlns = svg
            .trim()
            .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ');
          const img = new Image();
          img.onload = () => {
            g.clearRect(0, 0, 128, 128);
            g.drawImage(img, 0, 0, 128, 128);
            tex.needsUpdate = true;
          };
          img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(withXmlns);
        }

        return tex;
      }

      function buildClosedRibbonMesh(halfInner, halfOuter, yPos, mat) {
        const THREE = window.THREE;
        const positions = [];
        const uvs = [];
        const indices = [];
        const n = trackSamples.length;

        for (let i = 0; i <= n; i++) {
          const s = trackSamples[i % n];
          const vCoord = i;
          positions.push(s.x + s.nx * halfInner, yPos, s.z + s.nz * halfInner);
          positions.push(s.x + s.nx * halfOuter, yPos, s.z + s.nz * halfOuter);
          uvs.push(0, vCoord, 1, vCoord);
        }
        for (let i = 0; i < n; i++) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, c, b, b, c, d);
        }
        const geo = trackGeo(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return new THREE.Mesh(geo, mat);
      }

      function buildRcCarMesh(bodyHex, accentHex, petId) {
        if (!window.THREE || !sharedGeos) return { group: null, driverSprite: null, flame: null };
        const THREE = window.THREE;
        const g = new THREE.Group();

        const bodyMat = trackMat(
          new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.3, metalness: 0.28 })
        );
        const accentMat = trackMat(
          new THREE.MeshStandardMaterial({ color: accentHex || "#facc15", roughness: 0.32 })
        );

        // Open-cockpit buggy lower tub + flared RC front bumper
        const tub = new THREE.Mesh(sharedGeos.unitBox, bodyMat);
        tub.scale.set(1.68, 0.42, 3.15);
        tub.position.y = 0.42;
        g.add(tub);

        const nose = new THREE.Mesh(sharedGeos.unitBox, accentMat);
        nose.scale.set(1.25, 0.24, 0.72);
        nose.position.set(0, 0.36, -1.78);
        g.add(nose);

        // Side nerf bars
        for (const sx of [-0.94, 0.94]) {
          const pod = new THREE.Mesh(sharedGeos.unitBox, accentMat);
          pod.scale.set(0.24, 0.24, 1.45);
          pod.position.set(sx, 0.4, 0.05);
          g.add(pod);
        }

        // Open-cockpit dark seat + roll bar hoop
        const seat = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
        seat.scale.set(0.95, 0.22, 0.95);
        seat.position.set(0, 0.56, 0.15);
        g.add(seat);

        const rollBar = new THREE.Mesh(sharedGeos.rollBar, accentMat);
        rollBar.position.set(0, 0.78, 0.65);
        g.add(rollBar);

        // Tall RC whip antenna!
        const antenna = new THREE.Mesh(sharedGeos.antenna, sharedMats.rim);
        antenna.position.set(-0.55, 1.4, 1.15);
        g.add(antenna);
        const flag = new THREE.Mesh(sharedGeos.unitBox, accentMat);
        flag.scale.set(0.32, 0.2, 0.06);
        flag.position.set(-0.4, 2.05, 1.15);
        g.add(flag);

        // Rear buggy wing
        const wing = new THREE.Mesh(sharedGeos.unitBox, accentMat);
        wing.scale.set(1.66, 0.1, 0.48);
        wing.position.set(0, 0.95, 1.48);
        g.add(wing);

        // 4 chunky RC tires with bright hubs
        for (const [wx, wy, wz] of [
          [-1.02, 0.36, -1.05],
          [1.02, 0.36, -1.05],
          [-1.05, 0.4, 1.05],
          [1.05, 0.4, 1.05]
        ]) {
          const tire = new THREE.Mesh(sharedGeos.rcWheel, sharedMats.tire);
          tire.rotation.z = Math.PI * 0.5;
          tire.position.set(wx, wy, wz);
          g.add(tire);

          const hub = new THREE.Mesh(sharedGeos.rcHub, sharedMats.rim);
          hub.rotation.z = Math.PI * 0.5;
          hub.position.set(wx + (wx > 0 ? 0.04 : -0.04), wy, wz);
          g.add(hub);
        }

        // Visible Math Galaxy Pet Driver Sprite perched in cockpit!
        const tex = createPetDriverTexture(petId, bodyHex);
        const spriteMat = trackMat(new THREE.SpriteMaterial({ map: tex, transparent: true }));
        const driverSprite = new THREE.Sprite(spriteMat);
        driverSprite.scale.set(1.45, 1.45, 1);
        driverSprite.position.set(0, 1.25, 0.12);
        g.add(driverSprite);

        // Nitro boost flame cone
        const flame = new THREE.Mesh(sharedGeos.flameCone, sharedMats.flame);
        flame.rotation.x = Math.PI * 0.5;
        flame.position.set(0, 0.44, 2.1);
        flame.visible = false;
        g.add(flame);

        return { group: g, driverSprite, flame };
      }

      function refreshPlayerDriverSprite(petId) {
        const playerCar = cars[playerIdx];
        if (!playerCar) return;
        playerCar.petId = petId;
        if (playerCar.driverSprite && playerCar.driverSprite.material) {
          const nextTex = createPetDriverTexture(petId, playerCar.color);
          if (nextTex) {
            playerCar.driverSprite.material.map = nextTex;
            playerCar.driverSprite.material.needsUpdate = true;
          }
        }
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
        scene.background = new THREE.Color("#0b1930");
        scene.fog = new THREE.FogExp2("#0b1930", 0.0042);

        camera = new THREE.PerspectiveCamera(50, Math.max(0.4, w / Math.max(1, h)), 0.5, 220);
        camera.position.set(camPos.x, camPos.y, camPos.z);

        const hemi = new THREE.HemisphereLight("#e0f2fe", "#14532d", 1.15);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight("#fff7ed", 1.25);
        sun.position.set(32, 58, 28);
        scene.add(sun);

        sharedGeos = {
          unitBox: trackGeo(new THREE.BoxGeometry(1, 1, 1)),
          rcWheel: trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.34, 12)),
          rcHub: trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.37, 8)),
          rollBar: trackGeo(new THREE.TorusGeometry(0.54, 0.07, 8, 14, Math.PI)),
          antenna: trackGeo(new THREE.CylinderGeometry(0.03, 0.04, 1.45, 6)),
          flameCone: trackGeo(new THREE.ConeGeometry(0.32, 1.25, 8)),
          treeCone: trackGeo(new THREE.ConeGeometry(1.6, 3.6, 8)),
          shrubSphere: trackGeo(new THREE.SphereGeometry(1.1, 10, 8)),
          plane: trackGeo(new THREE.PlaneGeometry(1, 1)),
          particleBox: trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.36))
        };

        sharedMats = {
          grass: trackMat(new THREE.MeshLambertMaterial({ color: "#15803d" })),
          road: trackMat(new THREE.MeshStandardMaterial({ map: createRoadTexture(), roughness: 0.85 })),
          curb: trackMat(new THREE.MeshLambertMaterial({ map: createCurbTexture(), side: THREE.DoubleSide })),
          tire: trackMat(new THREE.MeshLambertMaterial({ color: "#0f172a" })),
          rim: trackMat(new THREE.MeshStandardMaterial({ color: "#f1f5f9", metalness: 0.7, roughness: 0.2 })),
          flame: trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8" })),
          skid: trackMat(
            new THREE.MeshBasicMaterial({
              color: "#090d16",
              transparent: true,
              opacity: 0.52,
              side: THREE.DoubleSide
            })
          ),
          treeLeaf: trackMat(new THREE.MeshLambertMaterial({ color: "#22c55e" })),
          treeTrunk: trackMat(new THREE.MeshLambertMaterial({ color: "#78350f" })),
          coneOrange: trackMat(new THREE.MeshStandardMaterial({ color: "#f97316", roughness: 0.45 })),
          gateNext: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
          gateDone: trackMat(new THREE.MeshBasicMaterial({ color: "#4ade80" })),
          gateIdle: trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.55 })),
          startLine: trackMat(new THREE.MeshBasicMaterial({ color: "#f8fafc" }))
        };

        worldGroup = new THREE.Group();
        scene.add(worldGroup);

        // Giant RC lawn tabletop ground
        const ground = new THREE.Mesh(sharedGeos.plane, sharedMats.grass);
        ground.rotation.x = -Math.PI * 0.5;
        ground.scale.set(240, 240, 1);
        ground.position.set(0, -0.04, 0);
        worldGroup.add(ground);

        // Curved Road + Red-and-White Curbs on both edges!
        const roadMesh = buildClosedRibbonMesh(-ROAD_HALF_W, ROAD_HALF_W, 0.01, sharedMats.road);
        worldGroup.add(roadMesh);

        const curbL = buildClosedRibbonMesh(-CURB_OUTER_W, -ROAD_HALF_W, 0.02, sharedMats.curb);
        const curbR = buildClosedRibbonMesh(ROAD_HALF_W, CURB_OUTER_W, 0.02, sharedMats.curb);
        worldGroup.add(curbL);
        worldGroup.add(curbR);

        // Start/Finish Checker Bar at sample 0
        const s0 = trackSamples[0];
        const yaw0 = Math.atan2(s0.tx, -s0.tz);
        const startTex = createStartGridTexture();
        const startMat = startTex
          ? trackMat(new THREE.MeshBasicMaterial({ map: startTex }))
          : sharedMats.startLine;
        const startBar = new THREE.Mesh(sharedGeos.unitBox, startMat);
        startBar.scale.set(ROAD_HALF_W * 2, 0.04, 1.35);
        startBar.position.set(s0.x, 0.04, s0.z);
        startBar.rotation.y = -yaw0;
        worldGroup.add(startBar);

        // Trackside trees, cones & toy-scale obstacles along outer perimeter
        for (let i = 0; i < trackSamples.length; i += 9) {
          const s = trackSamples[i];
          const side = i % 18 === 0 ? 1 : -1;
          const distOut = WALL_LIMIT_W + 2.4 + (i % 5);
          const ox = s.x + s.nx * side * distOut;
          const oz = s.z + s.nz * side * distOut;
          // Ensure scenery doesn't overlap another loop curve
          if (nearestTrackSample(ox, oz).dist < WALL_LIMIT_W + 0.8) continue;

          if (i % 27 === 0) {
            const trunk = new THREE.Mesh(sharedGeos.unitBox, sharedMats.treeTrunk);
            trunk.scale.set(0.7, 1.4, 0.7);
            trunk.position.set(ox, 0.7, oz);
            worldGroup.add(trunk);
            const top = new THREE.Mesh(sharedGeos.treeCone, sharedMats.treeLeaf);
            top.position.set(ox, 2.8, oz);
            worldGroup.add(top);
          } else {
            const shrub = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.treeLeaf);
            shrub.position.set(ox, 0.75, oz);
            worldGroup.add(shrub);
          }
        }

        // Sequential Checkpoint Arch Gates (Gate 0 = Start/Finish)
        gateMeshes = [];
        for (let gIdx = 0; gIdx < NUM_GATES; gIdx++) {
          const s = trackSamples[gateIndices[gIdx]];
          const gateGroup = new THREE.Group();
          gateGroup.position.set(s.x, 0, s.z);
          gateGroup.rotation.y = -Math.atan2(s.tx, -s.tz);

          const mat = gIdx === 1 ? sharedMats.gateNext : gIdx === 0 ? sharedMats.startLine : sharedMats.gateIdle;
          const postL = new THREE.Mesh(sharedGeos.unitBox, mat);
          postL.scale.set(0.5, 4.2, 0.5);
          postL.position.set(-CURB_OUTER_W, 2.1, 0);
          gateGroup.add(postL);

          const postR = new THREE.Mesh(sharedGeos.unitBox, mat);
          postR.scale.set(0.5, 4.2, 0.5);
          postR.position.set(CURB_OUTER_W, 2.1, 0);
          gateGroup.add(postR);

          const beam = new THREE.Mesh(sharedGeos.unitBox, mat);
          beam.scale.set(CURB_OUTER_W * 2 + 0.6, 0.65, 0.65);
          beam.position.set(0, 4.2, 0);
          gateGroup.add(beam);

          worldGroup.add(gateGroup);
          gateMeshes.push({ group: gateGroup, beam, postL, postR });
        }

        // Pre-allocate pooled tire skid-mark decals
        for (let k = 0; k < 140; k++) {
          const m = new THREE.Mesh(sharedGeos.plane, sharedMats.skid);
          m.rotation.x = -Math.PI * 0.5;
          m.scale.set(0.32, 0.78, 1);
          m.visible = false;
          worldGroup.add(m);
          skidPool.push(m);
        }
      }

      function spawnCars() {
        cars.length = 0;
        const eq = api.getEquipped ? api.getEquipped() || {} : {};
        selectablePets = resolveSelectablePets();
        const equippedPetId = eq.petId || selectablePets[0].id;
        activePetCursor = Math.max(0, selectablePets.findIndex((p) => p.id === equippedPetId));

        const { body, accent } = parsePlayerColors();
        const rivals = selectablePets.filter((p) => p.id !== equippedPetId);
        while (rivals.length < 3) rivals.push(DEFAULT_PETS[rivals.length % DEFAULT_PETS.length]);

        const roster = [
          { isPlayer: true, pet: selectablePets[activePetCursor], color: body, accent, gridBack: 5, lat: -1.8 },
          { isPlayer: false, pet: rivals[0], color: LIVERY_COLORS[1], accent: "#ffffff", gridBack: 5, lat: 1.8 },
          { isPlayer: false, pet: rivals[1], color: LIVERY_COLORS[2], accent: "#fde047", gridBack: 9, lat: -1.8 },
          { isPlayer: false, pet: rivals[2], color: LIVERY_COLORS[3], accent: "#0f172a", gridBack: 9, lat: 1.8 }
        ];

        playerIdx = 0;
        const n = trackSamples.length;
        for (let idx = 0; idx < roster.length; idx++) {
          const entry = roster[idx];
          const sampleIdx = (n - entry.gridBack) % n;
          const s = trackSamples[sampleIdx];
          const heading = Math.atan2(s.tx, -s.tz);
          const vis = buildRcCarMesh(entry.color, entry.accent, entry.pet.id);
          if (vis.group && worldGroup) worldGroup.add(vis.group);

          cars.push({
            id: idx,
            isPlayer: entry.isPlayer,
            petId: entry.pet.id,
            petName: entry.pet.name,
            color: entry.color,
            x: s.x + s.nx * entry.lat,
            z: s.z + s.nz * entry.lat,
            vx: 0,
            vz: 0,
            heading,
            nitro: 100,
            isDrifting: false,
            isBoosting: false,
            onGrass: false,
            latSlip: 0,
            lap: 1,
            nextGate: 1,
            finished: false,
            finishRank: 0,
            finishTime: 0,
            aiOffset: (idx - 1.5) * 1.15,
            aiPace: 0.87 + idx * 0.032,
            sampleIdx,
            dustTimer: 0,
            skidTimer: 0,
            mesh: vis.group,
            driverSprite: vis.driverSprite,
            flameMesh: vis.flame
          });
        }
      }

      function dropSkidMark(car) {
        if (!worldGroup || skidPool.length === 0) return;
        const rx = Math.cos(car.heading);
        const rz = Math.sin(car.heading);
        const bx = Math.sin(car.heading);
        const bz = -Math.cos(car.heading);
        for (const side of [-0.9, 0.9]) {
          const m = skidPool[skidCursor % skidPool.length];
          skidCursor++;
          m.position.set(car.x - bx * 0.95 + rx * side, 0.035, car.z - bz * 0.95 + rz * side);
          m.rotation.z = -car.heading;
          m.visible = true;
        }
      }

      function spawnDust(x, z, colorHex, count) {
        if (!worldGroup || !sharedGeos) return;
        const THREE = window.THREE;
        for (let i = 0; i < count; i++) {
          if (particles.length >= 80) break;
          const mat = trackMat(new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 }));
          const mesh = new THREE.Mesh(sharedGeos.particleBox, mat);
          mesh.position.set(x + (Math.random() - 0.5) * 0.6, 0.35, z + (Math.random() - 0.5) * 0.6);
          worldGroup.add(mesh);
          particles.push({
            x: mesh.position.x,
            y: 0.35,
            z: mesh.position.z,
            vx: (Math.random() - 0.5) * 4.5,
            vy: 1.8 + Math.random() * 2.5,
            vz: (Math.random() - 0.5) * 4.5,
            life: 0.45 + Math.random() * 0.25,
            mesh
          });
        }
      }

      function computeProgressValue(car) {
        if (car.finished) {
          return 1e7 + (10 - car.finishRank) * 10000 - car.finishTime;
        }
        const gatesCleared = (car.lap - 1) * NUM_GATES + ((car.nextGate - 1 + NUM_GATES) % NUM_GATES);
        const gSample = trackSamples[gateIndices[car.nextGate]];
        const distToGate = Math.hypot(car.x - gSample.x, car.z - gSample.z);
        return gatesCleared * 1000 - distToGate;
      }

      function getPlayerPosition() {
        const pCar = cars[playerIdx];
        if (!pCar) return 1;
        const pVal = computeProgressValue(pCar);
        let rank = 1;
        for (const c of cars) {
          if (c !== pCar && computeProgressValue(c) > pVal) rank++;
        }
        return rank;
      }

      function updateGateColors() {
        const pCar = cars[playerIdx];
        if (!pCar || gateMeshes.length === 0) return;
        for (let gIdx = 0; gIdx < gateMeshes.length; gIdx++) {
          const gm = gateMeshes[gIdx];
          const mat =
            gIdx === pCar.nextGate
              ? sharedMats.gateNext
              : gIdx < pCar.nextGate && pCar.nextGate !== 0
              ? sharedMats.gateDone
              : sharedMats.gateIdle;
          gm.beam.material = mat;
          gm.postL.material = mat;
          gm.postR.material = mat;
        }
      }

      function stepCarPhysics(car, throttle, steerInput, wantsDrift, wantsNitro, dt) {
        const canNitro = wantsNitro && car.nitro > 4;
        car.isBoosting = canNitro;
        if (canNitro) {
          car.nitro = Math.max(0, car.nitro - 36 * dt);
        } else {
          const recharge = car.isDrifting ? 28 : 7.5;
          car.nitro = Math.min(100, car.nitro + recharge * dt);
        }

        const fx = Math.sin(car.heading);
        const fz = -Math.cos(car.heading);
        const rx = Math.cos(car.heading);
        const rz = Math.sin(car.heading);

        let fwd = car.vx * fx + car.vz * fz;
        let lat = car.vx * rx + car.vz * rz;

        const driftActive = wantsDrift && Math.abs(fwd) > 5.0;
        car.isDrifting = driftActive;

        // Momentum steering & yaw rotation
        const speedTurnFactor = Math.min(1.0, Math.abs(fwd) / 4.5 + 0.25);
        const turnRate = (driftActive ? 3.55 : 2.65) * speedTurnFactor;
        const revSign = fwd >= -0.5 ? 1 : -1;
        car.heading = wrapAngle(car.heading + steerInput * turnRate * revSign * dt);

        // Forward propulsion & road/grass drag
        const topSpeed = (car.onGrass ? 15.5 : 24.5) * (canNitro ? 1.38 : 1.0) * (car.isPlayer ? 1.0 : car.aiPace);
        const accelPower = (canNitro ? 34 : 23) * (car.isPlayer ? 1.0 : car.aiPace);
        if (throttle > 0.05) {
          fwd += throttle * accelPower * dt;
        } else if (throttle < -0.05) {
          fwd += throttle * 20 * dt;
        }
        fwd = Math.max(-9, Math.min(topSpeed, fwd));

        const fwdDrag = car.onGrass ? 2.1 : 0.72;
        if (Math.abs(throttle) < 0.05) fwd *= Math.exp(-fwdDrag * 1.6 * dt);
        else fwd *= Math.exp(-fwdDrag * 0.25 * dt);

        // Corner momentum slip! Recompute decomposition after heading update to preserve world momentum
        const nfx = Math.sin(car.heading);
        const nfz = -Math.cos(car.heading);
        const nrx = Math.cos(car.heading);
        const nrz = Math.sin(car.heading);
        const worldVx = fwd * fx + lat * rx;
        const worldVz = fwd * fz + lat * rz;
        fwd = worldVx * nfx + worldVz * nfz;
        lat = worldVx * nrx + worldVz * nrz;

        const latGrip = car.onGrass ? 2.8 : driftActive ? 2.0 : 5.2;
        lat *= Math.exp(-latGrip * dt);
        car.latSlip = Math.abs(lat);

        car.vx = fwd * nfx + lat * nrx;
        car.vz = fwd * nfz + lat * nrz;
        car.x += car.vx * dt;
        car.z += car.vz * dt;

        // Track surface, curb & barrier boundary check
        const near = nearestTrackSample(car.x, car.z);
        car.sampleIdx = near.idx;
        const s = near.sample;
        const signedLat = (car.x - s.x) * s.nx + (car.z - s.z) * s.nz;
        const absLat = Math.abs(signedLat);
        car.onGrass = absLat > CURB_OUTER_W;

        if (absLat > WALL_LIMIT_W) {
          const sign = signedLat > 0 ? 1 : -1;
          car.x = s.x + s.nx * sign * WALL_LIMIT_W;
          car.z = s.z + s.nz * sign * WALL_LIMIT_W;
          // Bounce inward velocity off barrier cleanly
          const vn = car.vx * s.nx + car.vz * s.nz;
          if (vn * sign > 0) {
            car.vx -= 1.45 * vn * s.nx;
            car.vz -= 1.45 * vn * s.nz;
            car.vx *= 0.84;
            car.vz *= 0.84;
            if (car.isPlayer) playSound("bump");
          }
        }

        // Visual skid marks & rear dirt/boost particles
        if ((driftActive || car.latSlip > 4.2) && !car.onGrass) {
          car.skidTimer -= dt;
          if (car.skidTimer <= 0) {
            car.skidTimer = 0.055;
            dropSkidMark(car);
            spawnDust(car.x - nfx * 1.1, car.z - nfz * 1.1, "#e2e8f0", 1);
          }
        }
        if (car.onGrass && Math.hypot(car.vx, car.vz) > 4.0) {
          car.dustTimer -= dt;
          if (car.dustTimer <= 0) {
            car.dustTimer = 0.08;
            spawnDust(car.x - nfx * 1.1, car.z - nfz * 1.1, "#a16207", 2);
          }
        }

        // Sequential checkpoint gate tracking
        const gateIdx = gateIndices[car.nextGate];
        const gateSample = trackSamples[gateIdx];
        if (Math.hypot(car.x - gateSample.x, car.z - gateSample.z) <= GATE_TRIGGER_R) {
          if (car.nextGate === 0) {
            if (car.lap >= TOTAL_LAPS) {
              car.finished = true;
              car.finishTime = raceTime;
              const finishedCount = cars.filter((c) => c.finished).length;
              car.finishRank = finishedCount;
              if (car.isPlayer) finishPlayerRace(finishedCount);
            } else {
              car.lap++;
              car.nextGate = 1;
              if (car.isPlayer) {
                score += 120;
                api.setScore(score);
                playSound("lap");
                updateGateColors();
              }
            }
          } else {
            car.nextGate = (car.nextGate + 1) % NUM_GATES;
            if (car.isPlayer) {
              score += 40;
              api.setScore(score);
              playSound("gate");
              updateGateColors();
            }
          }
        }
      }

      function resolveCarCollisions() {
        const minDist = CAR_RADIUS * 2;
        for (let i = 0; i < cars.length; i++) {
          for (let j = i + 1; j < cars.length; j++) {
            const a = cars[i];
            const b = cars[j];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.001 && dist < minDist) {
              const nx = dx / dist;
              const nz = dz / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.z -= nz * overlap;
              b.x += nx * overlap;
              b.z += nz * overlap;

              const rvx = b.vx - a.vx;
              const rvz = b.vz - a.vz;
              const sep = rvx * nx + rvz * nz;
              if (sep < 0) {
                const imp = -0.82 * sep;
                a.vx -= imp * nx;
                a.vz -= imp * nz;
                b.vx += imp * nx;
                b.vz += imp * nz;
                spawnDust((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, "#fde047", 2);
                if (a.isPlayer || b.isPlayer) playSound("bump");
              }
            }
          }
        }
      }

      function computeAiInputs(car) {
        const n = trackSamples.length;
        const lookSample = trackSamples[(car.sampleIdx + 8) % n];
        const tx = lookSample.x + lookSample.nx * car.aiOffset;
        const tz = lookSample.z + lookSample.nz * car.aiOffset;
        const desiredHeading = Math.atan2(tx - car.x, -(tz - car.z));
        const delta = wrapAngle(desiredHeading - car.heading);
        const steer = Math.max(-1, Math.min(1, delta * 2.1));
        const sharpTurn = Math.abs(delta) > 0.55;
        const throttle = sharpTurn ? 0.72 : 1.0;
        const nitro = !sharpTurn && Math.abs(delta) < 0.14 && car.nitro > 60;
        return { throttle, steer, drift: Math.abs(delta) > 0.85, nitro };
      }

      function computePlayerInputs(car) {
        const keySteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let steer = keySteer;
        let throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);

        if (joy.active && joy.mag > 0.12) {
          // 360-degree thumb circle! Pointing right (+dx) & up (-dy on screen) maps cleanly to world (dx, dy)
          const desiredHeading = Math.atan2(joy.dx, -joy.dy);
          const delta = wrapAngle(desiredHeading - car.heading);
          steer = Math.max(-1, Math.min(1, delta * 1.9));
          throttle = Math.max(0.35, Math.min(1, joy.mag * 1.25));
        }

        const drift = keys.drift || touchDrift;
        const nitro = keys.nitro || touchNitro;
        return { throttle, steer, drift, nitro };
      }

      function finishPlayerRace(place) {
        if (phase === "done") return;
        phase = "done";
        const placeBonus = place === 1 ? 400 : place === 2 ? 250 : place === 3 ? 150 : 80;
        const timeBonus = Math.max(0, Math.round((120 - raceTime) * 4));
        score += placeBonus + timeBonus;
        api.setScore(score);
        playSound("win");
        const pName = (cars[playerIdx] && cars[playerIdx].petName) || "Your Pet";
        const ord = place === 1 ? "1st 🏆" : place === 2 ? "2nd 🥈" : place === 3 ? "3rd 🥉" : "4th";
        api.endRun(score, `${pName} finished ${ord} in ${raceTime.toFixed(1)}s!`);
      }

      function init() {
        destroy();
        const sz = api.getSize();
        w = sz.width || 360;
        h = sz.height || 520;

        particles.length = 0;
        skidPool.length = 0;
        skidCursor = 0;

        phase = "countdown";
        countdownTimer = 2.0;
        raceTime = 0;
        sfxCooldown = 0;
        score = 0;
        joy.active = false;
        joy.pointerId = null;
        joy.dx = 0;
        joy.dy = 0;
        joy.mag = 0;
        touchDrift = false;
        touchNitro = false;

        buildTrackSpline();
        initThreeScene();
        spawnCars();
        updateGateColors();

        const pCar = cars[playerIdx];
        if (pCar) {
          camPos.x = pCar.x;
          camPos.y = 21.5;
          camPos.z = pCar.z + 17.5;
          camLook.x = pCar.x;
          camLook.y = 0.6;
          camLook.z = pCar.z - 5;
        }
        api.setScore(0);
      }

      function update(dt) {
        if (phase === "done") return;
        if (sfxCooldown > 0) sfxCooldown = Math.max(0, sfxCooldown - dt);

        if (phase === "countdown") {
          countdownTimer -= dt;
          if (countdownTimer <= 0) {
            phase = "racing";
            playSound("win");
          }
          syncThreeTransforms(dt);
          return;
        }

        raceTime += dt;
        const pCar = cars[playerIdx];
        if (pCar) {
          const pIn = computePlayerInputs(pCar);
          stepCarPhysics(pCar, pIn.throttle, pIn.steer, pIn.drift, pIn.nitro, dt);
        }
        for (const car of cars) {
          if (!car.isPlayer && !car.finished) {
            const ai = computeAiInputs(car);
            stepCarPhysics(car, ai.throttle, ai.steer, ai.drift, ai.nitro, dt);
          }
        }
        resolveCarCollisions();

        // Update particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= 8 * dt;
          if (p.mesh) {
            p.mesh.position.set(p.x, Math.max(0.1, p.y), p.z);
            p.mesh.scale.setScalar(Math.max(0.1, p.life * 2));
          }
          if (p.life <= 0) {
            if (p.mesh && worldGroup) worldGroup.remove(p.mesh);
            particles.splice(i, 1);
          }
        }

        syncThreeTransforms(dt);
      }

      function lerp(a, b, alpha) {
        return a + (b - a) * alpha;
      }

      function syncThreeTransforms(dt) {
        for (const c of cars) {
          if (!c.mesh) continue;
          c.mesh.position.set(c.x, 0, c.z);
          c.mesh.rotation.y = -c.heading;
          // Subtle RC chassis roll on turns/drifts
          c.mesh.rotation.z = c.isDrifting ? Math.sin(raceTime * 14) * 0.04 : 0;
          if (c.flameMesh) {
            c.flameMesh.visible = c.isBoosting;
            c.flameMesh.scale.set(1, 0.9 + Math.sin(raceTime * 45) * 0.3, 1);
          }
        }

        const pCar = cars[playerIdx];
        if (!scene || !camera || !pCar) return;
        const leadX = pCar.vx * 0.24;
        const leadZ = pCar.vz * 0.24;
        const alpha = 1 - Math.exp(-7.5 * Math.max(0.008, dt));

        camPos.x = lerp(camPos.x, pCar.x + leadX * 0.4, alpha);
        camPos.y = lerp(camPos.y, pCar.isBoosting ? 23.0 : 21.2, alpha);
        camPos.z = lerp(camPos.z, pCar.z + 17.5 + leadZ * 0.35, alpha);

        camLook.x = lerp(camLook.x, pCar.x + leadX, alpha);
        camLook.y = 0.6;
        camLook.z = lerp(camLook.z, pCar.z + leadZ - 2.0, alpha);

        camera.position.set(camPos.x, camPos.y, camPos.z);
        camera.lookAt(camLook.x, camLook.y, camLook.z);
      }

      function getJoystickGeometry() {
        return { cx: Math.max(66, Math.min(82, w * 0.22)), cy: h - 76, r: 50 };
      }

      function getActionButtons() {
        const bw = Math.min(116, Math.max(92, w * 0.28));
        return {
          nitro: { x: w - bw - 14, y: h - 116, w: bw, h: 46 },
          drift: { x: w - bw - 14, y: h - 62, w: bw, h: 46 }
        };
      }

      function getCountdownSwitchRects() {
        return {
          prev: { x: w * 0.5 - 125, y: h * 0.36 + 52, w: 46, h: 36 },
          next: { x: w * 0.5 + 79, y: h * 0.36 + 52, w: 46, h: 36 }
        };
      }

      function drawMinimap(targetCtx) {
        const mapSize = 86;
        const mx = w - mapSize - 10;
        const my = 10;

        targetCtx.save();
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.8)";
        targetCtx.beginPath();
        targetCtx.roundRect(mx, my, mapSize, mapSize, 12);
        targetCtx.fill();
        targetCtx.strokeStyle = "rgba(56, 189, 248, 0.5)";
        targetCtx.lineWidth = 1.4;
        targetCtx.stroke();

        // Map world [-40..50, -56..60] into [mx+10 .. mx+mapSize-10]
        const scale = 0.62;
        const cx = mx + mapSize * 0.48;
        const cy = my + mapSize * 0.5;
        const toMapX = (wx) => cx + (wx - 4) * scale;
        const toMapY = (wz) => cy + (wz - 2) * scale;

        if (trackSamples.length > 0) {
          targetCtx.strokeStyle = "#64748b";
          targetCtx.lineWidth = 4.5;
          targetCtx.beginPath();
          for (let i = 0; i < trackSamples.length; i += 3) {
            const s = trackSamples[i];
            if (i === 0) targetCtx.moveTo(toMapX(s.x), toMapY(s.z));
            else targetCtx.lineTo(toMapX(s.x), toMapY(s.z));
          }
          targetCtx.closePath();
          targetCtx.stroke();
        }

        // Next gate marker
        const pCar = cars[playerIdx];
        if (pCar && gateIndices.length > 0) {
          const gs = trackSamples[gateIndices[pCar.nextGate]];
          targetCtx.fillStyle = "#facc15";
          targetCtx.beginPath();
          targetCtx.arc(toMapX(gs.x), toMapY(gs.z), 3.2, 0, Math.PI * 2);
          targetCtx.fill();
        }

        for (const c of cars) {
          targetCtx.fillStyle = c.isPlayer ? "#ffffff" : c.color;
          targetCtx.beginPath();
          targetCtx.arc(toMapX(c.x), toMapY(c.z), c.isPlayer ? 4.2 : 3.0, 0, Math.PI * 2);
          targetCtx.fill();
        }
        targetCtx.restore();
      }

      function drawFallbackTopDown(targetCtx) {
        targetCtx.fillStyle = "#14532d";
        targetCtx.fillRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.52;
        const sc = 2.6;
        if (trackSamples.length > 0) {
          targetCtx.strokeStyle = "#1e293b";
          targetCtx.lineWidth = 22;
          targetCtx.beginPath();
          for (let i = 0; i < trackSamples.length; i += 2) {
            const s = trackSamples[i];
            const px = cx + s.x * sc;
            const py = cy + s.z * sc;
            if (i === 0) targetCtx.moveTo(px, py);
            else targetCtx.lineTo(px, py);
          }
          targetCtx.closePath();
          targetCtx.stroke();
        }
        for (const c of cars) {
          targetCtx.fillStyle = c.color;
          targetCtx.fillRect(cx + c.x * sc - 5, cy + c.z * sc - 5, 10, 10);
        }
      }

      function draw(targetCtx, width, height) {
        w = width;
        h = height;

        if (renderer && scene && camera) {
          if (targetCtx.clearRect) targetCtx.clearRect(0, 0, w, h);
          renderer.render(scene, camera);
        } else {
          drawFallbackTopDown(targetCtx);
        }

        const pCar = cars[playerIdx];
        if (!pCar) return;

        // Top-left Telemetry Card (Lap, Position, Timer, Next Gate distance, Nitro Bar)
        targetCtx.save();
        const cardW = Math.min(w - 110, 232);
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
        targetCtx.beginPath();
        targetCtx.roundRect(10, 10, cardW, 64, 12);
        targetCtx.fill();
        targetCtx.strokeStyle = pCar.isBoosting ? "#38bdf8" : "rgba(148, 163, 184, 0.4)";
        targetCtx.lineWidth = 1.5;
        targetCtx.stroke();

        const posRank = getPlayerPosition();
        const gs = trackSamples[gateIndices[pCar.nextGate]] || { x: 0, z: 0 };
        const gateDist = Math.round(Math.hypot(pCar.x - gs.x, pCar.z - gs.z));

        targetCtx.fillStyle = "#facc15";
        targetCtx.font = "800 13.5px system-ui, sans-serif";
        targetCtx.textAlign = "left";
        targetCtx.fillText(`🏁 LAP ${Math.min(TOTAL_LAPS, pCar.lap)}/${TOTAL_LAPS} • POS ${posRank}/4`, 18, 29);

        targetCtx.fillStyle = "#e2e8f0";
        targetCtx.font = "700 11.5px system-ui, sans-serif";
        targetCtx.fillText(`⏱️ ${raceTime.toFixed(1)}s • NEXT GATE ${gateDist}m`, 18, 46);

        // Nitro bar
        const nitroW = cardW - 22;
        targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
        targetCtx.fillRect(18, 54, nitroW, 9);
        targetCtx.fillStyle = pCar.isBoosting ? "#22d3ee" : "#38bdf8";
        targetCtx.fillRect(18, 54, (nitroW * Math.min(100, pCar.nitro)) / 100, 9);
        targetCtx.restore();

        // Top-right Minimap
        drawMinimap(targetCtx);

        // Countdown & Active Driver Switcher Banner
        if (phase === "countdown") {
          targetCtx.save();
          targetCtx.fillStyle = "rgba(15, 23, 42, 0.88)";
          targetCtx.beginPath();
          targetCtx.roundRect(w * 0.5 - 135, h * 0.36 - 10, 270, 110, 16);
          targetCtx.fill();
          targetCtx.strokeStyle = "#38bdf8";
          targetCtx.lineWidth = 2;
          targetCtx.stroke();

          targetCtx.fillStyle = "#fde047";
          targetCtx.font = "900 28px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          const sec = Math.max(1, Math.ceil(countdownTimer));
          targetCtx.fillText(`START IN ${sec}...`, w * 0.5, h * 0.36 + 26);

          targetCtx.fillStyle = "#e2e8f0";
          targetCtx.font = "700 13px system-ui, sans-serif";
          targetCtx.fillText(`Driver: ${pCar.petName}`, w * 0.5, h * 0.36 + 48);

          const sw = getCountdownSwitchRects();
          for (const [bRect, lbl] of [
            [sw.prev, "◀"],
            [sw.next, "▶"]
          ]) {
            targetCtx.fillStyle = "rgba(56, 189, 248, 0.25)";
            targetCtx.beginPath();
            targetCtx.roundRect(bRect.x, bRect.y, bRect.w, bRect.h, 8);
            targetCtx.fill();
            targetCtx.fillStyle = "#ffffff";
            targetCtx.font = "800 16px system-ui, sans-serif";
            targetCtx.fillText(lbl, bRect.x + bRect.w * 0.5, bRect.y + 24);
          }
          targetCtx.restore();
        }

        // Bottom-left Single-Thumb 360 Direction Circle
        targetCtx.save();
        const jg = getJoystickGeometry();
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.65)";
        targetCtx.beginPath();
        targetCtx.arc(jg.cx, jg.cy, jg.r, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = joy.active ? "#38bdf8" : "rgba(148, 163, 184, 0.55)";
        targetCtx.lineWidth = 2;
        targetCtx.stroke();

        // Crosshair tick + thumb puck
        targetCtx.fillStyle = "rgba(148, 163, 184, 0.4)";
        targetCtx.beginPath();
        targetCtx.arc(jg.cx, jg.cy, 5, 0, Math.PI * 2);
        targetCtx.fill();

        const puckX = jg.cx + joy.dx * (jg.r - 12);
        const puckY = jg.cy + joy.dy * (jg.r - 12);
        targetCtx.fillStyle = joy.active ? "#38bdf8" : "#cbd5e1";
        targetCtx.beginPath();
        targetCtx.arc(puckX, puckY, 15, 0, Math.PI * 2);
        targetCtx.fill();

        // Bottom-right NITRO + DRIFT Action Pads
        const btns = getActionButtons();
        for (const [rect, label, active, col] of [
          [btns.nitro, "🔥 NITRO", touchNitro || keys.nitro, "#0284c7"],
          [btns.drift, "🛞 DRIFT", touchDrift || keys.drift, "#ea580c"]
        ]) {
          targetCtx.fillStyle = active ? col : "rgba(15, 23, 42, 0.78)";
          targetCtx.beginPath();
          targetCtx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
          targetCtx.fill();
          targetCtx.strokeStyle = active ? "#fde047" : "rgba(148, 163, 184, 0.5)";
          targetCtx.lineWidth = 1.8;
          targetCtx.stroke();
          targetCtx.fillStyle = "#ffffff";
          targetCtx.font = "800 13.5px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          targetCtx.fillText(label, rect.x + rect.w * 0.5, rect.y + 28);
        }
        targetCtx.restore();
      }

      function isInsideRect(px, py, r) {
        return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
      }

      function updateJoyVector(px, py) {
        const jg = getJoystickGeometry();
        const vx = px - jg.cx;
        const vy = py - jg.cy;
        const dist = Math.hypot(vx, vy);
        const clamped = Math.min(jg.r, dist);
        if (dist > 0.001) {
          joy.dx = (vx / dist) * (clamped / jg.r);
          joy.dy = (vy / dist) * (clamped / jg.r);
          joy.mag = clamped / jg.r;
        } else {
          joy.dx = 0;
          joy.dy = 0;
          joy.mag = 0;
        }
      }

      function onKeyDown(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
        if (key === "ArrowUp" || key === "w" || key === "W") keys.up = true;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = true;
        if (key === " ") keys.drift = true;
        if (key === "Shift") keys.nitro = true;
      }

      function onKeyUp(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
        if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
        if (key === " ") keys.drift = false;
        if (key === "Shift") keys.nitro = false;
      }

      function onPointerDown(px, py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";

        if (phase === "countdown" && selectablePets.length > 0) {
          const sw = getCountdownSwitchRects();
          if (isInsideRect(px, py, sw.prev)) {
            activePetCursor = (activePetCursor - 1 + selectablePets.length) % selectablePets.length;
            const pet = selectablePets[activePetCursor];
            if (cars[playerIdx]) cars[playerIdx].petName = pet.name;
            refreshPlayerDriverSprite(pet.id);
            playSound("click");
            return;
          }
          if (isInsideRect(px, py, sw.next)) {
            activePetCursor = (activePetCursor + 1) % selectablePets.length;
            const pet = selectablePets[activePetCursor];
            if (cars[playerIdx]) cars[playerIdx].petName = pet.name;
            refreshPlayerDriverSprite(pet.id);
            playSound("click");
            return;
          }
        }

        const btns = getActionButtons();
        if (isInsideRect(px, py, btns.nitro)) {
          activePointers.set(id, { mode: "nitro" });
          touchNitro = true;
          return;
        }
        if (isInsideRect(px, py, btns.drift)) {
          activePointers.set(id, { mode: "drift" });
          touchDrift = true;
          return;
        }

        activePointers.set(id, { mode: "joy" });
        joy.active = true;
        joy.pointerId = id;
        updateJoyVector(px, py);
      }

      function onPointerMove(px, py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const info = activePointers.get(id);
        if (!info || info.mode !== "joy") return;
        updateJoyVector(px, py);
      }

      function onPointerUp(_px, _py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const info = activePointers.get(id);
        activePointers.delete(id);
        if (info && info.mode === "nitro") touchNitro = false;
        if (info && info.mode === "drift") touchDrift = false;
        if (info && info.mode === "joy") {
          joy.active = false;
          joy.pointerId = null;
          joy.dx = 0;
          joy.dy = 0;
          joy.mag = 0;
        }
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
        for (const t of createdTextures) {
          if (t && t.dispose) t.dispose();
        }
        createdGeometries.length = 0;
        createdMaterials.length = 0;
        createdTextures.length = 0;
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
        destroy,
        getDebugState: () => {
          const p = cars[playerIdx] || {};
          return {
            phase,
            lap: p.lap || 1,
            nextGate: p.nextGate || 1,
            x: p.x || 0,
            z: p.z || 0,
            vx: p.vx || 0,
            vz: p.vz || 0,
            heading: p.heading || 0,
            latSlip: p.latSlip || 0,
            nitro: p.nitro || 0,
            trackSamplesLen: trackSamples.length,
            petId: p.petId || ""
          };
        }
      };
    }
  });
})();
