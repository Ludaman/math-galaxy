// Pet Racer 3D (Three.js Micro Machines / RC Pro-Am Inspired Top-Down RC Racer)
(function () {
  const TRACK_MAPS = [
    {
      id: "sandy-speedway",
      icon: "🏜️",
      label: "Sandy Speedway",
      desc: "Classic sweeping S-bends & wide pit straight",
      ctrl: [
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
      ]
    },
    {
      id: "twin-dunes",
      icon: "🐪",
      label: "Twin Dunes",
      desc: "Fast desert tri-oval with double apex hairpins",
      ctrl: [
        [-38, 22],
        [-38, -16],
        [-20, -48],
        [16, -48],
        [40, -24],
        [24, 0],
        [40, 28],
        [18, 54],
        [-18, 50]
      ]
    },
    {
      id: "oasis-switchback",
      icon: "🌴",
      label: "Oasis Switchback",
      desc: "Technical canyon chicanes & palm backstretch",
      ctrl: [
        [-40, 28],
        [-40, -24],
        [-18, -54],
        [18, -52],
        [44, -30],
        [42, -4],
        [16, 4],
        [14, 24],
        [40, 36],
        [28, 58],
        [-14, 56],
        [-38, 46]
      ]
    },
    {
      id: "scorpion-gp",
      icon: "🦂",
      label: "Scorpion GP",
      desc: "Wide high-speed desert Grand Prix perimeter",
      ctrl: [
        [-42, 34],
        [-42, -26],
        [-22, -56],
        [24, -56],
        [48, -28],
        [44, 6],
        [22, 16],
        [44, 36],
        [28, 60],
        [-12, 58],
        [-38, 50]
      ]
    },
    {
      id: "sidewinder-run",
      icon: "🐍",
      label: "Sidewinder S-Run",
      desc: "Snaking drift transitions through cacti & barrels",
      ctrl: [
        [-40, 32],
        [-40, -14],
        [-18, -32],
        [-22, -56],
        [10, -56],
        [40, -38],
        [26, -12],
        [44, 14],
        [30, 46],
        [2, 34],
        [-18, 54],
        [-38, 48]
      ]
    },
    {
      id: "sunburst-ring",
      icon: "☀️",
      label: "Sunburst Ring",
      desc: "Twin-lobe desert bowl with mega boost straight",
      ctrl: [
        [-44, 34],
        [-44, -34],
        [-18, -58],
        [16, -38],
        [44, -56],
        [52, -16],
        [34, 6],
        [48, 38],
        [18, 60],
        [-14, 42],
        [-38, 56]
      ]
    }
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
    timeMode: "min",
    tagline:
      "Three.js Micro Machines-style desert RC racing! 6 named tracks packed with cheering pet crowds & smashable scenery.",
    controlsHint:
      "Mobile: Left Thumb Direction Circle + Boost/Brake (Hold Brake to Reverse) • Desktop: WASD/Arrows + B Boost + Space Brake/Rev",
    scenarios: TRACK_MAPS.map((m) => ({ id: m.id, icon: m.icon, label: m.label, desc: m.desc })),
    create(ctx, api, createOpts) {
      const SAMPLE_COUNT = 180;
      const NUM_GATES = 6;
      const TOTAL_LAPS = 3;
      const ROAD_HALF_W = 5.2;
      const CURB_OUTER_W = 6.35;
      const WALL_LIMIT_W = 9.4;
      const GATE_TRIGGER_R = 7.4;
      const CAR_RADIUS = 1.05;

      const keys = { left: false, right: false, up: false, down: false, brake: false, boost: false };
      const activePointers = new Map();

      let w = 360;
      let h = 520;
      let currentMap = TRACK_MAPS[0];
      let renderer = null;
      let scene = null;
      let camera = null;
      let worldGroup = null;

      const createdGeometries = [];
      const createdMaterials = [];
      const createdTextures = [];
      const petTexCache = new Map();
      const sceneryAnim = [];
      const knockProps = [];
      let sharedGeos = null;
      let sharedMats = null;

      let trackSamples = [];
      let totalTrackLen = 1;
      let mapBounds = { minX: -40, maxX: 50, minZ: -56, maxZ: 60 };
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

      // Single-thumb 360 directional joystick state + right-hand Boost/Brake touch state
      const joy = {
        active: false,
        pointerId: null,
        dx: 0,
        dy: 0,
        mag: 0
      };
      let touchBrake = false;
      let touchBoost = false;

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

      function resolveMapChoice() {
        const launch = (createOpts && createOpts.scenarioId) ||
          (api.getLaunchOpts && api.getLaunchOpts() && api.getLaunchOpts().scenarioId);
        if (launch) {
          const found = TRACK_MAPS.find((m) => m.id === launch);
          if (found) return found;
        }
        return TRACK_MAPS[Math.floor(Math.random() * TRACK_MAPS.length)];
      }

      function buildTrackSpline() {
        const ctrl = currentMap.ctrl;
        const raw = [];
        const n = ctrl.length;
        const perSeg = Math.max(8, Math.floor(SAMPLE_COUNT / n));
        for (let i = 0; i < n; i++) {
          const p0 = ctrl[(i - 1 + n) % n];
          const p1 = ctrl[i];
          const p2 = ctrl[(i + 1) % n];
          const p3 = ctrl[(i + 2) % n];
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
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        const len = raw.length;
        for (let i = 0; i < len; i++) {
          const prev = raw[(i - 1 + len) % len];
          const cur = raw[i];
          const next = raw[(i + 1) % len];
          if (i > 0) accum += Math.hypot(cur.x - prev.x, cur.z - prev.z);

          if (cur.x < minX) minX = cur.x;
          if (cur.x > maxX) maxX = cur.x;
          if (cur.z < minZ) minZ = cur.z;
          if (cur.z > maxZ) maxZ = cur.z;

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
        mapBounds = { minX: minX - 10, maxX: maxX + 10, minZ: minZ - 10, maxZ: maxZ + 10 };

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

      function createSandTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = "#d9ad73";
        g.fillRect(0, 0, 128, 128);
        // Gentle wind-blown desert ripples
        g.fillStyle = "#cfa063";
        for (let y = 8; y < 128; y += 32) {
          g.beginPath();
          g.moveTo(0, y);
          g.quadraticCurveTo(32, y - 5, 64, y);
          g.quadraticCurveTo(96, y + 5, 128, y);
          g.lineTo(128, y + 8);
          g.lineTo(0, y + 8);
          g.closePath();
          g.fill();
        }
        // Pebble and shell grains
        for (let i = 0; i < 65; i++) {
          g.fillStyle = i % 3 === 0 ? "#ebd0a4" : "#b58245";
          g.fillRect((i * 37) % 125, (i * 53) % 125, 3, 3);
        }
        const tex = new window.THREE.CanvasTexture(c);
        const rep = window.THREE.RepeatWrapping || 1000;
        tex.wrapS = rep;
        tex.wrapT = rep;
        if (tex.repeat && tex.repeat.set) tex.repeat.set(26, 26);
        return trackTex(tex);
      }

      function createRoadTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;
        // High-contrast dark charcoal asphalt so the track pops sharply against golden sand & red/white curbs
        g.fillStyle = "#1e232d";
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = "#171b23";
        g.fillRect(18, 0, 30, 128);
        g.fillRect(80, 0, 30, 128);
        // Subtle asphalt aggregate + warm yellow dashed center racing line
        g.fillStyle = "#2d3544";
        for (let i = 0; i < 48; i++) {
          g.fillRect((i * 29) % 124, (i * 47) % 124, 4, 4);
        }
        g.fillStyle = "#fde047";
        g.fillRect(60, 10, 8, 44);
        g.fillRect(60, 74, 8, 44);
        const tex = new window.THREE.CanvasTexture(c);
        const rep = window.THREE.RepeatWrapping || 1000;
        tex.wrapS = rep;
        tex.wrapT = rep;
        return trackTex(tex);
      }

      function createSignTexture(text, bgHex, fgHex) {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 64;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = bgHex || "#0284c7";
        g.fillRect(0, 0, 256, 64);
        g.strokeStyle = "#fde047";
        g.lineWidth = 5;
        g.strokeRect(4, 4, 248, 56);
        g.fillStyle = fgHex || "#ffffff";
        g.font = "900 28px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text, 128, 34);
        return trackTex(new window.THREE.CanvasTexture(c));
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
        const cacheKey = `${petId || "pet"}:${accentColor || "#38bdf8"}`;
        if (petTexCache.has(cacheKey)) return petTexCache.get(cacheKey);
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
        petTexCache.set(cacheKey, tex);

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
          // Upward-facing (+Y) winding so asphalt & curbs are lit and never backface-culled from above
          indices.push(a, b, c, b, d, c);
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

        // Boost flame cone + Brake tail glow bar
        const flame = new THREE.Mesh(sharedGeos.flameCone, sharedMats.flame);
        flame.rotation.x = Math.PI * 0.5;
        flame.position.set(0, 0.44, 2.1);
        flame.visible = false;
        g.add(flame);

        const brakeBar = new THREE.Mesh(sharedGeos.unitBox, sharedMats.brakeGlow);
        brakeBar.scale.set(1.32, 0.16, 0.16);
        brakeBar.position.set(0, 0.56, 1.62);
        brakeBar.visible = false;
        g.add(brakeBar);

        return { group: g, driverSprite, flame, brakeBar };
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

      function buildGrandstand(x, z, yawRad, seedIdx) {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = yawRad;

        // 2 tiered wooden bleacher decks + support posts
        for (let row = 0; row < 2; row++) {
          const plank = new THREE.Mesh(sharedGeos.unitBox, sharedMats.wood);
          plank.scale.set(9.2, 0.45, 1.8);
          plank.position.set(0, 0.75 + row * 1.15, row * 1.45 - 0.6);
          g.add(plank);
        }
        for (const sx of [-4.1, 4.1]) {
          const post = new THREE.Mesh(sharedGeos.unitBox, sharedMats.woodDark);
          post.scale.set(0.45, 4.2, 0.45);
          post.position.set(sx, 2.1, 1.25);
          g.add(post);
        }
        const canopyMat = seedIdx % 2 === 0 ? sharedMats.tentCoral : sharedMats.tentTeal;
        const awning = new THREE.Mesh(sharedGeos.unitBox, canopyMat);
        awning.scale.set(9.8, 0.24, 3.6);
        awning.position.set(0, 4.25, 0.35);
        awning.rotation.x = 0.14;
        g.add(awning);

        // Cheering Math Galaxy Pet Spectators perched on the bleachers!
        const pool = DEFAULT_PETS;
        for (let k = 0; k < 5; k++) {
          const row = k % 2;
          const petSpec = pool[(seedIdx * 3 + k) % pool.length];
          const tex = createPetDriverTexture(petSpec.id, LIVERY_COLORS[(k + seedIdx) % LIVERY_COLORS.length]);
          const spMat = trackMat(new THREE.SpriteMaterial({ map: tex, transparent: true }));
          const sp = new THREE.Sprite(spMat);
          const baseY = 1.65 + row * 1.15;
          sp.scale.set(1.42, 1.42, 1);
          sp.position.set(-3.2 + k * 1.6, baseY, row * 1.45 - 0.55);
          g.add(sp);
          sceneryAnim.push({
            obj: sp,
            baseY,
            amp: 0.26,
            freq: 6.5 + (k % 3) * 1.7,
            phase: seedIdx + k * 1.1,
            mode: "hop"
          });
        }
        worldGroup.add(g);
      }

      function buildFunnyAnimal(kind, x, z, yawRad, seedIdx) {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = yawRad;

        if (kind === "duck") {
          // Giant sunny desert rubber duck cheering trackside
          const body = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.duckYellow);
          body.scale.set(1.5, 1.15, 1.85);
          body.position.set(0, 1.15, 0);
          g.add(body);
          const head = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.duckYellow);
          head.scale.set(0.85, 0.85, 0.85);
          head.position.set(0, 2.4, -0.75);
          g.add(head);
          const bill = new THREE.Mesh(sharedGeos.unitBox, sharedMats.coneOrange);
          bill.scale.set(0.82, 0.28, 0.72);
          bill.position.set(0, 2.3, -1.55);
          g.add(bill);
          const shades = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
          shades.scale.set(1.12, 0.26, 0.25);
          shades.position.set(0, 2.55, -1.4);
          g.add(shades);
          sceneryAnim.push({ obj: g, baseY: 0, amp: 0.16, freq: 3.4, phase: seedIdx, mode: "bobRot" });
        } else if (kind === "flamingo") {
          // Giant bright pink oasis flamingo standing on skinny stilts
          for (const lx of [-0.24, 0.24]) {
            const leg = new THREE.Mesh(sharedGeos.unitBox, sharedMats.coneOrange);
            leg.scale.set(0.14, 1.75, 0.14);
            leg.position.set(lx, 0.88, 0);
            g.add(leg);
          }
          const torso = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.flamingoPink);
          torso.scale.set(0.85, 0.72, 1.25);
          torso.position.set(0, 2.0, 0.1);
          g.add(torso);
          const neck = new THREE.Mesh(sharedGeos.unitBox, sharedMats.flamingoPink);
          neck.scale.set(0.24, 1.35, 0.24);
          neck.position.set(0, 2.8, -0.65);
          neck.rotation.x = 0.25;
          g.add(neck);
          const head = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.flamingoPink);
          head.scale.set(0.38, 0.36, 0.45);
          head.position.set(0, 3.5, -0.82);
          g.add(head);
          const beak = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
          beak.scale.set(0.22, 0.26, 0.42);
          beak.position.set(0, 3.35, -1.2);
          g.add(beak);
          sceneryAnim.push({ obj: g, baseY: 0, amp: 0.14, freq: 2.8, phase: seedIdx * 1.4, mode: "wobble" });
        } else {
          // Friendly desert tortoise with spotted dome & wagging head
          const shell = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.cactusGreen);
          shell.scale.set(1.45, 0.9, 1.65);
          shell.position.set(0, 0.75, 0);
          g.add(shell);
          const stripe = new THREE.Mesh(sharedGeos.unitBox, sharedMats.duckYellow);
          stripe.scale.set(1.6, 0.26, 0.45);
          stripe.position.set(0, 0.85, 0);
          g.add(stripe);
          const tHead = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.palmLeaf);
          tHead.scale.set(0.48, 0.42, 0.56);
          tHead.position.set(0, 0.95, -1.7);
          g.add(tHead);
          sceneryAnim.push({ obj: g, baseY: 0, amp: 0.1, freq: 2.4, phase: seedIdx, mode: "wobble" });
        }
        worldGroup.add(g);
      }

      function buildCactusOrPalm(kind, x, z, scaleMul) {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.scale.setScalar(scaleMul || 1);
        if (kind === "cactus") {
          const trunk = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
          trunk.scale.set(0.66, 3.2, 0.66);
          trunk.position.set(0, 1.6, 0);
          g.add(trunk);
          for (const [ax, ay] of [[-0.68, 1.9], [0.68, 1.55]]) {
            const horiz = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
            horiz.scale.set(0.95, 0.42, 0.42);
            horiz.position.set(ax * 0.68, ay, 0);
            g.add(horiz);
            const arm = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
            arm.scale.set(0.45, 1.15, 0.45);
            arm.position.set(ax * 1.15, ay + 0.45, 0);
            g.add(arm);
          }
        } else {
          const trunk = new THREE.Mesh(sharedGeos.unitBox, sharedMats.woodDark);
          trunk.scale.set(0.54, 4.0, 0.54);
          trunk.position.set(0, 2.0, 0);
          trunk.rotation.z = 0.08;
          g.add(trunk);
          for (let f = 0; f < 5; f++) {
            const ang = (f / 5) * Math.PI * 2;
            const frond = new THREE.Mesh(sharedGeos.unitBox, sharedMats.palmLeaf);
            frond.scale.set(0.75, 0.18, 2.2);
            frond.position.set(Math.sin(ang) * 1.05 - 0.12, 3.9, Math.cos(ang) * 1.05);
            frond.rotation.y = ang;
            frond.rotation.x = 0.32;
            g.add(frond);
          }
        }
        worldGroup.add(g);
      }

      function buildPitUmbrella(x, z, altColors) {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const pole = new THREE.Mesh(sharedGeos.unitBox, sharedMats.rim);
        pole.scale.set(0.2, 2.9, 0.2);
        pole.position.set(x, 1.45, z);
        worldGroup.add(pole);

        const cap = new THREE.Mesh(sharedGeos.treeCone, altColors ? sharedMats.tentCoral : sharedMats.tentTeal);
        cap.scale.set(1.55, 0.45, 1.55);
        cap.position.set(x, 2.95, z);
        worldGroup.add(cap);

        const crate = new THREE.Mesh(sharedGeos.unitBox, sharedMats.wood);
        crate.scale.set(1.3, 0.75, 0.85);
        crate.position.set(x + 0.9, 0.38, z + 0.5);
        worldGroup.add(crate);
      }

      function buildBillboard(x, z, yawRad, text, bgHex) {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = yawRad;
        for (const px of [-2.2, 2.2]) {
          const post = new THREE.Mesh(sharedGeos.unitBox, sharedMats.woodDark);
          post.scale.set(0.32, 2.7, 0.32);
          post.position.set(px, 1.35, 0);
          g.add(post);
        }
        const tex = createSignTexture(text, bgHex, "#ffffff");
        const mat = trackMat(new THREE.MeshBasicMaterial({ map: tex || undefined, color: tex ? "#ffffff" : bgHex }));
        const board = new THREE.Mesh(sharedGeos.unitBox, mat);
        board.scale.set(5.4, 1.45, 0.28);
        board.position.set(0, 2.25, 0);
        g.add(board);
        worldGroup.add(g);
      }

      function populateKnockProps() {
        knockProps.length = 0;
        const kinds = ["npc", "barrel", "tire", "cactus", "tool", "cone", "npc", "barrel"];
        let kindCursor = 0;
        // Pack smashable shoulders along both sides of the circuit (CURB_OUTER_W + 0.55 .. WALL_LIMIT_W - 0.35)
        for (let i = 8; i < trackSamples.length - 6; i += 3) {
          const s = trackSamples[i];
          const side = i % 2 === 0 ? 1 : -1;
          const distOut = CURB_OUTER_W + 0.65 + (kindCursor % 3) * 0.72;
          const px = s.x + s.nx * side * distOut;
          const pz = s.z + s.nz * side * distOut;
          // Ensure prop sits purely on its intended shoulder, not inside another track section
          if (nearestTrackSample(px, pz).dist < CURB_OUTER_W + 0.3) continue;

          const kind = kinds[kindCursor % kinds.length];
          kindCursor++;
          knockProps.push({
            kind,
            seed: kindCursor,
            x: px,
            y: 0,
            z: pz,
            vx: 0,
            vy: 0,
            vz: 0,
            rx: 0,
            ry: Math.atan2(s.x - px, s.z - pz),
            rz: 0,
            vrX: 0,
            vrY: 0,
            vrZ: 0,
            radius: kind === "cactus" || kind === "barrel" ? 0.75 : 0.68,
            hit: false,
            mesh: null
          });
        }
      }

      function buildKnockPropMesh(prop) {
        if (!window.THREE || !worldGroup) return null;
        const THREE = window.THREE;
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        g.rotation.y = prop.ry;

        if (prop.kind === "npc") {
          // Cute blocky little trackside NPC marshal / pet spectator that goes cartwheeling if hit!
          const vestMat = prop.seed % 3 === 0 ? sharedMats.tentCoral : prop.seed % 3 === 1 ? sharedMats.tentTeal : sharedMats.duckYellow;
          for (const lx of [-0.15, 0.15]) {
            const leg = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
            leg.scale.set(0.18, 0.48, 0.18);
            leg.position.set(lx, 0.24, 0);
            g.add(leg);
          }
          const torso = new THREE.Mesh(sharedGeos.unitBox, vestMat);
          torso.scale.set(0.56, 0.56, 0.34);
          torso.position.set(0, 0.74, 0);
          g.add(torso);
          const head = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.startLine);
          head.scale.set(0.28, 0.28, 0.28);
          head.position.set(0, 1.24, 0);
          g.add(head);
          const cap = new THREE.Mesh(sharedGeos.unitBox, sharedMats.coneOrange);
          cap.scale.set(0.46, 0.14, 0.52);
          cap.position.set(0, 1.46, 0.06);
          g.add(cap);
          for (const ax of [-0.38, 0.38]) {
            const arm = new THREE.Mesh(sharedGeos.unitBox, vestMat);
            arm.scale.set(0.16, 0.46, 0.16);
            arm.position.set(ax, 0.96, 0);
            arm.rotation.z = ax < 0 ? 0.55 : -0.55;
            g.add(arm);
          }
        } else if (prop.kind === "barrel") {
          const drum = new THREE.Mesh(sharedGeos.barrelCyl, prop.seed % 2 === 0 ? sharedMats.tireRed : sharedMats.duckYellow);
          drum.position.set(0, 0.62, 0);
          g.add(drum);
          const band = new THREE.Mesh(sharedGeos.barrelCyl, sharedMats.startLine);
          band.scale.set(1.04, 0.22, 1.04);
          band.position.set(0, 0.62, 0);
          g.add(band);
        } else if (prop.kind === "tire") {
          const tire = new THREE.Mesh(sharedGeos.rcWheel, prop.seed % 2 === 0 ? sharedMats.tire : sharedMats.tireRed);
          tire.scale.set(1.7, 1.4, 1.7);
          tire.position.set(0, 0.26, 0);
          g.add(tire);
          const topTire = new THREE.Mesh(sharedGeos.rcWheel, sharedMats.startLine);
          topTire.scale.set(1.55, 1.3, 1.55);
          topTire.position.set(0.06, 0.72, -0.04);
          g.add(topTire);
        } else if (prop.kind === "tool") {
          // Oversized chrome RC wrench / red pit toolbox
          const box = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tireRed);
          box.scale.set(0.95, 0.52, 0.55);
          box.position.set(0, 0.26, 0);
          g.add(box);
          const wrench = new THREE.Mesh(sharedGeos.unitBox, sharedMats.rim);
          wrench.scale.set(1.15, 0.14, 0.22);
          wrench.position.set(0, 0.6, 0.1);
          wrench.rotation.y = 0.45;
          g.add(wrench);
        } else if (prop.kind === "cone") {
          const base = new THREE.Mesh(sharedGeos.unitBox, sharedMats.coneOrange);
          base.scale.set(0.75, 0.12, 0.75);
          base.position.set(0, 0.06, 0);
          g.add(base);
          const cone = new THREE.Mesh(sharedGeos.treeCone, sharedMats.coneOrange);
          cone.scale.set(0.24, 0.28, 0.24);
          cone.position.set(0, 0.52, 0);
          g.add(cone);
        } else {
          // Close smashable desert cactus!
          const trunk = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
          trunk.scale.set(0.45, 1.85, 0.45);
          trunk.position.set(0, 0.92, 0);
          g.add(trunk);
          for (const [ax, ay] of [[-0.42, 1.05], [0.42, 0.85]]) {
            const hBar = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
            hBar.scale.set(0.55, 0.28, 0.28);
            hBar.position.set(ax * 0.7, ay, 0);
            g.add(hBar);
            const tip = new THREE.Mesh(sharedGeos.unitBox, sharedMats.cactusGreen);
            tip.scale.set(0.28, 0.65, 0.28);
            tip.position.set(ax * 1.1, ay + 0.25, 0);
            g.add(tip);
          }
        }
        worldGroup.add(g);
        prop.mesh = g;
        return g;
      }

      function buildTracksideScenery() {
        if (!window.THREE || !worldGroup) return;
        const THREE = window.THREE;
        const signTexts = [
          ["GO PETS! 🐾", "#0284c7"],
          ["BOOST ZONE 🔥", "#ea580c"],
          ["STAR PIT ⭐", "#7c3aed"],
          ["ZOOM CLUB 🚀", "#059669"]
        ];
        const animalKinds = ["duck", "flamingo", "turtle"];
        let standIdx = 0;
        let animalIdx = 0;
        let signIdx = 0;

        // Dense desert horizon & trackside spectators/cacti/palms outside barrier
        for (let i = 0; i < trackSamples.length; i += 3) {
          const s = trackSamples[i];
          const side = i % 2 === 0 ? 1 : -1;

          // Spectator Grandstands at well-spaced clearings
          if (i % 36 === 9) {
            const gsDist = WALL_LIMIT_W + 6.8;
            const gx = s.x + s.nx * side * gsDist;
            const gz = s.z + s.nz * side * gsDist;
            if (nearestTrackSample(gx, gz).dist >= WALL_LIMIT_W + 4.8) {
              const faceYaw = Math.atan2(s.x - gx, s.z - gz) + Math.PI;
              buildGrandstand(gx, gz, faceYaw, standIdx++);
              continue;
            }
          }

          // Funny Animals cheering on the sand!
          if (i % 24 === 12) {
            const ax = s.x + s.nx * side * (WALL_LIMIT_W + 4.2);
            const az = s.z + s.nz * side * (WALL_LIMIT_W + 4.2);
            if (nearestTrackSample(ax, az).dist >= WALL_LIMIT_W + 2.8) {
              const faceYaw = Math.atan2(s.x - ax, s.z - az) + Math.PI;
              buildFunnyAnimal(animalKinds[animalIdx % animalKinds.length], ax, az, faceYaw, animalIdx);
              animalIdx++;
              continue;
            }
          }

          // Trackside cheer billboards
          if (i % 42 === 21) {
            const bx = s.x + s.nx * side * (WALL_LIMIT_W + 3.4);
            const bz = s.z + s.nz * side * (WALL_LIMIT_W + 3.4);
            if (nearestTrackSample(bx, bz).dist >= WALL_LIMIT_W + 2.2) {
              const [lbl, col] = signTexts[signIdx % signTexts.length];
              signIdx++;
              buildBillboard(bx, bz, Math.atan2(s.x - bx, s.z - bz), lbl, col);
              continue;
            }
          }

          const distOut = WALL_LIMIT_W + 1.8 + (i % 9) * 1.15;
          const ox = s.x + s.nx * side * distOut;
          const oz = s.z + s.nz * side * distOut;
          if (nearestTrackSample(ox, oz).dist < WALL_LIMIT_W + 1.2) continue;

          if (i % 27 === 3) {
            buildPitUmbrella(ox, oz, (i / 3) % 2 === 0);
          } else if (i % 6 === 0) {
            buildCactusOrPalm(i % 18 === 0 ? "palm" : "cactus", ox, oz, 0.85 + (i % 4) * 0.16);
          } else if (i % 9 === 3) {
            // Red & white stacked RC tire barrier
            const tBot = new THREE.Mesh(sharedGeos.rcWheel, sharedMats.tireRed);
            tBot.scale.set(2.1, 1.5, 2.1);
            tBot.position.set(ox, 0.25, oz);
            worldGroup.add(tBot);
            const tTop = new THREE.Mesh(sharedGeos.rcWheel, sharedMats.startLine);
            tTop.scale.set(2.0, 1.4, 2.0);
            tTop.position.set(ox, 0.7, oz);
            worldGroup.add(tTop);
          } else {
            const rock = new THREE.Mesh(sharedGeos.shrubSphere, sharedMats.sandRock);
            rock.scale.set(1.25, 0.65, 1.05);
            rock.position.set(ox, 0.35, oz);
            worldGroup.add(rock);
          }
        }

        // Attach 3D meshes for all close smashable props & trackside NPCs!
        for (const prop of knockProps) {
          buildKnockPropMesh(prop);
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
        scene.background = new THREE.Color("#f3d7a4");
        scene.fog = new THREE.FogExp2("#f3d7a4", 0.0032);

        camera = new THREE.PerspectiveCamera(50, Math.max(0.4, w / Math.max(1, h)), 0.5, 220);
        camera.position.set(camPos.x, camPos.y, camPos.z);

        const hemi = new THREE.HemisphereLight("#fffbeb", "#b58245", 1.25);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight("#fff7ed", 1.25);
        sun.position.set(32, 58, 28);
        scene.add(sun);

        sharedGeos = {
          unitBox: trackGeo(new THREE.BoxGeometry(1, 1, 1)),
          rcWheel: trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.34, 12)),
          rcHub: trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.37, 8)),
          barrelCyl: trackGeo(new THREE.CylinderGeometry(0.44, 0.44, 1.18, 10)),
          rollBar: trackGeo(new THREE.TorusGeometry(0.54, 0.07, 8, 14, Math.PI)),
          antenna: trackGeo(new THREE.CylinderGeometry(0.03, 0.04, 1.45, 6)),
          flameCone: trackGeo(new THREE.ConeGeometry(0.32, 1.25, 8)),
          treeCone: trackGeo(new THREE.ConeGeometry(1.6, 3.6, 8)),
          shrubSphere: trackGeo(new THREE.SphereGeometry(1.1, 10, 8)),
          plane: trackGeo(new THREE.PlaneGeometry(1, 1)),
          particleBox: trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.36))
        };

        const sandTex = createSandTexture();
        const roadTex = createRoadTexture();
        sharedMats = {
          sand: trackMat(new THREE.MeshLambertMaterial({ map: sandTex || undefined, color: sandTex ? "#ffffff" : "#d9ad73" })),
          road: trackMat(new THREE.MeshLambertMaterial({ map: roadTex || undefined, color: roadTex ? "#ffffff" : "#1e232d", side: THREE.DoubleSide })),
          curb: trackMat(new THREE.MeshLambertMaterial({ map: createCurbTexture(), side: THREE.DoubleSide })),
          tire: trackMat(new THREE.MeshLambertMaterial({ color: "#0f172a" })),
          tireRed: trackMat(new THREE.MeshLambertMaterial({ color: "#ef4444" })),
          rim: trackMat(new THREE.MeshStandardMaterial({ color: "#f1f5f9", metalness: 0.7, roughness: 0.2 })),
          flame: trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8" })),
          brakeGlow: trackMat(new THREE.MeshBasicMaterial({ color: "#ff2e4c" })),
          skid: trackMat(
            new THREE.MeshBasicMaterial({
              color: "#090d14",
              transparent: true,
              opacity: 0.6,
              side: THREE.DoubleSide
            })
          ),
          cactusGreen: trackMat(new THREE.MeshLambertMaterial({ color: "#15803d" })),
          palmLeaf: trackMat(new THREE.MeshLambertMaterial({ color: "#22c55e" })),
          wood: trackMat(new THREE.MeshLambertMaterial({ color: "#b45309" })),
          woodDark: trackMat(new THREE.MeshLambertMaterial({ color: "#78350f" })),
          sandRock: trackMat(new THREE.MeshLambertMaterial({ color: "#b08968" })),
          tentCoral: trackMat(new THREE.MeshLambertMaterial({ color: "#f43f5e" })),
          tentTeal: trackMat(new THREE.MeshLambertMaterial({ color: "#0ea5e9" })),
          duckYellow: trackMat(new THREE.MeshLambertMaterial({ color: "#facc15" })),
          flamingoPink: trackMat(new THREE.MeshLambertMaterial({ color: "#ec4899" })),
          coneOrange: trackMat(new THREE.MeshStandardMaterial({ color: "#f97316", roughness: 0.45 })),
          gateNext: trackMat(new THREE.MeshBasicMaterial({ color: "#facc15" })),
          gateDone: trackMat(new THREE.MeshBasicMaterial({ color: "#4ade80" })),
          gateIdle: trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.55 })),
          startLine: trackMat(new THREE.MeshBasicMaterial({ color: "#f8fafc" }))
        };

        worldGroup = new THREE.Group();
        scene.add(worldGroup);

        // Giant warm desert sand arena floor
        const ground = new THREE.Mesh(sharedGeos.plane, sharedMats.sand);
        ground.rotation.x = -Math.PI * 0.5;
        ground.scale.set(280, 280, 1);
        ground.position.set(0, -0.05, 0);
        worldGroup.add(ground);

        // Curved Charcoal Asphalt Road + Red-and-White Curbs on both edges!
        const roadMesh = buildClosedRibbonMesh(-ROAD_HALF_W, ROAD_HALF_W, 0.04, sharedMats.road);
        worldGroup.add(roadMesh);

        const curbL = buildClosedRibbonMesh(-CURB_OUTER_W, -ROAD_HALF_W, 0.06, sharedMats.curb);
        const curbR = buildClosedRibbonMesh(ROAD_HALF_W, CURB_OUTER_W, 0.06, sharedMats.curb);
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
        startBar.scale.set(ROAD_HALF_W * 2, 0.05, 1.35);
        startBar.position.set(s0.x, 0.08, s0.z);
        startBar.rotation.y = -yaw0;
        worldGroup.add(startBar);

        buildTracksideScenery();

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
            isBraking: false,
            isBoosting: false,
            revHoldTimer: 0,
            onSand: false,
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
            flameMesh: vis.flame,
            brakeMesh: vis.brakeBar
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

      function stepCarPhysics(car, throttle, steerInput, wantsBrake, wantsBoost, dt) {
        const canBoost = wantsBoost && !wantsBrake && car.nitro > 4;
        car.isBoosting = canBoost;
        if (canBoost) {
          car.nitro = Math.max(0, car.nitro - 36 * dt);
        } else {
          car.nitro = Math.min(100, car.nitro + 11.5 * dt);
        }

        const fx = Math.sin(car.heading);
        const fz = -Math.cos(car.heading);
        const rx = Math.cos(car.heading);
        const rz = Math.sin(car.heading);

        let fwd = car.vx * fx + car.vz * fz;
        let lat = car.vx * rx + car.vz * rz;

        car.isBraking = Boolean(wantsBrake);

        // Momentum steering & yaw rotation
        const speedTurnFactor = Math.min(1.0, Math.abs(fwd) / 4.5 + 0.28);
        const turnRate = (wantsBrake ? 3.1 : 2.85) * speedTurnFactor;
        const revSign = fwd >= -0.5 ? 1 : -1;
        car.heading = wrapAngle(car.heading + steerInput * turnRate * revSign * dt);

        // Forward propulsion, dedicated Brake deceleration & road/sand drag
        const topSpeed = (car.onSand ? 15.5 : 24.5) * (canBoost ? 1.38 : 1.0) * (car.isPlayer ? 1.0 : car.aiPace);
        const accelPower = (canBoost ? 34 : 23) * (car.isPlayer ? 1.0 : car.aiPace);
        if (wantsBrake) {
          if (fwd > 0.8) {
            fwd = Math.max(0, fwd - 44 * dt);
            car.revHoldTimer = 0;
          } else if (car.revHoldTimer < 0.22 && fwd >= -0.2) {
            fwd = 0;
            car.revHoldTimer = (car.revHoldTimer || 0) + dt;
          } else {
            fwd = Math.max(-10, fwd - 24 * dt);
          }
        } else {
          car.revHoldTimer = 0;
          if (throttle > 0.05) {
            fwd += throttle * accelPower * dt;
          } else if (throttle < -0.05) {
            fwd += throttle * 20 * dt;
          }
        }
        fwd = Math.max(-10, Math.min(topSpeed, fwd));

        const fwdDrag = car.onSand ? 2.1 : 0.72;
        if (!wantsBrake && Math.abs(throttle) < 0.05) fwd *= Math.exp(-fwdDrag * 1.6 * dt);
        else fwd *= Math.exp(-fwdDrag * 0.25 * dt);

        // Natural corner momentum slip! Recompute decomposition after heading update to preserve world momentum
        const nfx = Math.sin(car.heading);
        const nfz = -Math.cos(car.heading);
        const nrx = Math.cos(car.heading);
        const nrz = Math.sin(car.heading);
        const worldVx = fwd * fx + lat * rx;
        const worldVz = fwd * fz + lat * rz;
        fwd = worldVx * nfx + worldVz * nfz;
        lat = worldVx * nrx + worldVz * nrz;

        const latGrip = car.onSand ? 2.6 : 4.1;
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
        car.onSand = absLat > CURB_OUTER_W;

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

        // Visual skid marks on natural corner slip / hard braking & rear sand/tire dust
        if ((car.latSlip > 3.6 || (wantsBrake && Math.abs(fwd) > 8.0)) && !car.onSand) {
          car.skidTimer -= dt;
          if (car.skidTimer <= 0) {
            car.skidTimer = 0.055;
            dropSkidMark(car);
            spawnDust(car.x - nfx * 1.1, car.z - nfz * 1.1, "#cbd5e1", 1);
          }
        }
        if (car.onSand && Math.hypot(car.vx, car.vz) > 4.0) {
          car.dustTimer -= dt;
          if (car.dustTimer <= 0) {
            car.dustTimer = 0.08;
            spawnDust(car.x - nfx * 1.1, car.z - nfz * 1.1, "#eab676", 2);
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
        const sharpTurn = Math.abs(delta) > 0.65;
        const brake = Math.abs(delta) > 1.25 && Math.hypot(car.vx, car.vz) > 17;
        const throttle = sharpTurn ? 0.7 : 1.0;
        const boost = !sharpTurn && Math.abs(delta) < 0.14 && car.nitro > 60;
        return { throttle, steer, brake, boost };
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

        const brake = keys.brake || touchBrake;
        if (brake) throttle = 0;
        const boost = (keys.boost || touchBoost) && !brake;
        return { throttle, steer, brake, boost };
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
        api.endRun(score, `${pName} finished ${ord} in ${raceTime.toFixed(1)}s!`, {
          mapId: currentMap.id,
          mapLabel: currentMap.label,
          timeSec: raceTime,
          completed: true
        });
      }

      function init() {
        destroy();
        const sz = api.getSize();
        w = sz.width || 360;
        h = sz.height || 520;

        particles.length = 0;
        skidPool.length = 0;
        skidCursor = 0;
        sceneryAnim.length = 0;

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
        touchBrake = false;
        touchBoost = false;

        currentMap = resolveMapChoice();
        buildTrackSpline();
        populateKnockProps();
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
          stepCarPhysics(pCar, pIn.throttle, pIn.steer, pIn.brake, pIn.boost, dt);
        }
        for (const car of cars) {
          if (!car.isPlayer && !car.finished) {
            const ai = computeAiInputs(car);
            stepCarPhysics(car, ai.throttle, ai.steer, ai.brake, ai.boost, dt);
          }
        }
        resolveCarCollisions();

        // Check car collisions against smashable trackside props & NPCs -> launch them flying!
        for (const prop of knockProps) {
          if (prop.hit) {
            prop.vy -= 26 * dt;
            prop.x += prop.vx * dt;
            prop.y += prop.vy * dt;
            prop.z += prop.vz * dt;
            prop.rx += prop.vrX * dt;
            prop.ry += prop.vrY * dt;
            prop.rz += prop.vrZ * dt;
            if (prop.y <= 0) {
              prop.y = 0;
              if (prop.vy < -2.4) {
                prop.vy = -prop.vy * 0.45;
              } else {
                prop.vy = 0;
              }
              prop.vx *= Math.exp(-3.6 * dt);
              prop.vz *= Math.exp(-3.6 * dt);
              prop.vrX *= Math.exp(-3.5 * dt);
              prop.vrY *= Math.exp(-3.5 * dt);
              prop.vrZ *= Math.exp(-3.5 * dt);
            }
            if (prop.mesh) {
              prop.mesh.position.set(prop.x, prop.y, prop.z);
              prop.mesh.rotation.set(prop.rx, prop.ry, prop.rz);
            }
            continue;
          }

          for (const c of cars) {
            const dx = prop.x - c.x;
            const dz = prop.z - c.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= CAR_RADIUS + prop.radius) {
              prop.hit = true;
              const spd = Math.hypot(c.vx, c.vz);
              const inv = dist > 0.001 ? 1 / dist : 1;
              const ax = dist > 0.001 ? dx * inv : Math.sin(c.heading);
              const az = dist > 0.001 ? dz * inv : -Math.cos(c.heading);
              prop.vx = c.vx * 1.45 + ax * (8 + Math.random() * 5);
              prop.vz = c.vz * 1.45 + az * (8 + Math.random() * 5);
              prop.vy = 11.5 + Math.min(8, spd * 0.35);
              prop.vrX = (Math.random() - 0.5) * 18;
              prop.vrY = (Math.random() - 0.5) * 16;
              prop.vrZ = (Math.random() - 0.5) * 18;
              spawnDust(prop.x, prop.z, prop.kind === "cactus" ? "#4ade80" : "#fde047", 3);
              if (c.isPlayer) {
                score += 15;
                api.setScore(score);
                playSound("bump");
              }
              break;
            }
          }
        }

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
          // Subtle RC chassis roll on natural corner slip
          c.mesh.rotation.z = c.latSlip > 3.6 ? Math.sin(raceTime * 14) * 0.04 : 0;
          if (c.flameMesh) {
            c.flameMesh.visible = c.isBoosting;
            c.flameMesh.scale.set(1, 0.9 + Math.sin(raceTime * 45) * 0.3, 1);
          }
          if (c.brakeMesh) {
            c.brakeMesh.visible = c.isBraking;
          }
        }

        // Animate cheering grandstand pets & funny trackside animals
        const animClock = phase === "countdown" ? Math.max(0, 2.0 - countdownTimer) : raceTime + 2.0;
        for (const a of sceneryAnim) {
          if (!a.obj) continue;
          const wave = Math.sin(animClock * a.freq + a.phase);
          if (a.mode === "hop") {
            a.obj.position.y = a.baseY + Math.abs(wave) * a.amp;
          } else if (a.mode === "bobRot") {
            a.obj.position.y = a.baseY + Math.abs(wave) * a.amp;
            a.obj.scale.y = 1 + wave * 0.05;
          } else {
            a.obj.rotation.z = wave * 0.08;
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

      function isDesktopPC() {
        if (typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")) {
          return false;
        }
        if (typeof window !== "undefined" && window.matchMedia) {
          try {
            if (window.matchMedia("(pointer: coarse)").matches) return false;
          } catch (e) {
            // Ignore matchMedia error in headless test environments
          }
        }
        return true;
      }

      function getJoystickGeometry() {
        return { cx: Math.max(66, Math.min(82, w * 0.22)), cy: h - 76, r: 50 };
      }

      function getActionButtons() {
        const pc = isDesktopPC();
        const bw = pc ? Math.min(148, Math.max(122, w * 0.36)) : Math.min(116, Math.max(92, w * 0.28));
        return {
          boost: { x: w - bw - 14, y: h - 116, w: bw, h: 46 },
          brake: { x: w - bw - 14, y: h - 62, w: bw, h: 46 }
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

        // Auto-fit track bounds dynamically inside [mx+10 .. mx+mapSize-10]
        const spanX = Math.max(20, mapBounds.maxX - mapBounds.minX);
        const spanZ = Math.max(20, mapBounds.maxZ - mapBounds.minZ);
        const scale = (mapSize - 18) / Math.max(spanX, spanZ);
        const midX = (mapBounds.minX + mapBounds.maxX) * 0.5;
        const midZ = (mapBounds.minZ + mapBounds.maxZ) * 0.5;
        const cx = mx + mapSize * 0.5;
        const cy = my + mapSize * 0.5;
        const toMapX = (wx) => cx + (wx - midX) * scale;
        const toMapY = (wz) => cy + (wz - midZ) * scale;

        if (trackSamples.length > 0) {
          targetCtx.strokeStyle = "#cbd5e1";
          targetCtx.lineWidth = 4.2;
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
        targetCtx.fillStyle = "#d4a373";
        targetCtx.fillRect(0, 0, w, h);
        const spanX = Math.max(20, mapBounds.maxX - mapBounds.minX);
        const spanZ = Math.max(20, mapBounds.maxZ - mapBounds.minZ);
        const sc = Math.min((w - 40) / spanX, (h - 90) / spanZ);
        const midX = (mapBounds.minX + mapBounds.maxX) * 0.5;
        const midZ = (mapBounds.minZ + mapBounds.maxZ) * 0.5;
        const cx = w * 0.5;
        const cy = h * 0.52;
        if (trackSamples.length > 0) {
          targetCtx.strokeStyle = "#262b34";
          targetCtx.lineWidth = 22;
          targetCtx.beginPath();
          for (let i = 0; i < trackSamples.length; i += 2) {
            const s = trackSamples[i];
            const px = cx + (s.x - midX) * sc;
            const py = cy + (s.z - midZ) * sc;
            if (i === 0) targetCtx.moveTo(px, py);
            else targetCtx.lineTo(px, py);
          }
          targetCtx.closePath();
          targetCtx.stroke();
        }
        for (const c of cars) {
          targetCtx.fillStyle = c.color;
          targetCtx.fillRect(cx + (c.x - midX) * sc - 5, cy + (c.z - midZ) * sc - 5, 10, 10);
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
          targetCtx.roundRect(w * 0.5 - 135, h * 0.36 - 24, 270, 124, 16);
          targetCtx.fill();
          targetCtx.strokeStyle = "#38bdf8";
          targetCtx.lineWidth = 2;
          targetCtx.stroke();

          targetCtx.fillStyle = "#38bdf8";
          targetCtx.font = "800 11.5px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          targetCtx.fillText(`${currentMap.icon} ${currentMap.label}`, w * 0.5, h * 0.36 - 5);

          targetCtx.fillStyle = "#fde047";
          targetCtx.font = "900 28px system-ui, sans-serif";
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

        // Bottom-right BOOST + BRAKE Action Pads (key hints in parens ONLY on desktop PC!)
        const pcMode = isDesktopPC();
        const btns = getActionButtons();
        for (const [rect, label, active, col] of [
          [btns.boost, pcMode ? "🔥 BOOST (B)" : "🔥 BOOST", touchBoost || keys.boost, "#0284c7"],
          [btns.brake, pcMode ? "🛑 BRAKE (Space)" : "🛑 BRAKE", touchBrake || keys.brake, "#dc2626"]
        ]) {
          targetCtx.fillStyle = active ? col : "rgba(15, 23, 42, 0.78)";
          targetCtx.beginPath();
          targetCtx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
          targetCtx.fill();
          targetCtx.strokeStyle = active ? "#fde047" : "rgba(148, 163, 184, 0.5)";
          targetCtx.lineWidth = 1.8;
          targetCtx.stroke();
          targetCtx.fillStyle = "#ffffff";
          targetCtx.font = label.length > 10 ? "800 12px system-ui, sans-serif" : "800 13.5px system-ui, sans-serif";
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
        if (key === " ") keys.brake = true;
        if (key === "b" || key === "B" || key === "Shift") keys.boost = true;
      }

      function onKeyUp(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
        if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
        if (key === " ") keys.brake = false;
        if (key === "b" || key === "B" || key === "Shift") keys.boost = false;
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
        if (isInsideRect(px, py, btns.boost)) {
          activePointers.set(id, { mode: "boost" });
          touchBoost = true;
          return;
        }
        if (isInsideRect(px, py, btns.brake)) {
          activePointers.set(id, { mode: "brake" });
          touchBrake = true;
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
        if (info && info.mode === "boost") touchBoost = false;
        if (info && info.mode === "brake") touchBrake = false;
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
        petTexCache.clear();
        sceneryAnim.length = 0;
        knockProps.length = 0;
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
            mapId: currentMap.id,
            lap: p.lap || 1,
            nextGate: p.nextGate || 1,
            x: p.x || 0,
            z: p.z || 0,
            vx: p.vx || 0,
            vz: p.vz || 0,
            heading: p.heading || 0,
            latSlip: p.latSlip || 0,
            nitro: p.nitro || 0,
            isBoosting: Boolean(p.isBoosting),
            isBraking: Boolean(p.isBraking),
            propCount: knockProps.length,
            hitPropCount: knockProps.filter((kp) => kp.hit).length,
            trackSamplesLen: trackSamples.length,
            petId: p.petId || ""
          };
        },
        _physicsDebug: {
          getKnockProps: () => knockProps
        }
      };
    }
  });
})();
