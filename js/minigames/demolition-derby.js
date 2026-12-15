// Demolition Derby 3D (Three.js OBB SAT Collision, Crush Zones & Arena Brawl)
(function () {
  const DEFAULT_PETS = [
    { id: "astro-pup", name: "Astro Pup" },
    { id: "cosmo-cat", name: "Cosmo Cat" },
    { id: "byte-bunny", name: "Byte Bunny" },
    { id: "star-fox", name: "Star Fox" },
    { id: "luna-panda", name: "Luna Panda" },
    { id: "nebula-dino", name: "Nebula Dino" }
  ];

  const DERBY_LIVERIES = [
    { body: "#38bdf8", accent: "#fde047" },
    { body: "#ef4444", accent: "#ffffff" },
    { body: "#22c55e", accent: "#fde047" },
    { body: "#a855f7", accent: "#67e8f9" },
    { body: "#f97316", accent: "#0f172a" }
  ];

  const ARENA_MAPS = [
    {
      id: "thunder-bowl",
      icon: "🏟️",
      label: "Thunder Bowl",
      desc: "Classic banked dirt oval with twin side pillars & jump ramps",
      rx: 58,
      rz: 46,
      floorColor: "#854d0e",
      bankColor: "#a16207",
      pillars: [
        { x: -22, z: -13, r: 2.5 },
        { x: 22, z: 13, r: 2.5 }
      ],
      ramps: [
        { x: -26, z: 2, halfW: 3.8, halfL: 5.0, dirX: 1, dirZ: 0 },
        { x: 26, z: -2, halfW: 3.8, halfL: 5.0, dirX: -1, dirZ: 0 }
      ]
    },
    {
      id: "canyon-cross",
      icon: "🏜️",
      label: "Canyon Cross",
      desc: "Wide desert coliseum with 4 outer pillars & center launch ramp",
      rx: 60,
      rz: 50,
      floorColor: "#9a5b13",
      bankColor: "#b45309",
      pillars: [
        { x: -21, z: -16, r: 2.6 },
        { x: 21, z: -16, r: 2.6 },
        { x: -21, z: 16, r: 2.6 },
        { x: 21, z: 16, r: 2.6 }
      ],
      ramps: [
        { x: 0, z: 0, halfW: 5.0, halfL: 5.2, dirX: 0, dirZ: -1 }
      ]
    },
    {
      id: "reactor-dome",
      icon: "⚡",
      label: "Reactor Dome",
      desc: "Circular steel dome with 3 pylons & radial booster ramps",
      rx: 56,
      rz: 56,
      floorColor: "#475569",
      bankColor: "#334155",
      pillars: [
        { x: 22, z: 0, r: 2.6 },
        { x: -11, z: 19, r: 2.6 },
        { x: -11, z: -19, r: 2.6 }
      ],
      ramps: [
        { x: -18, z: 0, halfW: 3.8, halfL: 4.8, dirX: 1, dirZ: 0 },
        { x: 11, z: -16, halfW: 4.2, halfL: 4.2, dirX: -0.6, dirZ: 0.8 },
        { x: 11, z: 16, halfW: 4.2, halfL: 4.2, dirX: -0.6, dirZ: -0.8 }
      ]
    },
    {
      id: "volcano-crater",
      icon: "🌋",
      label: "Volcano Crater",
      desc: "Wide red-earth basin with 4 basalt columns & opposing ramps",
      rx: 64,
      rz: 52,
      floorColor: "#7c2d12",
      bankColor: "#9a3412",
      pillars: [
        { x: -26, z: -18, r: 2.6 },
        { x: 26, z: -18, r: 2.6 },
        { x: -26, z: 18, r: 2.6 },
        { x: 26, z: 18, r: 2.6 }
      ],
      ramps: [
        { x: -22, z: 0, halfW: 4.0, halfL: 5.2, dirX: 1, dirZ: 0 },
        { x: 22, z: 0, halfW: 4.0, halfL: 5.2, dirX: -1, dirZ: 0 }
      ]
    },
    {
      id: "starport-pit",
      icon: "🛸",
      label: "Starport Pit",
      desc: "Massive circular metallic scrapyard with center stunt jump",
      rx: 62,
      rz: 62,
      floorColor: "#334155",
      bankColor: "#1e293b",
      pillars: [
        { x: -25, z: -22, r: 2.7 },
        { x: 25, z: -22, r: 2.7 },
        { x: -25, z: 22, r: 2.7 },
        { x: 25, z: 22, r: 2.7 }
      ],
      ramps: [
        { x: 0, z: 0, halfW: 5.5, halfL: 5.5, dirX: 0, dirZ: -1 }
      ]
    }
  ];

  const PET_3D_STYLES = {
    "astro-pup": { head: "#f59e0b", ear: "#78350f", nose: "#0f172a", kind: "floppy" },
    "cosmo-cat": { head: "#c084fc", ear: "#9333ea", nose: "#f43f5e", kind: "pointy" },
    "byte-bunny": { head: "#f8fafc", ear: "#f472b6", nose: "#fb7185", kind: "tall" },
    "star-fox": { head: "#fb923c", ear: "#ea580c", nose: "#0f172a", kind: "pointy" },
    "luna-panda": { head: "#f8fafc", ear: "#0f172a", nose: "#0f172a", kind: "round" },
    "nebula-dino": { head: "#4ade80", ear: "#15803d", nose: "#166534", kind: "crest" }
  };

  window.MiniGameLab.registerGame({
    id: "demolition-derby",
    title: "Demolition Derby 3D",
    icon: "🛡️",
    timeMode: "max",
    tagline:
      "Old-school Three.js demolition derby across 5 huge wall-ride arenas! Custom 2D OBB physics, crush zones, Space jump & 3D pet drivers.",
    controlsHint:
      "Mobile: Thumb Stick (Up=Fwd, Down=Rev, L/R=Steer) + Boost/Jump/Rev • Desktop: WASD/Arrows + B Boost + Space Jump",
    scenarios: ARENA_MAPS.map((m) => ({ id: m.id, icon: m.icon, label: m.label, desc: m.desc })),
    create(ctx, api, createOpts) {
      let currentArena = ARENA_MAPS[0];
      let ARENA_RX = currentArena.rx;
      let ARENA_RZ = currentArena.rz;
      let PILLARS = currentArena.pillars;
      let RAMPS = currentArena.ramps;
      const WALL_RAMP_START = 0.66;
      const WALL_BOWL_HEIGHT = 6.2;
      const MAX_SLOPE_SIN = 0.965; // ~74.8 deg steep banked bowl without 90-deg sticky traps
      const WALL_TOP_Y = 8.4;
      const WALL_BOUNCE = 0.35;
      const CAR_HALF_W = 1.1;
      const CAR_HALF_L = 2.05;
      const CAR_MASS = 1.0;
      const CAR_INERTIA = 2.1;

      const BIT_FRONT_BUMPER = 1;
      const BIT_REAR_BUMPER = 2;
      const BIT_LEFT_PANEL = 4;
      const BIT_RIGHT_PANEL = 8;
      const BIT_SPOILER = 16;
      const BIT_WHEEL_FL = 32;
      const BIT_WHEEL_FR = 64;
      const FULL_PARTS_MASK = 127;
      const MAX_DEBRIS = 28;

      const keys = { left: false, right: false, up: false, down: false, jump: false, boost: false };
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

      const cars = [];
      const debrisPool = [];
      const pickups = [];
      const particlePool = [];
      let playerIdx = 0;
      let phase = "brawl"; // "brawl" | "done"
      let score = 0;
      let elapsed = 0;
      let hitCount = 0;
      let koCount = 0;
      let combo = 1;
      let comboTimer = 0;
      let pickupSpawnTimer = 1.5;
      let sfxCooldown = 0;
      let shakeMag = 0;

      // Web Audio synthesized engine hum & noise crunch buffer
      let engineOsc = null;
      let engineGain = null;
      let engineFilter = null;
      let crunchBuffer = null;

      // Mobile virtual thumb circle (camera-relative steer + fwd/rev) + right-hand Boost/Jump/Reverse
      const joy = { active: false, dx: 0, dy: 0, mag: 0 };
      let touchJump = false;
      let touchBoost = false;
      let touchRev = false;

      const camPos = { x: 0, y: 14, z: 32 };
      const camLook = { x: 0, y: 1, z: 0 };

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

      function initAudioEngine() {
        if (!api.sound || typeof api.sound.getAudioContext !== "function") return;
        const audio = api.sound.getAudioContext();
        if (!audio || typeof audio.createOscillator !== "function") return;
        if (engineOsc) return;
        try {
          engineOsc = audio.createOscillator();
          engineFilter = audio.createBiquadFilter();
          engineGain = audio.createGain();
          engineOsc.type = "sawtooth";
          engineOsc.frequency.setValueAtTime(55, audio.currentTime);
          engineFilter.type = "lowpass";
          engineFilter.frequency.setValueAtTime(240, audio.currentTime);
          engineGain.gain.setValueAtTime(0.015, audio.currentTime);
          engineOsc.connect(engineFilter);
          engineFilter.connect(engineGain);
          engineGain.connect(audio.destination);
          engineOsc.start();

          if (!crunchBuffer && typeof audio.createBuffer === "function") {
            const len = Math.floor(audio.sampleRate * 0.24);
            crunchBuffer = audio.createBuffer(1, len, audio.sampleRate);
            const data = crunchBuffer.getChannelData(0);
            for (let i = 0; i < len; i++) {
              data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
            }
          }
        } catch (e) {
          stopAudioEngine();
        }
      }

      function updateAudioEngine(speed, isNitro) {
        if (!engineOsc || !engineGain || !engineFilter) return;
        const muted = api.sound && api.sound.isMuted && api.sound.isMuted();
        const audio = api.sound && api.sound.getAudioContext ? api.sound.getAudioContext() : null;
        if (!audio || muted || phase !== "brawl") {
          engineGain.gain.setTargetAtTime(0, audio ? audio.currentTime : 0, 0.05);
          return;
        }
        const t = audio.currentTime;
        const ratio = Math.min(1.4, speed / 26);
        engineOsc.frequency.setTargetAtTime(52 + ratio * 75 + (isNitro ? 35 : 0), t, 0.06);
        engineFilter.frequency.setTargetAtTime(220 + ratio * 520 + (isNitro ? 360 : 0), t, 0.06);
        engineGain.gain.setTargetAtTime(0.018 + ratio * 0.025, t, 0.06);
      }

      function playCrashCrunch(impactMag) {
        if (sfxCooldown > 0) return;
        sfxCooldown = 0.08;
        const audio = api.sound && api.sound.getAudioContext ? api.sound.getAudioContext() : null;
        if (!audio || !crunchBuffer) {
          playSound("hit");
          return;
        }
        try {
          const t = audio.currentTime;
          const intensity = Math.min(1.0, impactMag / 22);
          const src = audio.createBufferSource();
          src.buffer = crunchBuffer;
          const bp = audio.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(550 + intensity * 650, t);
          const g = audio.createGain();
          g.gain.setValueAtTime(0.09 + intensity * 0.14, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          src.connect(bp);
          bp.connect(g);
          g.connect(audio.destination);
          src.start(t);

          const osc = audio.createOscillator();
          const og = audio.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(115, t);
          osc.frequency.exponentialRampToValueAtTime(36, t + 0.16);
          og.gain.setValueAtTime(0.14 + intensity * 0.14, t);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
          osc.connect(og);
          og.connect(audio.destination);
          osc.start(t);
          osc.stop(t + 0.18);
        } catch (e) {
          playSound("hit");
        }
      }

      function stopAudioEngine() {
        try {
          if (engineOsc) {
            engineOsc.stop();
            engineOsc.disconnect();
          }
          if (engineFilter) engineFilter.disconnect();
          if (engineGain) engineGain.disconnect();
        } catch (e) {
          // Ignore already stopped audio nodes
        }
        engineOsc = null;
        engineFilter = null;
        engineGain = null;
      }

      function createParticleTexture(kind) {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 64;
        const g = c.getContext("2d");
        if (!g) return null;
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
        if (kind === "spark") {
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.4, "#fde047");
          grad.addColorStop(1, "rgba(249,115,22,0)");
        } else if (kind === "fire") {
          grad.addColorStop(0, "#fef08a");
          grad.addColorStop(0.45, "#f97316");
          grad.addColorStop(1, "rgba(220,38,38,0)");
        } else if (kind === "smoke") {
          grad.addColorStop(0, "rgba(71,85,105,0.85)");
          grad.addColorStop(1, "rgba(15,23,42,0)");
        } else {
          grad.addColorStop(0, "rgba(180,83,9,0.75)");
          grad.addColorStop(1, "rgba(120,53,15,0)");
        }
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return trackTex(new window.THREE.CanvasTexture(c));
      }

      function spawnSpriteParticles(kind, x, y, z, count, spread) {
        const sc = spread || 4;
        for (let i = 0; i < count; i++) {
          if (particlePool.length >= 90) {
            const old = particlePool.shift();
            if (old && old.sprite && worldGroup) worldGroup.remove(old.sprite);
          }
          let sprite = null;
          if (worldGroup && window.THREE && sharedMats && sharedMats.particles && sharedMats.particles[kind]) {
            const mat = trackMat(sharedMats.particles[kind].clone());
            sprite = new window.THREE.Sprite(mat);
            sprite.position.set(x, y, z);
            const sz = kind === "smoke" ? 1.5 : kind === "fire" ? 1.25 : 0.7;
            sprite.scale.set(sz, sz, 1);
            worldGroup.add(sprite);
          }
          particlePool.push({
            kind,
            x,
            y,
            z,
            vx: (Math.random() - 0.5) * sc,
            vy: (kind === "smoke" ? 2.4 : 4.2) + Math.random() * 3.5,
            vz: (Math.random() - 0.5) * sc,
            life: kind === "smoke" ? 0.85 : 0.48,
            maxLife: kind === "smoke" ? 0.85 : 0.48,
            sprite
          });
        }
      }

      function playSound(kind) {
        if (!api.sound || sfxCooldown > 0) return;
        if (kind === "hit") {
          api.sound.wrong && api.sound.wrong();
          sfxCooldown = 0.08;
        } else if (kind === "ko") {
          api.sound.unlock && api.sound.unlock();
          sfxCooldown = 0.14;
        } else if (kind === "click") {
          api.sound.click && api.sound.click();
          sfxCooldown = 0.06;
        }
      }

      // Forward is (sin(yaw), -cos(yaw)); Right is (cos(yaw), sin(yaw))
      function getObbAxes(yaw) {
        const s = Math.sin(yaw);
        const c = Math.cos(yaw);
        return {
          fx: s,
          fz: -c,
          rx: c,
          rz: s
        };
      }

      function getObbCorners(car) {
        const ax = getObbAxes(car.yaw);
        const hw = car.halfW;
        const hl = car.halfL;
        return [
          { x: car.x + ax.fx * hl - ax.rx * hw, z: car.z + ax.fz * hl - ax.rz * hw },
          { x: car.x + ax.fx * hl + ax.rx * hw, z: car.z + ax.fz * hl + ax.rz * hw },
          { x: car.x - ax.fx * hl + ax.rx * hw, z: car.z - ax.fz * hl + ax.rz * hw },
          { x: car.x - ax.fx * hl - ax.rx * hw, z: car.z - ax.fz * hl - ax.rz * hw }
        ];
      }

      function testObbVsObb(a, b) {
        const axA = getObbAxes(a.yaw);
        const axB = getObbAxes(b.yaw);
        const dx = b.x - a.x;
        const dz = b.z - a.z;

        const axes = [
          [axA.rx, axA.rz],
          [axA.fx, axA.fz],
          [axB.rx, axB.rz],
          [axB.fx, axB.fz]
        ];

        let minOverlap = Infinity;
        let nx = 0;
        let nz = 0;

        for (let i = 0; i < 4; i++) {
          const ux = axes[i][0];
          const uz = axes[i][1];
          const dist = Math.abs(dx * ux + dz * uz);
          const rA =
            a.halfW * Math.abs(axA.rx * ux + axA.rz * uz) +
            a.halfL * Math.abs(axA.fx * ux + axA.fz * uz);
          const rB =
            b.halfW * Math.abs(axB.rx * ux + axB.rz * uz) +
            b.halfL * Math.abs(axB.fx * ux + axB.fz * uz);
          const overlap = rA + rB - dist;
          if (overlap <= 0) return null;
          if (overlap < minOverlap) {
            minOverlap = overlap;
            const sign = dx * ux + dz * uz >= 0 ? 1 : -1;
            nx = ux * sign;
            nz = uz * sign;
          }
        }

        // Approximate contact point from deepest corner across A & B
        let contactX = (a.x + b.x) * 0.5;
        let contactZ = (a.z + b.z) * 0.5;
        let deepest = -Infinity;
        for (const c of getObbCorners(b)) {
          const d = (a.x - c.x) * nx + (a.z - c.z) * nz;
          if (d > deepest) {
            deepest = d;
            contactX = c.x;
            contactZ = c.z;
          }
        }
        for (const c of getObbCorners(a)) {
          const d = (c.x - b.x) * nx + (c.z - b.z) * nz;
          if (d > deepest) {
            deepest = d;
            contactX = c.x;
            contactZ = c.z;
          }
        }

        return { overlap: minOverlap, nx, nz, contactX, contactZ };
      }

      function resolveObbImpulse(a, b, hit) {
        const nx = hit.nx;
        const nz = hit.nz;

        // Positional separation weighted by inverse mass
        const totalInvMass = a.invMass + b.invMass || 1;
        const corr = hit.overlap / totalInvMass;
        a.x -= nx * corr * a.invMass;
        a.z -= nz * corr * a.invMass;
        b.x += nx * corr * b.invMass;
        b.z += nz * corr * b.invMass;

        const rAx = hit.contactX - a.x;
        const rAz = hit.contactZ - a.z;
        const rBx = hit.contactX - b.x;
        const rBz = hit.contactZ - b.z;

        const vAx = a.vx - a.omega * rAz;
        const vAz = a.vz + a.omega * rAx;
        const vBx = b.vx - b.omega * rBz;
        const vBz = b.vz + b.omega * rBx;

        const rvx = vBx - vAx;
        const rvz = vBz - vAz;
        const relVelN = rvx * nx + rvz * nz;
        if (relVelN > 0) return 0;

        const rACrossN = rAx * nz - rAz * nx;
        const rBCrossN = rBx * nz - rBz * nx;
        const denomN =
          a.invMass +
          b.invMass +
          rACrossN * rACrossN * a.invInertia +
          rBCrossN * rBCrossN * b.invInertia;
        const restitution = 0.42;
        const j = (-(1 + restitution) * relVelN) / (denomN || 1);

        a.vx -= j * nx * a.invMass;
        a.vz -= j * nz * a.invMass;
        a.omega -= j * rACrossN * a.invInertia;

        b.vx += j * nx * b.invMass;
        b.vz += j * nz * b.invMass;
        b.omega += j * rBCrossN * b.invInertia;

        // Tangential Coulomb friction impulse
        const tx = -nz;
        const tz = nx;
        const relVelT = rvx * tx + rvz * tz;
        const rACrossT = rAx * tz - rAz * tx;
        const rBCrossT = rBx * tz - rBz * tx;
        const denomT =
          a.invMass +
          b.invMass +
          rACrossT * rACrossT * a.invInertia +
          rBCrossT * rBCrossT * b.invInertia;
        let jt = -relVelT / (denomT || 1);
        const mu = 0.32;
        jt = Math.max(-j * mu, Math.min(j * mu, jt));

        a.vx -= jt * tx * a.invMass;
        a.vz -= jt * tz * a.invMass;
        a.omega -= jt * rACrossT * a.invInertia;

        b.vx += jt * tx * b.invMass;
        b.vz += jt * tz * b.invMass;
        b.omega += jt * rBCrossT * b.invInertia;

        // Trigger lightweight rollover pop on very hard lateral T-bones!
        const impactMag = Math.abs(relVelN);
        if (impactMag > 14.5) {
          const axA = getObbAxes(a.yaw);
          const axB = getObbAxes(b.yaw);
          if (Math.abs(axA.rx * nx + axA.rz * nz) > 0.6) {
            a.vy = Math.max(a.vy, Math.min(7.5, impactMag * 0.3));
            a.vRoll += (axA.rx * nx + axA.rz * nz) * -4.2;
          }
          if (Math.abs(axB.rx * nx + axB.rz * nz) > 0.6) {
            b.vy = Math.max(b.vy, Math.min(7.5, impactMag * 0.3));
            b.vRoll += (axB.rx * nx + axB.rz * nz) * 4.2;
          }
        }
        return impactMag;
      }

      function createDirtTexture() {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 256;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = "#78350f";
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = "#92400e";
        for (let i = 0; i < 160; i++) {
          g.fillRect((i * 53) % 250, (i * 97) % 250, 6, 4);
        }
        g.strokeStyle = "rgba(41, 18, 6, 0.35)";
        g.lineWidth = 8;
        g.beginPath();
        g.arc(128, 128, 86, 0, Math.PI * 2);
        g.stroke();
        const tex = new window.THREE.CanvasTexture(c);
        const rep = window.THREE.RepeatWrapping || 1000;
        tex.wrapS = rep;
        tex.wrapT = rep;
        return trackTex(tex);
      }

      function createPetDriverTexture(petId, accentColor) {
        if (typeof document === "undefined" || !window.THREE) return null;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d");
        if (!g) return null;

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

      function deformZoneVertices(restArr, outArr, zoneName, bucket) {
        if (!restArr || !outArr || bucket <= 0) return;
        const factor = Math.min(1.0, bucket / 10);
        for (let i = 0; i < restArr.length; i += 3) {
          const rx = restArr[i];
          const ry = restArr[i + 1];
          const rz = restArr[i + 2];
          const wrinkle = 0.58 + 0.42 * Math.sin(rx * 6.8 + ry * 9.2 + rz * 7.4);
          const dent = factor * 0.34 * wrinkle;
          let ox = rx;
          let oy = ry;
          let oz = rz;
          if (zoneName === "front" && rz <= 0.1) {
            oz += dent * (1.0 - Math.min(1, Math.abs(rz + 0.65)));
            oy += dent * 0.25;
          } else if (zoneName === "rear" && rz >= -0.1) {
            oz -= dent * (1.0 - Math.min(1, Math.abs(rz - 0.65)));
            oy += dent * 0.22;
          } else if (zoneName === "left" && rx <= 0.05) {
            ox += dent * 0.65;
            oy += dent * 0.18;
          } else if (zoneName === "right" && rx >= -0.05) {
            ox -= dent * 0.65;
            oy += dent * 0.18;
          }
          outArr[i] = ox;
          outArr[i + 1] = oy;
          outArr[i + 2] = oz;
        }
      }

      function ejectDebrisPiece(car, partKey, pushX, pushZ) {
        if (!worldGroup || !window.THREE) return;
        const src = car.subParts && car.subParts[partKey];
        if (!src) return;
        if (debrisPool.length >= MAX_DEBRIS) {
          const oldest = debrisPool.shift();
          if (oldest && oldest.mesh && worldGroup) worldGroup.remove(oldest.mesh);
        }
        const clone = src.clone();
        clone.visible = true;
        clone.position.set(
          car.x + (Math.random() - 0.5) * 1.4,
          Math.max(0.6, car.y + 0.9),
          car.z + (Math.random() - 0.5) * 1.4
        );
        worldGroup.add(clone);
        debrisPool.push({
          mesh: clone,
          x: clone.position.x,
          y: clone.position.y,
          z: clone.position.z,
          vx: (pushX || 0) * 0.55 + (Math.random() - 0.5) * 10,
          vy: 5.5 + Math.random() * 6.5,
          vz: (pushZ || 0) * 0.55 + (Math.random() - 0.5) * 10,
          vrX: (Math.random() - 0.5) * 10,
          vrY: (Math.random() - 0.5) * 10,
          vrZ: (Math.random() - 0.5) * 10,
          ttl: 3.4
        });
      }

      function applyZoneImpact(car, contactX, contactZ, impactMag, pushX, pushZ, damageMult, attacker) {
        if (!car || impactMag < 2.2) return;
        if (attacker && attacker !== car) car.lastAttacker = attacker;
        const dx = contactX - car.x;
        const dz = contactZ - car.z;
        const ax = getObbAxes(car.yaw);
        const fwdDot = dx * ax.fx + dz * ax.fz;
        const rightDot = dx * ax.rx + dz * ax.rz;

        let zoneName = "front";
        if (Math.abs(fwdDot) * 0.65 >= Math.abs(rightDot)) {
          zoneName = fwdDot >= 0 ? "front" : "rear";
        } else {
          zoneName = rightDot >= 0 ? "right" : "left";
        }

        const rawDmg = Math.min(14, impactMag * 0.42) * (damageMult || 1.0);
        // Heavy reinforced steel nose bullbar absorbs over half of head-on impact shock
        const zoneFactor = zoneName === "front" ? 0.45 : 1.0;
        const finalDmg = rawDmg * zoneFactor;
        car.armor = Math.max(0, car.armor - finalDmg);
        car.zones[zoneName] += rawDmg;

        // Suspension hit shock
        car.vSuspBounce -= Math.min(5.0, impactMag * 0.25);
        car.vPitch += (zoneName === "front" ? 1 : -1) * Math.min(3.5, impactMag * 0.2);

        // Quantized 10% step vertex crumple + panel charring (keeps visible damage lively on longer brawls)
        const nextBucket = Math.min(10, Math.floor((car.zones[zoneName] / 24) * 10));
        if (nextBucket > car.quantized[zoneName]) {
          car.quantized[zoneName] = nextBucket;
          const panel = car.crushPanels && car.crushPanels[zoneName];
          if (panel && panel.posAttr && panel.restPos) {
            deformZoneVertices(panel.restPos, panel.posAttr.array, zoneName, nextBucket);
            panel.posAttr.needsUpdate = true;
            if (panel.geo && panel.geo.computeVertexNormals) panel.geo.computeVertexNormals();
            if (panel.mat && window.THREE) {
              const base = new window.THREE.Color(car.livery.body);
              const charred = new window.THREE.Color("#1e293b");
              panel.mat.color.copy(base).lerp(charred, Math.min(0.8, nextBucket * 0.075));
              panel.mat.roughness = Math.min(0.95, 0.42 + nextBucket * 0.05);
            }
          }
        }

        // Bitmask detachable sub-parts on heavy zone trauma
        const zVal = car.zones[zoneName];
        const checks = [
          [BIT_FRONT_BUMPER, "frontBumper", zoneName === "front" && zVal >= 10],
          [BIT_WHEEL_FL, "wheelFL", zoneName === "front" && zVal >= 22],
          [BIT_REAR_BUMPER, "rearBumper", zoneName === "rear" && zVal >= 10],
          [BIT_SPOILER, "spoiler", zoneName === "rear" && zVal >= 18],
          [BIT_LEFT_PANEL, "leftPanel", zoneName === "left" && zVal >= 12],
          [BIT_RIGHT_PANEL, "rightPanel", zoneName === "right" && zVal >= 12],
          [BIT_WHEEL_FR, "wheelFR", zoneName === "right" && zVal >= 22]
        ];
        for (const [bit, key, shouldDetach] of checks) {
          if (shouldDetach && (car.attachedMask & bit) !== 0) {
            car.attachedMask &= ~bit;
            if (car.subParts && car.subParts[key]) {
              car.subParts[key].visible = false;
            }
            ejectDebrisPiece(car, key, pushX, pushZ);
          }
        }

        // Break & turn off front headlights individually/jointly when the nose takes damage
        if (zoneName === "front" && car.headlightsState) {
          if (zVal >= 8 && rightDot <= 0.2) breakHeadlight(car, 0);
          if (zVal >= 8 && rightDot >= -0.2) breakHeadlight(car, 1);
          if (zVal >= 14) {
            breakHeadlight(car, 0);
            breakHeadlight(car, 1);
          }
        }
        if (zoneName === "rear" && zVal >= 14 && car.tailBar && sharedMats) {
          car.tailBar.material = sharedMats.tire;
        }

        if (car.armor <= 0 && !car.wrecked) {
          car.wrecked = true;
          car.armor = 0;
          breakHeadlight(car, 0);
          breakHeadlight(car, 1);
          if (car.tailBar && sharedMats) car.tailBar.material = sharedMats.tire;
          spawnSpriteParticles("fire", car.x, 1.0, car.z, 12, 9);
          spawnSpriteParticles("smoke", car.x, 1.4, car.z, 8, 7);
          if (car.lastAttacker && car.lastAttacker.isPlayer) {
            koCount++;
            comboTimer = 4.5;
            const koPts = 250 * combo;
            combo = Math.min(4, combo + 1);
            score += koPts;
            api.setScore(score);
            car.lastAttacker.nitro = Math.min(100, car.lastAttacker.nitro + 30);
            car.lastAttacker.armor = Math.min(100, car.lastAttacker.armor + 18);
            playSound("ko");
          }
          checkEndOfDerby();
        }
      }

      function checkEndOfDerby() {
        if (phase === "done") return;
        const p = cars[playerIdx];
        if (!p) return;
        if (p.wrecked) {
          phase = "done";
          stopAudioEngine();
          api.endRun(score, `Wrecked after ${hitCount} hits & ${koCount} KOs in ${elapsed.toFixed(1)}s!`, {
            mapId: currentArena.id,
            mapLabel: currentArena.label,
            timeSec: elapsed,
            completed: false
          });
          return;
        }
        const aliveBots = cars.filter((c) => !c.isPlayer && !c.wrecked).length;
        if (aliveBots === 0) {
          phase = "done";
          score += 500;
          api.setScore(score);
          playSound("ko");
          stopAudioEngine();
          api.endRun(score, `${p.petName} is Last Pet Standing! 1st 🏆 (${koCount} KOs in ${elapsed.toFixed(1)}s)`, {
            mapId: currentArena.id,
            mapLabel: currentArena.label,
            timeSec: elapsed,
            completed: true
          });
        }
      }

      function build3dPetDriver(petId, livery) {
        const THREE = window.THREE;
        const st = PET_3D_STYLES[petId] || {
          head: livery.accent || "#f59e0b",
          ear: livery.body || "#38bdf8",
          nose: "#0f172a",
          kind: "round"
        };
        const grp = new THREE.Group();
        const headMat = trackMat(new THREE.MeshStandardMaterial({ color: st.head, roughness: 0.45 }));
        const earMat = trackMat(new THREE.MeshStandardMaterial({ color: st.ear, roughness: 0.5 }));

        // Torso / Racing Suit shoulders
        const suit = new THREE.Mesh(sharedGeos.unitBox, sharedMats.steel);
        suit.scale.set(0.68, 0.44, 0.5);
        suit.position.set(0, 0.92, 0.16);
        grp.add(suit);

        // True 3D sculpted head oriented firmly forward (-Z)!
        const head = new THREE.Mesh(sharedGeos.petHead, headMat);
        head.position.set(0, 1.38, 0.12);
        grp.add(head);

        // Forward-facing dark visor goggles + nose snout (only on front -Z side!)
        const goggles = new THREE.Mesh(sharedGeos.unitBox, sharedMats.visor);
        goggles.scale.set(0.66, 0.22, 0.2);
        goggles.position.set(0, 1.44, -0.25);
        grp.add(goggles);

        const snout = new THREE.Mesh(sharedGeos.unitBox, earMat);
        snout.scale.set(0.28, 0.18, 0.22);
        snout.position.set(0, 1.28, -0.34);
        grp.add(snout);

        const nose = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tire);
        nose.scale.set(0.14, 0.1, 0.1);
        nose.position.set(0, 1.33, -0.45);
        grp.add(nose);

        // Species 3D ears/crest on top/back so orientation is crystal clear
        if (st.kind === "tall") {
          for (const ex of [-0.2, 0.2]) {
            const ear = new THREE.Mesh(sharedGeos.unitBox, earMat);
            ear.scale.set(0.16, 0.52, 0.16);
            ear.position.set(ex, 1.88, 0.16);
            grp.add(ear);
          }
        } else if (st.kind === "pointy") {
          for (const ex of [-0.26, 0.26]) {
            const ear = new THREE.Mesh(sharedGeos.earCone, earMat);
            ear.position.set(ex, 1.78, 0.14);
            ear.rotation.z = ex < 0 ? 0.25 : -0.25;
            grp.add(ear);
          }
        } else if (st.kind === "floppy") {
          for (const ex of [-0.42, 0.42]) {
            const ear = new THREE.Mesh(sharedGeos.unitBox, earMat);
            ear.scale.set(0.14, 0.42, 0.28);
            ear.position.set(ex, 1.32, 0.16);
            ear.rotation.z = ex < 0 ? 0.2 : -0.2;
            grp.add(ear);
          }
        } else if (st.kind === "crest") {
          for (const cz of [-0.02, 0.22, 0.42]) {
            const fin = new THREE.Mesh(sharedGeos.earCone, earMat);
            fin.scale.set(0.7, 0.75, 0.9);
            fin.position.set(0, 1.78, cz);
            grp.add(fin);
          }
        } else {
          for (const ex of [-0.32, 0.32]) {
            const ear = new THREE.Mesh(sharedGeos.petHead, earMat);
            ear.scale.set(0.36, 0.36, 0.25);
            ear.position.set(ex, 1.72, 0.14);
            grp.add(ear);
          }
        }
        return grp;
      }

      function buildDerbyCarMesh(livery, petId) {
        if (!window.THREE || !sharedGeos) {
          return {
            root: null,
            chassisGroup: null,
            sprung: null,
            driver: null,
            flame: null,
            tailBar: null,
            headlightMeshes: [],
            crushPanels: null,
            subParts: null
          };
        }
        const THREE = window.THREE;
        const root = new THREE.Group();
        // chassisGroup carries BOTH wheels AND sprung body so slope banking & barrel rolls keep wheels glued!
        const chassisGroup = new THREE.Group();
        chassisGroup.rotation.order = "XZY";
        const sprung = new THREE.Group();
        root.add(chassisGroup);
        chassisGroup.add(sprung);

        const trimMat = trackMat(
          new THREE.MeshStandardMaterial({ color: livery.accent, roughness: 0.38, metalness: 0.35 })
        );

        // Reinforced inner steel frame
        const chassis = new THREE.Mesh(sharedGeos.unitBox, sharedMats.steel);
        chassis.scale.set(1.92, 0.34, 3.6);
        chassis.position.y = 0.42;
        sprung.add(chassis);

        // Subdivided Crush Panels (front, rear, left, right) with independent cloned vertices & rest snapshots
        function makePanel(baseGeo, px, py, pz) {
          const geo = trackGeo(baseGeo.clone());
          const mat = trackMat(
            new THREE.MeshStandardMaterial({ color: livery.body, roughness: 0.42, metalness: 0.25 })
          );
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(px, py, pz);
          sprung.add(mesh);
          const posAttr = geo.attributes && geo.attributes.position ? geo.attributes.position : null;
          const restPos = posAttr ? new Float32Array(posAttr.array) : null;
          return { mesh, geo, mat, posAttr, restPos };
        }

        const crushPanels = {
          front: makePanel(sharedGeos.panelEnd, 0, 0.72, -1.2),
          rear: makePanel(sharedGeos.panelEnd, 0, 0.72, 1.2),
          left: makePanel(sharedGeos.panelSide, -0.94, 0.74, 0),
          right: makePanel(sharedGeos.panelSide, 0.94, 0.74, 0)
        };

        // --- FRONT (-Z) VISUAL CUES: Sloped Windshield + Supercharger Blower Scoop + Twin Glowing Headlights + Bullbar ---
        const windshield = new THREE.Mesh(sharedGeos.unitBox, sharedMats.windshield);
        windshield.scale.set(1.56, 0.44, 0.14);
        windshield.position.set(0, 1.14, -0.56);
        windshield.rotation.x = 0.52;
        sprung.add(windshield);

        const blower = new THREE.Mesh(sharedGeos.unitBox, sharedMats.chrome);
        blower.scale.set(0.62, 0.28, 0.78);
        blower.position.set(0, 1.06, -1.25);
        sprung.add(blower);
        const intake = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tailRed);
        intake.scale.set(0.46, 0.12, 0.1);
        intake.position.set(0, 1.1, -1.66);
        sprung.add(intake);

        const headlightMeshes = [];
        for (const hx of [-0.68, 0.68]) {
          const hl = new THREE.Mesh(sharedGeos.unitBox, sharedMats.headlight);
          hl.scale.set(0.36, 0.22, 0.14);
          hl.position.set(hx, 0.78, -1.88);
          sprung.add(hl);

          const beam = new THREE.Mesh(sharedGeos.headBeam, sharedMats.headBeam);
          beam.rotation.x = Math.PI * 0.5;
          beam.position.set(hx, 0.44, -3.55);
          sprung.add(beam);
          headlightMeshes.push({ lamp: hl, beam });
        }

        // Heavy reinforced Front Bullbar bumper
        const frontBumper = new THREE.Mesh(sharedGeos.unitBox, trimMat);
        frontBumper.scale.set(2.22, 0.38, 0.34);
        frontBumper.position.set(0, 0.54, -2.04);
        sprung.add(frontBumper);

        // --- REAR (+Z) VISUAL CUES: Bright Red Taillight Bar + Twin Chrome Exhausts + Elevated Rear Wing ---
        const rearBumper = new THREE.Mesh(sharedGeos.unitBox, trimMat);
        rearBumper.scale.set(2.14, 0.32, 0.28);
        rearBumper.position.set(0, 0.52, 2.02);
        sprung.add(rearBumper);

        const tailBar = new THREE.Mesh(sharedGeos.unitBox, sharedMats.tailRed);
        tailBar.scale.set(1.78, 0.22, 0.14);
        tailBar.position.set(0, 0.8, 1.88);
        sprung.add(tailBar);

        for (const ex of [-0.52, 0.52]) {
          const pipe = new THREE.Mesh(sharedGeos.exhaustPipe, sharedMats.chrome);
          pipe.rotation.x = Math.PI * 0.5;
          pipe.position.set(ex, 0.42, 2.12);
          sprung.add(pipe);
        }

        const spoiler = new THREE.Mesh(sharedGeos.unitBox, trimMat);
        spoiler.scale.set(1.96, 0.16, 0.52);
        spoiler.position.set(0, 1.32, 1.72);
        sprung.add(spoiler);
        for (const sx of [-0.66, 0.66]) {
          const strut = new THREE.Mesh(sharedGeos.unitBox, sharedMats.steel);
          strut.scale.set(0.12, 0.34, 0.22);
          strut.position.set(sx, 1.12, 1.72);
          sprung.add(strut);
        }

        // Open roll cage hoops + roof rails around 3D pet driver
        for (const rz of [-0.35, 0.58]) {
          const hoop = new THREE.Mesh(sharedGeos.cageHoop, sharedMats.steel);
          hoop.position.set(0, 1.0, rz);
          sprung.add(hoop);
        }
        for (const rx of [-0.72, 0.72]) {
          const bar = new THREE.Mesh(sharedGeos.unitBox, sharedMats.steel);
          bar.scale.set(0.12, 0.12, 0.96);
          bar.position.set(rx, 1.68, 0.12);
          sprung.add(bar);
        }

        // Grounded wheels anchored inside chassisGroup (so slope tilt & rollovers keep all 4 wheels attached!)
        function makeWheel(wx, wy, wz) {
          const wMesh = new THREE.Mesh(sharedGeos.wheel, sharedMats.tire);
          wMesh.rotation.z = Math.PI * 0.5;
          wMesh.position.set(wx, wy, wz);
          chassisGroup.add(wMesh);
          return wMesh;
        }
        const wheelFL = makeWheel(-1.08, 0.42, -1.3);
        const wheelFR = makeWheel(1.08, 0.42, -1.3);
        makeWheel(-1.08, 0.42, 1.3);
        makeWheel(1.08, 0.42, 1.3);

        // 3D Pet Driver seated upright facing FORWARD (-Z) — never camera-billboarded!
        const driver = build3dPetDriver(petId, livery);
        sprung.add(driver);

        const flame = new THREE.Mesh(sharedGeos.flameCone, sharedMats.flame);
        flame.rotation.x = Math.PI * 0.5;
        flame.position.set(0, 0.5, 2.55);
        flame.visible = false;
        sprung.add(flame);

        return {
          root,
          chassisGroup,
          sprung,
          driver,
          flame,
          tailBar,
          headlightMeshes,
          crushPanels,
          subParts: {
            frontBumper,
            rearBumper,
            leftPanel: crushPanels.left.mesh,
            rightPanel: crushPanels.right.mesh,
            spoiler,
            wheelFL,
            wheelFR
          }
        };
      }

      function breakHeadlight(car, idx) {
        if (!car || !car.headlightsState || !car.headlightsState[idx]) return;
        car.headlightsState[idx] = false;
        const hl = car.headlightMeshes && car.headlightMeshes[idx];
        if (hl) {
          if (hl.beam) hl.beam.visible = false;
          if (hl.lamp && sharedMats && sharedMats.tire) {
            hl.lamp.material = sharedMats.tire;
          }
        }
      }

      function getBowlElevation(x, z) {
        const effRx = Math.max(10, ARENA_RX - CAR_HALF_W);
        const effRz = Math.max(10, ARENA_RZ - CAR_HALF_W);
        const u = x / effRx;
        const v = z / effRz;
        const rNorm = Math.hypot(u, v);
        if (rNorm <= WALL_RAMP_START) {
          return { y: 0, slope: 0, slopeAng: 0, nx: 0, nz: 0, rNorm };
        }
        // Smooth circular-arc quarter-pipe banking from 0° flat up to ~75° steep wall (never overhangs or pins cars!)
        const t = Math.max(0, Math.min(1.0, (rNorm - WALL_RAMP_START) / (1.0 - WALL_RAMP_START)));
        const slopeAng = Math.asin(t * MAX_SLOPE_SIN);
        const y = WALL_BOWL_HEIGHT * (1 - Math.cos(slopeAng));
        const slope = Math.sin(slopeAng) * 20;
        const gx = u / effRx;
        const gz = v / effRz;
        const gm = Math.hypot(gx, gz) || 1;
        return { y, slope, slopeAng, nx: gx / gm, nz: gz / gm, rNorm };
      }

      function buildBowlMeshGeometry(rx, rz) {
        const THREE = window.THREE;
        const segs = 48;
        const curveRings = 12;
        const maxTheta = Math.asin(MAX_SLOPE_SIN);
        const totalRings = curveRings + 1;
        const positions = [];
        const uvs = [];
        const indices = [];

        for (let r = 0; r <= totalRings; r++) {
          let frac = 1.0;
          let yPos = WALL_TOP_Y;
          if (r <= curveRings) {
            const theta = (r / curveRings) * maxTheta;
            frac = WALL_RAMP_START + (1.0 - WALL_RAMP_START) * (Math.sin(theta) / MAX_SLOPE_SIN);
            yPos = WALL_BOWL_HEIGHT * (1 - Math.cos(theta));
          }
          for (let s = 0; s <= segs; s++) {
            const ang = (s / segs) * Math.PI * 2;
            positions.push(Math.cos(ang) * rx * frac, yPos, Math.sin(ang) * rz * frac);
            uvs.push(s / segs, r / totalRings);
          }
        }
        const stride = segs + 1;
        for (let r = 0; r < totalRings; r++) {
          for (let s = 0; s < segs; s++) {
            const a = r * stride + s;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }
        const geo = trackGeo(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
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
        scene.background = new THREE.Color("#0f172a");
        scene.fog = new THREE.FogExp2("#0f172a", 0.0055);

        camera = new THREE.PerspectiveCamera(56, Math.max(0.4, w / Math.max(1, h)), 0.5, 220);
        camera.position.set(camPos.x, camPos.y, camPos.z);

        const hemi = new THREE.HemisphereLight("#fef3c7", "#1e293b", 1.1);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight("#fff7ed", 1.25);
        sun.position.set(28, 52, 24);
        scene.add(sun);

        sharedGeos = {
          unitBox: trackGeo(new THREE.BoxGeometry(1, 1, 1)),
          panelEnd: trackGeo(new THREE.BoxGeometry(2.04, 0.54, 1.32, 5, 2, 3)),
          panelSide: trackGeo(new THREE.BoxGeometry(0.28, 0.5, 2.15, 2, 2, 5)),
          wheel: trackGeo(new THREE.CylinderGeometry(0.44, 0.44, 0.36, 12)),
          pillar: trackGeo(new THREE.CylinderGeometry(2.5, 2.5, 3.6, 16)),
          cageHoop: trackGeo(new THREE.TorusGeometry(0.72, 0.06, 8, 14, Math.PI)),
          flameCone: trackGeo(new THREE.ConeGeometry(0.38, 1.35, 8)),
          headBeam: trackGeo(new THREE.ConeGeometry(0.75, 2.9, 10)),
          exhaustPipe: trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 8)),
          petHead: trackGeo(new THREE.SphereGeometry(0.42, 14, 10)),
          earCone: trackGeo(new THREE.ConeGeometry(0.16, 0.42, 8)),
          pickupRing: trackGeo(new THREE.TorusGeometry(0.95, 0.18, 8, 18)),
          plane: trackGeo(new THREE.PlaneGeometry(1, 1)),
          bowlRibbon: buildBowlMeshGeometry(ARENA_RX, ARENA_RZ)
        };

        sharedMats = {
          dirt: trackMat(new THREE.MeshLambertMaterial({ map: createDirtTexture(), color: currentArena.floorColor || "#ffffff" })),
          bowl: trackMat(new THREE.MeshLambertMaterial({ color: currentArena.bankColor || "#a16207", side: THREE.DoubleSide })),
          tire: trackMat(new THREE.MeshLambertMaterial({ color: "#0f172a" })),
          steel: trackMat(new THREE.MeshStandardMaterial({ color: "#64748b", metalness: 0.6, roughness: 0.35 })),
          chrome: trackMat(new THREE.MeshStandardMaterial({ color: "#e2e8f0", metalness: 0.85, roughness: 0.18 })),
          visor: trackMat(new THREE.MeshStandardMaterial({ color: "#0284c7", metalness: 0.75, roughness: 0.15 })),
          windshield: trackMat(new THREE.MeshStandardMaterial({ color: "#38bdf8", transparent: true, opacity: 0.55, roughness: 0.1 })),
          headlight: trackMat(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
          headBeam: trackMat(new THREE.MeshBasicMaterial({ color: "#fef9c3", transparent: true, opacity: 0.2 })),
          tailRed: trackMat(new THREE.MeshBasicMaterial({ color: "#ef4444" })),
          wall: trackMat(new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.7 })),
          neonWall: trackMat(new THREE.MeshBasicMaterial({ color: "#f97316" })),
          ramp: trackMat(new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.8 })),
          flame: trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8" })),
          pickupRepair: trackMat(new THREE.MeshBasicMaterial({ color: "#4ade80" })),
          pickupNitro: trackMat(new THREE.MeshBasicMaterial({ color: "#22d3ee" })),
          particles: {
            spark: trackMat(new THREE.SpriteMaterial({ map: createParticleTexture("spark"), transparent: true })),
            fire: trackMat(new THREE.SpriteMaterial({ map: createParticleTexture("fire"), transparent: true })),
            smoke: trackMat(new THREE.SpriteMaterial({ map: createParticleTexture("smoke"), transparent: true })),
            dust: trackMat(new THREE.SpriteMaterial({ map: createParticleTexture("dust"), transparent: true }))
          }
        };

        worldGroup = new THREE.Group();
        scene.add(worldGroup);

        // Giant Stadium Floor + Smooth Gradually-Sloped Banked Bowl Apron
        const floor = new THREE.Mesh(sharedGeos.plane, sharedMats.dirt);
        floor.rotation.x = -Math.PI * 0.5;
        floor.scale.set(ARENA_RX * 2.25, ARENA_RZ * 2.25, 1);
        floor.position.y = -0.02;
        worldGroup.add(floor);

        const bowlMesh = new THREE.Mesh(sharedGeos.bowlRibbon, sharedMats.bowl);
        worldGroup.add(bowlMesh);

        // Top glowing safety lip at the top edge of the vertical wall (y = WALL_TOP_Y)
        const wallCount = 48;
        for (let i = 0; i < wallCount; i++) {
          const ang = (i / wallCount) * Math.PI * 2;
          const wx = Math.cos(ang) * ARENA_RX;
          const wz = Math.sin(ang) * ARENA_RZ;
          const nextAng = ((i + 1) / wallCount) * Math.PI * 2;
          const nx = Math.cos(nextAng) * ARENA_RX;
          const nz = Math.sin(nextAng) * ARENA_RZ;
          const segLen = Math.hypot(nx - wx, nz - wz) + 0.5;
          const yaw = Math.atan2(nx - wx, nz - wz);

          const strip = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonWall);
          strip.scale.set(1.28, 0.5, segLen);
          strip.position.set((wx + nx) * 0.5, WALL_TOP_Y, (wz + nz) * 0.5);
          strip.rotation.y = yaw;
          worldGroup.add(strip);
        }

        // Steel Crush Pillars (always clear of player spawn runway)
        for (const p of PILLARS) {
          const m = new THREE.Mesh(sharedGeos.pillar, sharedMats.steel);
          m.position.set(p.x, 1.8, p.z);
          worldGroup.add(m);
          const cap = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonWall);
          cap.scale.set(2.9, 0.35, 2.9);
          cap.position.set(p.x, 3.7, p.z);
          worldGroup.add(cap);
        }

        // Arena Launch Ramps with glowing orange crest
        for (const r of RAMPS) {
          const m = new THREE.Mesh(sharedGeos.unitBox, sharedMats.ramp);
          m.scale.set(r.halfW * 2, 0.6, r.halfL * 2);
          m.position.set(r.x, 0.9, r.z);
          m.rotation.z = -(r.dirX || 0) * 0.24;
          m.rotation.x = (r.dirZ || 0) * 0.24;
          worldGroup.add(m);

          const crest = new THREE.Mesh(sharedGeos.unitBox, sharedMats.neonWall);
          crest.scale.set(r.halfW * 2, 0.16, 0.45);
          crest.position.set(r.x, 1.25, r.z);
          worldGroup.add(crest);
        }
      }

      function resolveRoster() {
        const eq = api.getEquipped ? api.getEquipped() || {} : {};
        const rewards = window.GAME_REWARDS || {};
        const petList =
          Array.isArray(rewards.pets) && rewards.pets.length >= 5
            ? rewards.pets
            : DEFAULT_PETS;
        const playerPetId = eq.petId || petList[0].id;
        const playerPet = petList.find((p) => p.id === playerPetId) || petList[0];
        const rivals = petList.filter((p) => p.id !== playerPet.id).slice(0, 4);

        const paints = Array.isArray(rewards.shipPaints) ? rewards.shipPaints : [];
        const paint = paints.find((p) => p.id === eq.shipPaintId);
        const playerLivery = {
          body: (paint && paint.primary) || DERBY_LIVERIES[0].body,
          accent: (paint && paint.accent) || DERBY_LIVERIES[0].accent
        };

        const spawnZ = Math.round(ARENA_RZ * 0.62);
        const bx = Math.round(ARENA_RX * 0.56);
        const bz = Math.round(ARENA_RZ * 0.48);
        return [
          { isPlayer: true, pet: playerPet, livery: playerLivery, x: 0, z: spawnZ, yaw: 0 },
          { isPlayer: false, pet: rivals[0], livery: DERBY_LIVERIES[1], x: -bx, z: -bz, yaw: Math.PI * 0.74 },
          { isPlayer: false, pet: rivals[1], livery: DERBY_LIVERIES[2], x: bx, z: -bz, yaw: -Math.PI * 0.74 },
          { isPlayer: false, pet: rivals[2], livery: DERBY_LIVERIES[3], x: -bx, z: Math.round(bz * 0.5), yaw: Math.PI * 0.32 },
          { isPlayer: false, pet: rivals[3], livery: DERBY_LIVERIES[4], x: bx, z: Math.round(bz * 0.5), yaw: -Math.PI * 0.32 }
        ];
      }

      function spawnCars() {
        cars.length = 0;
        const roster = resolveRoster();
        playerIdx = 0;

        for (let i = 0; i < roster.length; i++) {
          const r = roster[i];
          const vis = buildDerbyCarMesh(r.livery, r.pet.id);
          if (vis.root && worldGroup) worldGroup.add(vis.root);

          cars.push({
            id: i,
            isPlayer: r.isPlayer,
            petId: r.pet.id,
            petName: r.pet.name,
            livery: r.livery,
            x: r.x,
            y: 0,
            z: r.z,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: r.yaw,
            omega: 0,
            roll: 0,
            vRoll: 0,
            pitch: 0,
            halfW: CAR_HALF_W,
            halfL: CAR_HALF_L,
            invMass: 1 / CAR_MASS,
            invInertia: 1 / CAR_INERTIA,
            armor: 100,
            nitro: 100,
            wrecked: false,
            isBoosting: false,
            lastAttacker: null,
            aiState: "hunt",
            aiTargetId: null,
            aiAvoidId: null,
            aiAvoidTimer: 0,
            aiAnchorX: r.x,
            aiAnchorZ: r.z,
            aiAnchorTimer: 0,
            aiStuckTimer: 0,
            aiReverseTimer: 0,
            aiReverseSteer: i % 2 === 0 ? 1 : -1,
            onWall: false,
            hitCooldown: 0,
            smokeTimer: 0,
            dustTimer: 0,
            rampCooldown: 0,
            jumpCooldown: 0,
            attachedMask: FULL_PARTS_MASK,
            zones: { front: 0, rear: 0, left: 0, right: 0 },
            quantized: { front: 0, rear: 0, left: 0, right: 0 },
            suspPitch: 0,
            vPitch: 0,
            suspRoll: 0,
            vSuspRoll: 0,
            suspBounce: 0,
            vSuspBounce: 0,
            mesh: vis.root,
            chassisGroup: vis.chassisGroup,
            sprung: vis.sprung,
            driver: vis.driver,
            flame: vis.flame,
            tailBar: vis.tailBar,
            headlightMeshes: vis.headlightMeshes || [],
            headlightsState: [true, true],
            crushPanels: vis.crushPanels,
            subParts: vis.subParts
          });
        }
      }

      function spawnPickup(forceKind) {
        if (pickups.length >= 2) return;
        const kind = forceKind || (Math.random() < 0.55 ? "wrench" : "nitro");
        const ang = Math.random() * Math.PI * 2;
        const px = Math.cos(ang) * ARENA_RX * (0.28 + Math.random() * 0.34);
        const pz = Math.sin(ang) * ARENA_RZ * (0.28 + Math.random() * 0.34);
        let mesh = null;
        if (worldGroup && window.THREE && sharedGeos) {
          mesh = new window.THREE.Mesh(
            sharedGeos.pickupRing,
            kind === "wrench" ? sharedMats.pickupRepair : sharedMats.pickupNitro
          );
          mesh.position.set(px, 1.1, pz);
          worldGroup.add(mesh);
        }
        pickups.push({ kind, x: px, z: pz, mesh });
      }

      function computeBotInputs(bot, dt) {
        if (bot.wrecked) return { throttle: 0, steer: 0, jump: false, boost: false };

        if (bot.aiAvoidTimer > 0) {
          bot.aiAvoidTimer = Math.max(0, bot.aiAvoidTimer - dt);
          if (bot.aiAvoidTimer <= 0) bot.aiAvoidId = null;
        }

        const spd = Math.hypot(bot.vx, bot.vz);
        bot.aiAnchorTimer += dt;
        if (bot.aiAnchorTimer >= 0.9) {
          const moved = Math.hypot(bot.x - bot.aiAnchorX, bot.z - bot.aiAnchorZ);
          if (moved < 3.4) {
            bot.aiReverseTimer = 1.15;
            bot.aiReverseSteer = Math.random() < 0.5 ? 1 : -1;
            bot.aiAvoidId = bot.aiTargetId;
            bot.aiAvoidTimer = 2.8;
          }
          bot.aiAnchorX = bot.x;
          bot.aiAnchorZ = bot.z;
          bot.aiAnchorTimer = 0;
        }

        if (spd < 2.6) {
          bot.aiStuckTimer += dt;
          if (bot.aiStuckTimer > 0.65) {
            bot.aiReverseTimer = 1.1;
            bot.aiReverseSteer = Math.random() < 0.5 ? 1 : -1;
            bot.aiAvoidId = bot.aiTargetId;
            bot.aiAvoidTimer = 2.6;
            bot.aiStuckTimer = 0;
          }
        } else {
          bot.aiStuckTimer = Math.max(0, bot.aiStuckTimer - dt);
        }

        if (bot.aiReverseTimer > 0) {
          bot.aiReverseTimer -= dt;
          return { throttle: -0.95, steer: bot.aiReverseSteer || 1, jump: false, boost: false };
        }

        const ell = (bot.x / (ARENA_RX * 0.72)) ** 2 + (bot.z / (ARENA_RZ * 0.72)) ** 2;
        let tgtX = 0;
        let tgtZ = 0;
        let tgtDist = 999;

        // True free-for-all targeting: bots prioritize fighting other bots first, and at most 1 bot focuses player at a time
        const allowPlayerTarget = elapsed >= 3.0;
        const playerChasers = cars.filter(
          (other) => other !== bot && !other.isPlayer && !other.wrecked && other.aiTargetId === 0
        ).length;

        if (ell > 0.92) {
          tgtX = (bot.id - 2.5) * 6;
          tgtZ = 0;
          bot.aiTargetId = null;
        } else {
          let bestTarget = null;
          let bestScore = Infinity;
          for (const other of cars) {
            if (other === bot || other.wrecked) continue;
            if (other.id === bot.aiAvoidId) continue;
            if (other.isPlayer && (!allowPlayerTarget || playerChasers >= 1)) continue;
            const d = Math.hypot(other.x - bot.x, other.z - bot.z);
            const playerPenalty = other.isPlayer ? 14 : 0;
            const scoreDist = d + playerPenalty - (100 - other.armor) * 0.03;
            if (scoreDist < bestScore) {
              bestScore = scoreDist;
              bestTarget = other;
            }
          }
          // Fallback if aiAvoidId filtered out the only remaining rival
          if (!bestTarget) {
            for (const other of cars) {
              if (other === bot || other.wrecked) continue;
              if (other.isPlayer && (!allowPlayerTarget || playerChasers >= 1)) continue;
              const d = Math.hypot(other.x - bot.x, other.z - bot.z);
              if (d < bestScore) {
                bestScore = d;
                bestTarget = other;
              }
            }
          }
          bot.aiTargetId = bestTarget ? bestTarget.id : null;
          if (bestTarget) {
            tgtX = bestTarget.x + bestTarget.vx * 0.2;
            tgtZ = bestTarget.z + bestTarget.vz * 0.2;
            tgtDist = Math.hypot(tgtX - bot.x, tgtZ - bot.z);
          }
        }

        const wantYaw = Math.atan2(tgtX - bot.x, -(tgtZ - bot.z));
        const delta = wrapAngle(wantYaw - bot.yaw);
        const steer = Math.max(-1, Math.min(1, delta * 2.0));
        // Gentle AI pacing — never boost off spawn, moderate burst only on clean mid-range openings
        const boost =
          elapsed >= 3.6 &&
          Math.abs(delta) < 0.16 &&
          tgtDist > 7 &&
          tgtDist < 16 &&
          bot.nitro > 72;
        const throttle = elapsed < 2.0 ? 0.74 : Math.abs(delta) > 0.8 ? 0.76 : 0.92;
        return { throttle, steer, jump: false, boost };
      }

      function stepCarMotion(car, throttle, steer, wantsJump, wantsBoost, dt) {
        if (car.rampCooldown > 0) car.rampCooldown = Math.max(0, car.rampCooldown - dt);
        if (car.jumpCooldown > 0) car.jumpCooldown = Math.max(0, car.jumpCooldown - dt);

        const canBoost = !car.wrecked && wantsBoost && throttle >= -0.05 && car.nitro > 4;
        car.isBoosting = canBoost;
        if (canBoost) {
          car.nitro = Math.max(0, car.nitro - 38 * dt);
        } else if (!car.wrecked) {
          car.nitro = Math.min(100, car.nitro + 10.5 * dt);
        }

        const ax = getObbAxes(car.yaw);
        let fwd = car.vx * ax.fx + car.vz * ax.fz;
        let lat = car.vx * ax.rx + car.vz * ax.rz;

        const bowl = getBowlElevation(car.x, car.z);
        const groundY = bowl.y;
        const touchingSurface = car.y <= groundY + 0.9 || bowl.rNorm >= 0.94;
        car.onWall = bowl.rNorm >= 0.92 && touchingSurface;

        // Space / Jump button hydraulic bunny hop!
        if (!car.wrecked && wantsJump && touchingSurface && car.jumpCooldown <= 0) {
          car.vy = 11.4;
          car.jumpCooldown = 0.95;
          car.vSuspBounce += 3.2;
          car.pitch = 0.15;
          if (car.isPlayer) playSound("ko");
        }

        const turnFactor = Math.min(1.0, Math.abs(fwd) / 3.5 + 0.42);
        const turnTorque = steer * 3.1 * turnFactor * (fwd >= -0.6 ? 1 : -1);
        car.yaw = wrapAngle(car.yaw + (turnTorque + car.omega * 0.72) * dt);
        car.omega *= Math.exp(-5.4 * dt);

        if (!car.wrecked && touchingSurface) {
          const baseMax = car.isPlayer ? 28 : 23.5;
          const boostMax = car.isPlayer ? 38 : 31.5;
          const maxSpd = canBoost ? boostMax : baseMax;
          const accel = (canBoost ? 44 : 28) * (car.isPlayer ? 1.0 : 0.88);
          if (throttle > 0.05) {
            fwd += throttle * accel * dt;
            car.vPitch += throttle * 0.9 * dt;
          } else if (throttle < -0.05) {
            fwd += throttle * 26 * dt;
            car.vPitch -= 0.9 * dt;
          }
          fwd = Math.max(-14, Math.min(maxSpd, fwd));

          if (Math.abs(throttle) < 0.05) {
            fwd *= Math.exp(-1.55 * dt);
          }
          car.vSuspRoll += steer * Math.min(1, Math.abs(fwd) / 14) * 3.8 * dt;
        } else if (car.wrecked) {
          fwd *= Math.exp(-3.0 * dt);
        }

        // Damped spring-damper suspension integration
        const SPRING_K = 54;
        const SPRING_DAMP = 8.4;
        car.vPitch += (-SPRING_K * car.suspPitch - SPRING_DAMP * car.vPitch) * dt;
        car.suspPitch = Math.max(-0.22, Math.min(0.22, car.suspPitch + car.vPitch * dt));
        car.vSuspRoll += (-SPRING_K * car.suspRoll - SPRING_DAMP * car.vSuspRoll) * dt;
        car.suspRoll = Math.max(-0.24, Math.min(0.24, car.suspRoll + car.vSuspRoll * dt));
        car.vSuspBounce += (-SPRING_K * car.suspBounce - SPRING_DAMP * car.vSuspBounce) * dt;
        car.suspBounce = Math.max(-0.28, Math.min(0.28, car.suspBounce + car.vSuspBounce * dt));

        const nAx = getObbAxes(car.yaw);
        const wVx = fwd * ax.fx + lat * ax.rx;
        const wVz = fwd * ax.fz + lat * ax.rz;
        fwd = wVx * nAx.fx + wVz * nAx.fz;
        lat = wVx * nAx.rx + wVz * nAx.rz;

        const latGrip = !touchingSurface ? 0.35 : 5.4;
        lat *= Math.exp(-latGrip * dt);

        car.vx = fwd * nAx.fx + lat * nAx.rx;
        car.vz = fwd * nAx.fz + lat * nAx.rz;

        // Smooth inward gravity downslope pull on banked bowl so cars always glide off the rim when slowing down
        if (touchingSurface && bowl.slope > 0.01) {
          car.vx -= bowl.nx * bowl.slope * dt;
          car.vz -= bowl.nz * bowl.slope * dt;
        }

        car.x += car.vx * dt;
        car.z += car.vz * dt;

        // Ramp launch triggers higher airborne stunt jump
        if (touchingSurface && car.rampCooldown <= 0 && Math.abs(fwd) > 9.0) {
          for (const ramp of RAMPS) {
            if (Math.abs(car.x - ramp.x) < ramp.halfW && Math.abs(car.z - ramp.z) < ramp.halfL) {
              car.vy = Math.max(car.vy, Math.min(12.2, Math.abs(fwd) * 0.36));
              car.vRoll = steer * 2.2;
              car.pitch = 0.25;
              car.rampCooldown = 1.2;
              break;
            }
          }
        }

        // Re-evaluate curved bowl floor height + outer rim soft bounce (zero edge trapping)
        const newBowl = getBowlElevation(car.x, car.z);
        const floorH = newBowl.y;
        if (newBowl.rNorm > 1.0) {
          const scale = 1 / newBowl.rNorm;
          car.x *= scale;
          car.z *= scale;
          const gx = (2 * car.x) / (ARENA_RX * ARENA_RX);
          const gz = (2 * car.z) / (ARENA_RZ * ARENA_RZ);
          const gm = Math.hypot(gx, gz) || 1;
          const nx = gx / gm;
          const nz = gz / gm;
          const vn = car.vx * nx + car.vz * nz;
          if (vn > 0) {
            // Permissive wall deflection: preserve tangential race speed + glance nose cleanly along wall instead of dead-stopping
            car.vx -= (1 + WALL_BOUNCE) * vn * nx;
            car.vz -= (1 + WALL_BOUNCE) * vn * nz;
            const tx = -nz;
            const tz = nx;
            const noseOut = nAx.fx * nx + nAx.fz * nz;
            if (noseOut > 0.35 && throttle > 0.05) {
              const turnDir = nAx.fx * tx + nAx.fz * tz >= 0 ? -1 : 1;
              car.omega += turnDir * 2.4 * dt * 15;
            }
            if (car.isPlayer && vn > 9) playSound("hit");
          }
        }

        if (car.y > floorH || car.vy > 0 || Math.abs(car.roll) > 0.02 || Math.abs(car.vRoll) > 0.05) {
          car.vy -= 22 * dt;
          car.y += car.vy * dt;
          car.roll += car.vRoll * dt;

          if (car.y > WALL_TOP_Y - 0.6) {
            car.y = WALL_TOP_Y - 0.6;
            if (car.vy > 0) car.vy = 0;
          }

          if (car.y <= floorH + 0.12) {
            car.vRoll += (-car.roll * 18 - car.vRoll * 5.5) * dt;
          } else {
            car.vRoll *= Math.exp(-0.9 * dt);
          }

          if (car.y <= floorH) {
            car.y = floorH;
            if (car.vy < -4.2) {
              car.vSuspBounce -= Math.min(4.5, Math.abs(car.vy) * 0.35);
              car.vy = -car.vy * 0.25;
              shakeMag = Math.max(shakeMag, car.isPlayer ? 0.65 : 0.2);
            } else {
              car.vy = 0;
            }
            if (Math.abs(car.roll) < 0.04 && Math.abs(car.vRoll) < 0.2) {
              car.roll = 0;
              car.vRoll = 0;
            }
          }
          car.pitch *= Math.exp(-4.0 * dt);
        } else {
          car.y = floorH;
        }

        // Permissive Steel Crush Pillars glance-around (preserve slide momentum & gently steer nose past center)
        for (const p of PILLARS) {
          const dx = car.x - p.x;
          const dz = car.z - p.z;
          const minR = p.r + CAR_HALF_W;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.001 && dist < minR) {
            const nx = dx / dist;
            const nz = dz / dist;
            car.x = p.x + nx * minR;
            car.z = p.z + nz * minR;
            const vn = car.vx * nx + car.vz * nz;
            if (vn < 0) {
              car.vx -= (1 + WALL_BOUNCE * 0.65) * vn * nx;
              car.vz -= (1 + WALL_BOUNCE * 0.65) * vn * nz;
              const tx = -nz;
              const tz = nx;
              const steerAround = nAx.fx * tx + nAx.fz * tz >= 0 ? -1 : 1;
              car.omega += steerAround * 1.4;
              if (car.isPlayer && Math.abs(vn) > 7) playSound("hit");
            }
          }
        }
      }

      function computePlayerDrive() {
        let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
        const boostHeld = keys.boost || touchBoost;

        if (joy.active && joy.mag > 0.08) {
          // Chase-Camera Relative Stick: Left/Right steers relative to car facing, Up drives forward, Down reverses!
          steer = Math.max(-1, Math.min(1, joy.dx * 1.45));
          if (!touchRev && !keys.down) {
            if (joy.dy > 0.24) {
              throttle = -Math.min(1, (joy.dy - 0.16) * 1.45);
            } else {
              throttle = Math.max(0.55, Math.min(1, joy.mag * 1.35));
            }
          }
        }
        if (touchRev) {
          throttle = -1.0;
        } else if (boostHeld && throttle >= 0) {
          throttle = 1.0;
        }
        return { throttle, steer, jump: keys.jump || touchJump, boost: boostHeld && throttle >= 0 };
      }

      function resolveArenaChoice() {
        const launchId =
          (createOpts && createOpts.scenarioId) ||
          (api.getLaunchOpts && api.getLaunchOpts() && api.getLaunchOpts().scenarioId);
        if (launchId) {
          const found = ARENA_MAPS.find((m) => m.id === launchId);
          if (found) return found;
        }
        return ARENA_MAPS[Math.floor(Math.random() * ARENA_MAPS.length)];
      }

      function init() {
        destroy();
        const sz = api.getSize();
        w = sz.width || 360;
        h = sz.height || 520;

        currentArena = resolveArenaChoice();
        ARENA_RX = currentArena.rx;
        ARENA_RZ = currentArena.rz;
        PILLARS = currentArena.pillars;
        RAMPS = currentArena.ramps;

        debrisPool.length = 0;
        pickups.length = 0;
        particlePool.length = 0;
        phase = "brawl";
        score = 0;
        elapsed = 0;
        hitCount = 0;
        koCount = 0;
        combo = 1;
        comboTimer = 0;
        pickupSpawnTimer = 1.2;
        sfxCooldown = 0;
        shakeMag = 0;
        joy.active = false;
        joy.dx = 0;
        joy.dy = 0;
        joy.mag = 0;
        touchJump = false;
        touchBoost = false;
        touchRev = false;

        initThreeScene();
        spawnCars();
        spawnPickup("wrench");
        spawnPickup("nitro");
        initAudioEngine();

        const p = cars[playerIdx];
        if (p) {
          camPos.x = p.x;
          camPos.y = 14.5;
          camPos.z = p.z + 18;
          camLook.x = p.x;
          camLook.y = 1.0;
          camLook.z = p.z - 6;
        }
        api.setScore(0);
      }

      function update(dt) {
        if (phase === "done") return;
        elapsed += dt;
        if (sfxCooldown > 0) sfxCooldown = Math.max(0, sfxCooldown - dt);
        if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 3.0);
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) combo = 1;
        }

        const pCar = cars[playerIdx];
        if (pCar && !pCar.wrecked) {
          const pIn = computePlayerDrive(pCar);
          stepCarMotion(pCar, pIn.throttle, pIn.steer, pIn.jump, pIn.boost, dt);
          updateAudioEngine(Math.hypot(pCar.vx, pCar.vz), pCar.isBoosting);
        } else {
          updateAudioEngine(0, false);
        }

        for (const bot of cars) {
          if (!bot.isPlayer) {
            const bi = computeBotInputs(bot, dt);
            stepCarMotion(bot, bi.throttle, bi.steer, bi.jump, bi.boost, dt);
          }
        }

        for (const c of cars) {
          if (c.hitCooldown > 0) c.hitCooldown = Math.max(0, c.hitCooldown - dt);
          const spd = Math.hypot(c.vx, c.vz);
          if (spd > 6 && c.y <= 0.1) {
            c.dustTimer -= dt;
            if (c.dustTimer <= 0) {
              c.dustTimer = 0.14;
              spawnSpriteParticles("dust", c.x, 0.3, c.z, 1, 2.5);
            }
          }
          if (c.armor < 55) {
            c.smokeTimer -= dt;
            if (c.smokeTimer <= 0) {
              c.smokeTimer = c.armor < 20 ? 0.08 : 0.15;
              spawnSpriteParticles(c.armor < 20 ? "fire" : "smoke", c.x, 1.0, c.z, 1, 3.0);
            }
          }
        }

        if (pickups.length < 2) {
          pickupSpawnTimer -= dt;
          if (pickupSpawnTimer <= 0) {
            pickupSpawnTimer = 5.0;
            spawnPickup();
          }
        }
        for (let i = pickups.length - 1; i >= 0; i--) {
          const pk = pickups[i];
          if (pk.mesh) pk.mesh.rotation.y += dt * 2.5;
          for (const c of cars) {
            if (!c.wrecked && Math.hypot(c.x - pk.x, c.z - pk.z) < 2.6) {
              if (pk.kind === "wrench") {
                c.armor = Math.min(100, c.armor + (c.isPlayer ? 35 : 20));
              } else {
                c.nitro = Math.min(100, c.nitro + 50);
              }
              if (c.isPlayer) {
                score += 45;
                api.setScore(score);
                playSound("ko");
              }
              if (pk.mesh && worldGroup) worldGroup.remove(pk.mesh);
              pickups.splice(i, 1);
              break;
            }
          }
        }

        // Pairwise 2D OBB SAT collision resolution (attacker deals full damage; self-damage on clean rams stays very light!)
        for (let i = 0; i < cars.length; i++) {
          for (let j = i + 1; j < cars.length; j++) {
            const a = cars[i];
            const b = cars[j];
            if (Math.abs(a.y - b.y) > 2.2) continue;
            const hit = testObbVsObb(a, b);
            if (hit) {
              const mag = resolveObbImpulse(a, b, hit);
              // Break nose-to-nose wedged AI bots immediately by backing up & choosing another target!
              if (!a.isPlayer && !b.isPlayer && mag < 5.5) {
                const wedgeBot = !b.wrecked && (Math.hypot(b.vx, b.vz) <= Math.hypot(a.vx, a.vz) || a.wrecked) ? b : a;
                const otherBot = wedgeBot === b ? a : b;
                if (!wedgeBot.wrecked && wedgeBot.aiReverseTimer <= 0) {
                  wedgeBot.aiReverseTimer = 1.05;
                  wedgeBot.aiReverseSteer = wedgeBot.id % 2 === 0 ? 1 : -1;
                  wedgeBot.aiAvoidId = otherBot.id;
                  wedgeBot.aiAvoidTimer = 2.6;
                }
              }
              if (mag > 2.2 && a.hitCooldown <= 0 && b.hitCooldown <= 0) {
                a.hitCooldown = 0.22;
                b.hitCooldown = 0.22;
                const pushX = b.x - a.x;
                const pushZ = b.z - a.z;
                const distAB = Math.hypot(pushX, pushZ) || 1;
                const nxAB = pushX / distAB;
                const nzAB = pushZ / distAB;
                const axA = getObbAxes(a.yaw);
                const axB = getObbAxes(b.yaw);
                const aNoseRam = axA.fx * nxAB + axA.fz * nzAB > 0.55;
                const bNoseRam = axB.fx * -nxAB + axB.fz * -nzAB > 0.55;

                // Clean ramming attacker takes light recoil while enemy bots take heavier smash damage
                let aMult = (b.isBoosting ? 1.45 : 0.95) * (aNoseRam && !bNoseRam ? 0.28 : 0.85);
                let bMult = (a.isBoosting ? 1.45 : 0.95) * (bNoseRam && !aNoseRam ? 0.28 : 0.85);
                if (b.wrecked) aMult *= 0.2;
                if (a.wrecked) bMult *= 0.2;
                if (a.isPlayer) {
                  aMult *= 0.55;
                  bMult *= 2.45;
                } else if (b.isPlayer) {
                  bMult *= 0.55;
                  aMult *= 2.45;
                } else {
                  aMult *= 1.85;
                  bMult *= 1.85;
                }

                applyZoneImpact(a, hit.contactX, hit.contactZ, mag, -pushX, -pushZ, aMult, b);
                applyZoneImpact(b, hit.contactX, hit.contactZ, mag, pushX, pushZ, bMult, a);
                spawnSpriteParticles("spark", hit.contactX, 0.9, hit.contactZ, 6, 12);
                playCrashCrunch(mag);
              }
              if (mag > 3.0 && (a.isPlayer || b.isPlayer)) {
                hitCount++;
                score += Math.round(mag * 4 * (a.isBoosting || b.isBoosting ? 1.5 : 1));
                api.setScore(score);
                if (pCar) pCar.nitro = Math.min(100, pCar.nitro + 18);
                shakeMag = Math.max(shakeMag, Math.min(1.1, mag * 0.06));
              }
            }
          }
        }

        // Update sprite particle pool
        for (let i = particlePool.length - 1; i >= 0; i--) {
          const pt = particlePool[i];
          pt.life -= dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.z += pt.vz * dt;
          pt.vy -= (pt.kind === "smoke" ? -2.0 : 14) * dt;
          if (pt.sprite) {
            pt.sprite.position.set(pt.x, Math.max(0.15, pt.y), pt.z);
            pt.sprite.material.opacity = Math.max(0, pt.life / pt.maxLife);
          }
          if (pt.life <= 0) {
            if (pt.sprite && worldGroup) worldGroup.remove(pt.sprite);
            particlePool.splice(i, 1);
          }
        }

        // Update tumbling debris pool
        for (let i = debrisPool.length - 1; i >= 0; i--) {
          const d = debrisPool[i];
          d.ttl -= dt;
          d.vy -= 24 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.z += d.vz * dt;
          if (d.y < 0.25) {
            d.y = 0.25;
            d.vy = Math.abs(d.vy) > 2.5 ? Math.abs(d.vy) * 0.38 : 0;
            d.vx *= 0.82;
            d.vz *= 0.82;
          }
          const du = d.x / (ARENA_RX - 1);
          const dv = d.z / (ARENA_RZ - 1);
          if (du * du + dv * dv > 1) {
            d.vx *= -0.6;
            d.vz *= -0.6;
          }
          if (d.mesh) {
            d.mesh.position.set(d.x, d.y, d.z);
            d.mesh.rotation.x += d.vrX * dt;
            d.mesh.rotation.y += d.vrY * dt;
            d.mesh.rotation.z += d.vrZ * dt;
            if (d.ttl < 0.7) d.mesh.scale.multiplyScalar(Math.max(0.75, 1 - dt * 1.4));
          }
          if (d.ttl <= 0) {
            if (d.mesh && worldGroup) worldGroup.remove(d.mesh);
            debrisPool.splice(i, 1);
          }
        }

        syncThreeTransforms(dt);
      }

      function lerp(a, b, alpha) {
        return a + (b - a) * alpha;
      }

      function syncThreeTransforms(dt) {
        const THREE = window.THREE;
        const upAxis = THREE && THREE.Vector3 ? new THREE.Vector3(0, 1, 0) : null;
        for (const c of cars) {
          if (!c.mesh) continue;
          const bowl = getBowlElevation(c.x, c.z);
          c.mesh.position.set(c.x, c.y, c.z);
          if (upAxis && THREE.Quaternion && c.mesh.quaternion) {
            const qYaw = new THREE.Quaternion().setFromAxisAngle(upAxis, -c.yaw);
            if (bowl.slopeAng > 0.01 && c.y <= bowl.y + 0.9) {
              const sSin = Math.sin(bowl.slopeAng);
              const sCos = Math.cos(bowl.slopeAng);
              const surfN = new THREE.Vector3(-bowl.nx * sSin, sCos, -bowl.nz * sSin).normalize();
              const qBank = new THREE.Quaternion().setFromUnitVectors(upAxis, surfN);
              c.mesh.quaternion.multiplyQuaternions(qBank, qYaw);
            } else {
              c.mesh.quaternion.copy(qYaw);
            }
          } else {
            c.mesh.rotation.set(0, -c.yaw, 0);
          }

          if (c.chassisGroup) {
            // Rollover / jump pitch & roll rotates wheels + body cleanly together!
            c.chassisGroup.rotation.set(c.pitch, 0, c.roll);
          }
          if (c.sprung) {
            const squash = Math.max(0.88, 1.0 - (100 - c.armor) * 0.0012);
            c.sprung.position.y = c.suspBounce;
            c.sprung.rotation.set(c.suspPitch, 0, c.suspRoll);
            c.sprung.scale.set(1.0 + (1.0 - squash) * 0.35, 1.0, squash);
          }
          if (c.flame) {
            c.flame.visible = Boolean(c.isBoosting);
            c.flame.scale.set(1, 0.9 + Math.sin(elapsed * 42) * 0.3, 1);
          }
        }

        const p = cars[playerIdx];
        if (!scene || !camera || !p) return;
        const ax = getObbAxes(p.yaw);
        const alpha = 1 - Math.exp(-7.0 * Math.max(0.008, dt));
        let desiredCamX = p.x - ax.fx * 16.0;
        let desiredCamZ = p.z - ax.fz * 16.0;
        let desiredCamY = 12.6 + p.y * 0.85;
        let desiredLookX = p.x + ax.fx * 5.2;
        let desiredLookZ = p.z + ax.fz * 5.2;

        // Prevent camera clipping outside perimeter walls ("staring at walls"): keep inside bowl & raise view overhead
        const camU = desiredCamX / Math.max(10, ARENA_RX - 2.5);
        const camV = desiredCamZ / Math.max(10, ARENA_RZ - 2.5);
        const camR = Math.hypot(camU, camV);
        if (camR > 0.92) {
          const clampScale = 0.92 / camR;
          desiredCamX *= clampScale;
          desiredCamZ *= clampScale;
          desiredCamY += Math.min(8.5, (camR - 0.85) * 14);
        }

        const pBowl = getBowlElevation(p.x, p.z);
        if (pBowl.rNorm > 0.88 && (ax.fx * pBowl.nx + ax.fz * pBowl.nz) > 0.4) {
          // If car nose is pressed toward outer wall, lift boom & shift look point slightly back toward arena center
          desiredCamY += 4.2;
          desiredLookX = lerp(desiredLookX, p.x * 0.65, 0.55);
          desiredLookZ = lerp(desiredLookZ, p.z * 0.65, 0.55);
        }

        camPos.x = lerp(camPos.x, desiredCamX, alpha);
        camPos.y = lerp(camPos.y, desiredCamY, alpha);
        camPos.z = lerp(camPos.z, desiredCamZ, alpha);
        camLook.x = lerp(camLook.x, desiredLookX, alpha);
        camLook.y = 1.0 + p.y * 0.4;
        camLook.z = lerp(camLook.z, desiredLookZ, alpha);

        const sx = (Math.random() - 0.5) * shakeMag * 0.9;
        const sy = (Math.random() - 0.5) * shakeMag * 0.7;
        camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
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
            // Ignore matchMedia error in test contexts
          }
        }
        return true;
      }

      function getJoystickGeometry() {
        return { cx: Math.max(68, Math.min(86, w * 0.22)), cy: h - 78, r: 52 };
      }

      function getActionButtons() {
        const pc = isDesktopPC();
        const bw = pc ? Math.min(144, Math.max(118, w * 0.34)) : Math.min(116, Math.max(94, w * 0.28));
        return {
          boost: { x: w - bw - 14, y: h - 156, w: bw, h: 42 },
          jump: { x: w - bw - 14, y: h - 106, w: bw, h: 42 },
          rev: { x: w - bw - 14, y: h - 56, w: bw, h: 42 }
        };
      }

      function drawFallbackArena(targetCtx) {
        targetCtx.fillStyle = "#451a03";
        targetCtx.fillRect(0, 0, w, h);
        const sc = Math.min((w - 40) / (ARENA_RX * 2), (h - 90) / (ARENA_RZ * 2));
        targetCtx.strokeStyle = "#f97316";
        targetCtx.lineWidth = 4;
        targetCtx.beginPath();
        targetCtx.ellipse(w * 0.5, h * 0.5, ARENA_RX * sc, ARENA_RZ * sc, 0, 0, Math.PI * 2);
        targetCtx.stroke();

        for (const c of cars) {
          targetCtx.save();
          targetCtx.translate(w * 0.5 + c.x * sc, h * 0.5 + c.z * sc);
          targetCtx.rotate(c.yaw);
          targetCtx.fillStyle = c.livery.body;
          targetCtx.fillRect(-7, -12, 14, 24);
          targetCtx.restore();
        }
      }

      function drawCircularRadar(targetCtx) {
        const rad = 42;
        const rcx = w - rad - 14;
        const rcy = rad + 12;

        targetCtx.save();
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
        targetCtx.beginPath();
        targetCtx.arc(rcx, rcy, rad, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = "rgba(249, 115, 22, 0.65)";
        targetCtx.lineWidth = 1.8;
        targetCtx.stroke();

        const maxR = Math.max(ARENA_RX, ARENA_RZ);
        const sx = (rad - 6) / maxR;
        const sz = (rad - 6) / maxR;
        targetCtx.strokeStyle = "rgba(148, 163, 184, 0.35)";
        targetCtx.lineWidth = 1.2;
        targetCtx.beginPath();
        targetCtx.ellipse(rcx, rcy, ARENA_RX * sx, ARENA_RZ * sz, 0, 0, Math.PI * 2);
        targetCtx.stroke();

        for (const pk of pickups) {
          targetCtx.fillStyle = pk.kind === "wrench" ? "#4ade80" : "#22d3ee";
          targetCtx.beginPath();
          targetCtx.arc(rcx + pk.x * sx, rcy + pk.z * sz, 2.8, 0, Math.PI * 2);
          targetCtx.fill();
        }

        for (const c of cars) {
          const rx = rcx + c.x * sx;
          const rz = rcy + c.z * sz;
          if (c.isPlayer) {
            targetCtx.fillStyle = "#ffffff";
            targetCtx.beginPath();
            targetCtx.arc(rx, rz, 4.2, 0, Math.PI * 2);
            targetCtx.fill();
          } else {
            targetCtx.fillStyle = c.wrecked ? "#475569" : c.livery.body;
            targetCtx.beginPath();
            targetCtx.arc(rx, rz, 3.2, 0, Math.PI * 2);
            targetCtx.fill();
          }
        }
        targetCtx.restore();
      }

      function draw(targetCtx, width, height) {
        w = width;
        h = height;

        if (renderer && scene && camera) {
          if (targetCtx.clearRect) targetCtx.clearRect(0, 0, w, h);
          renderer.render(scene, camera);
        } else {
          drawFallbackArena(targetCtx);
        }

        const p = cars[playerIdx];
        if (!p) return;

        // Top-left Armor + Nitro + Alive HUD card
        const aliveCount = cars.filter((c) => !c.wrecked).length;
        targetCtx.save();
        const cardW = Math.min(w - 114, 228);
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.84)";
        targetCtx.beginPath();
        targetCtx.roundRect(10, 10, cardW, 74, 12);
        targetCtx.fill();
        targetCtx.fillStyle = "#fde047";
        targetCtx.font = "800 13.5px system-ui, sans-serif";
        targetCtx.textAlign = "left";
        targetCtx.fillText(`🛡️ ${p.petName} • ALIVE ${aliveCount}/5`, 18, 29);

        targetCtx.fillStyle = "#cbd5e1";
        targetCtx.font = "700 11px system-ui, sans-serif";
        targetCtx.fillText(`${currentArena.icon} ${currentArena.label} • KOs ${koCount} (${combo}x)`, 18, 44);

        const barW = cardW - 22;
        targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
        targetCtx.fillRect(18, 50, barW, 8);
        targetCtx.fillStyle = p.armor > 50 ? "#4ade80" : p.armor > 25 ? "#facc15" : "#ef4444";
        targetCtx.fillRect(18, 50, (barW * Math.max(0, Math.min(100, p.armor))) / 100, 8);

        targetCtx.fillStyle = "rgba(30, 41, 59, 0.9)";
        targetCtx.fillRect(18, 63, barW, 7);
        targetCtx.fillStyle = p.isBoosting ? "#22d3ee" : "#38bdf8";
        targetCtx.fillRect(18, 63, (barW * Math.max(0, Math.min(100, p.nitro))) / 100, 7);
        targetCtx.restore();

        drawCircularRadar(targetCtx);

        // Mobile Controls HUD: Camera-Relative Drive Stick (▲ FWD / ▼ REV / ◀ ▶ STEER) + Right Action Stack
        targetCtx.save();
        const jg = getJoystickGeometry();
        targetCtx.fillStyle = "rgba(15, 23, 42, 0.68)";
        targetCtx.beginPath();
        targetCtx.arc(jg.cx, jg.cy, jg.r, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = joy.active ? "#38bdf8" : "rgba(148, 163, 184, 0.55)";
        targetCtx.lineWidth = 2;
        targetCtx.stroke();

        // Directional ticks so chase-cam steering + reverse is immediately self-explanatory
        targetCtx.fillStyle = "rgba(226, 232, 240, 0.65)";
        targetCtx.font = "800 9.5px system-ui, sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.fillText("▲ FWD", jg.cx, jg.cy - jg.r + 13);
        targetCtx.fillText("▼ REV", jg.cx, jg.cy + jg.r - 6);
        targetCtx.fillText("◀", jg.cx - jg.r + 10, jg.cy + 3);
        targetCtx.fillText("▶", jg.cx + jg.r - 10, jg.cy + 3);

        const puckX = jg.cx + joy.dx * (jg.r - 12);
        const puckY = jg.cy + joy.dy * (jg.r - 12);
        targetCtx.fillStyle = joy.dy > 0.24 && joy.active ? "#fb7185" : joy.active ? "#38bdf8" : "#cbd5e1";
        targetCtx.beginPath();
        targetCtx.arc(puckX, puckY, 15, 0, Math.PI * 2);
        targetCtx.fill();

        const pcMode = isDesktopPC();
        const btns = getActionButtons();
        for (const [rect, label, active, col] of [
          [btns.boost, pcMode ? "🔥 BOOST (B)" : "🔥 BOOST", touchBoost || keys.boost, "#0284c7"],
          [btns.jump, pcMode ? "🦘 JUMP (Space)" : "🦘 JUMP", touchJump || keys.jump, "#ea580c"],
          [btns.rev, pcMode ? "◀ REV (S)" : "◀ REV", touchRev || keys.down, "#dc2626"]
        ]) {
          targetCtx.fillStyle = active ? col : "rgba(15, 23, 42, 0.8)";
          targetCtx.beginPath();
          targetCtx.roundRect(rect.x, rect.y, rect.w, rect.h, 11);
          targetCtx.fill();
          targetCtx.strokeStyle = active ? "#fde047" : "rgba(148, 163, 184, 0.5)";
          targetCtx.lineWidth = 1.8;
          targetCtx.stroke();
          targetCtx.fillStyle = "#ffffff";
          targetCtx.font = label.length > 10 ? "800 11.5px system-ui, sans-serif" : "800 13px system-ui, sans-serif";
          targetCtx.textAlign = "center";
          targetCtx.fillText(label, rect.x + rect.w * 0.5, rect.y + 26);
        }
        targetCtx.restore();
      }

      function isInsideRect(px, py, r) {
        return px >= r.x - 4 && px <= r.x + r.w + 4 && py >= r.y - 4 && py <= r.y + r.h + 4;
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
        if (key === " ") keys.jump = true;
        if (key === "b" || key === "B" || key === "Shift") keys.boost = true;
      }

      function onKeyUp(key) {
        if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
        if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
        if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
        if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
        if (key === " ") keys.jump = false;
        if (key === "b" || key === "B" || key === "Shift") keys.boost = false;
      }

      function onPointerDown(px, py, pointerId) {
        const id = pointerId != null ? pointerId : "mouse";
        const btns = getActionButtons();
        if (isInsideRect(px, py, btns.boost)) {
          activePointers.set(id, { mode: "boost" });
          touchBoost = true;
          return;
        }
        if (isInsideRect(px, py, btns.jump)) {
          activePointers.set(id, { mode: "jump" });
          touchJump = true;
          return;
        }
        if (isInsideRect(px, py, btns.rev)) {
          activePointers.set(id, { mode: "rev" });
          touchRev = true;
          return;
        }
        activePointers.set(id, { mode: "joy" });
        joy.active = true;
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
        if (info && info.mode === "jump") touchJump = false;
        if (info && info.mode === "rev") touchRev = false;
        if (info && info.mode === "joy") {
          joy.active = false;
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
        stopAudioEngine();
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
            mapId: currentArena.id,
            arenaRx: ARENA_RX,
            arenaRz: ARENA_RZ,
            x: p.x || 0,
            y: p.y || 0,
            z: p.z || 0,
            vx: p.vx || 0,
            vy: p.vy || 0,
            vz: p.vz || 0,
            yaw: p.yaw || 0,
            omega: p.omega || 0,
            roll: p.roll || 0,
            isBoosting: Boolean(p.isBoosting),
            hitCount,
            carCount: cars.length,
            armor: p.armor != null ? p.armor : 100,
            nitro: p.nitro != null ? p.nitro : 100,
            koCount,
            attachedMask: p.attachedMask != null ? p.attachedMask : FULL_PARTS_MASK,
            suspPitch: p.suspPitch || 0,
            debrisCount: debrisPool.length,
            particleCount: particlePool.length,
            pickupCount: pickups.length
          };
        },
        _physicsDebug: {
          testObbVsObb,
          resolveObbImpulse,
          applyZoneImpact,
          deformZoneVertices,
          getBowlElevation,
          getCars: () => cars,
          getDebris: () => debrisPool,
          getPickups: () => pickups
        }
      };
    }
  });
})();
