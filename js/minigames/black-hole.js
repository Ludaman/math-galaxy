// Mini-Game 10: Cosmic Black Hole (Swallow smaller space objects to grow larger & dodge supernovas)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "black-hole",
  title: "Cosmic Black Hole",
  icon: "🕳️",
  tagline: "Swallow smaller space rocks, satellites & moons to grow huge while dodging huge red novas!",
  controlsHint: "Drag Anywhere • Arrow Keys / WASD",
  create(ctx, api) {
    const stars = api.createStars(65);
    const keys = { left: false, right: false, up: false, down: false };

    let w = 360;
    let h = 520;
    let hole = null;
    let objects = [];
    let particles = [];
    let score = 0;
    let swallowedCount = 0;
    let elapsed = 0;
    let pointerActive = false;
    let pointerPos = null;

    const TIERS = [
      { name: "pebble", r: 7, pts: 10, grow: 0.7, color: "#94a3b8", rim: "#cbd5e1" },
      { name: "asteroid", r: 13, pts: 20, grow: 1.0, color: "#64748b", rim: "#e2e8f0" },
      { name: "satellite", r: 19, pts: 35, grow: 1.3, color: "#38bdf8", rim: "#bae6fd" },
      { name: "moon", r: 27, pts: 60, grow: 1.6, color: "#a855f7", rim: "#e9d5ff" },
      { name: "planet", r: 36, pts: 90, grow: 1.9, color: "#34d399", rim: "#a7f3d0" }
    ];

    function spawnSpaceObject() {
      // Spawn mostly objects swallowable right now plus 1–2 bigger hazards to weave around
      const maxEdibleIdx = TIERS.findIndex((t) => t.r >= hole.r * 0.85);
      const safeMax = maxEdibleIdx === -1 ? TIERS.length - 1 : Math.max(0, maxEdibleIdx - 1);
      const isNovaHazard = objects.filter((o) => o.isNova).length < 2 && Math.random() < 0.2;

      if (isNovaHazard) {
        const nr = Math.max(24, hole.r + 8);
        const side = Math.floor(Math.random() * 4);
        const sx = side === 0 ? -nr : side === 1 ? w + nr : 20 + Math.random() * (w - 40);
        const sy = side === 2 ? -nr : side === 3 ? h + nr : 20 + Math.random() * (h - 40);
        const ang = Math.atan2(h * 0.5 - sy + (Math.random() - 0.5) * 120, w * 0.5 - sx + (Math.random() - 0.5) * 120);
        const spd = 45 + Math.random() * 45;
        objects.push({
          x: sx,
          y: sy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: nr,
          isNova: true,
          pts: 0,
          grow: 0,
          color: "#ef4444",
          rim: "#fca5a5"
        });
        return;
      }

      const tierIdx =
        Math.random() < 0.8
          ? Math.floor(Math.random() * (safeMax + 1))
          : Math.min(TIERS.length - 1, safeMax + 1);
      const tier = TIERS[tierIdx];
      let ox = 20 + Math.random() * Math.max(30, w - 40);
      let oy = 52 + Math.random() * Math.max(40, h - 80);
      if (Math.hypot(ox - hole.x, oy - hole.y) < hole.r + tier.r + 36) {
        ox = hole.x < w * 0.5 ? w - 40 : 40;
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 28;
      objects.push({
        x: ox,
        y: oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: tier.r,
        isNova: false,
        pts: tier.pts,
        grow: tier.grow,
        color: tier.color,
        rim: tier.rim
      });
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 110;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 2.5,
          color,
          life: 0.4,
          maxLife: 0.4
        });
      }
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      hole = {
        x: w * 0.5,
        y: h * 0.55,
        r: 17,
        shields: 3,
        invuln: 0,
        spin: 0
      };
      objects = [];
      particles = [];
      score = 0;
      swallowedCount = 0;
      elapsed = 0;
      for (let i = 0; i < 14; i++) {
        spawnSpaceObject();
      }
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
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

    function onPointerDown(x, y) {
      pointerActive = true;
      pointerPos = { x, y };
    }

    function onPointerMove(x, y) {
      if (!pointerActive) return;
      pointerPos = { x, y };
    }

    function onPointerUp() {
      pointerActive = false;
      pointerPos = null;
    }

    function update(dt) {
      elapsed += dt;
      hole.spin += dt * 3;
      hole.invuln = Math.max(0, hole.invuln - dt);

      let vx = 0;
      let vy = 0;
      if (keys.left) vx -= 1;
      if (keys.right) vx += 1;
      if (keys.up) vy -= 1;
      if (keys.down) vy += 1;

      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy) || 1;
        hole.x += (vx / len) * 245 * dt;
        hole.y += (vy / len) * 245 * dt;
      } else if (pointerActive && pointerPos) {
        const dx = pointerPos.x - hole.x;
        const dy = pointerPos.y - hole.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const step = Math.min(dist, 265 * dt);
          hole.x += (dx / dist) * step;
          hole.y += (dy / dist) * step;
        }
      }

      hole.x = Math.max(hole.r + 6, Math.min(w - hole.r - 6, hole.x));
      hole.y = Math.max(hole.r + 6, Math.min(h - hole.r - 6, hole.y));

      for (let i = objects.length - 1; i >= 0; i--) {
        const o = objects[i];
        o.x += o.vx * dt;
        o.y += o.vy * dt;

        if (!o.isNova) {
          if (o.x - o.r < 6) {
            o.x = 6 + o.r;
            o.vx = Math.abs(o.vx);
          } else if (o.x + o.r > w - 6) {
            o.x = w - 6 - o.r;
            o.vx = -Math.abs(o.vx);
          }
          if (o.y - o.r < 6) {
            o.y = 6 + o.r;
            o.vy = Math.abs(o.vy);
          } else if (o.y + o.r > h - 6) {
            o.y = h - 6 - o.r;
            o.vy = -Math.abs(o.vy);
          }
        } else if (o.x < -60 || o.x > w + 60 || o.y < -60 || o.y > h + 60) {
          objects.splice(i, 1);
          continue;
        }

        const dx = hole.x - o.x;
        const dy = hole.y - o.y;
        const dist = Math.hypot(dx, dy) || 0.001;

        // Gravity swirl pull on objects smaller than the black hole
        if (!o.isNova && o.r <= hole.r * 0.9 && dist < hole.r * 2.4) {
          o.x += (dx / dist) * 140 * dt;
          o.y += (dy / dist) * 140 * dt;
        }

        if (dist < hole.r + o.r * 0.5) {
          if (o.isNova || o.r > hole.r * 0.95) {
            if (hole.invuln <= 0) {
              hole.shields -= 1;
              hole.invuln = 1.4;
              api.sound.wrong();
              emitBurst(hole.x, hole.y, "#ef4444", 14);
              // Knock hazard away cleanly
              o.vx = -(dx / dist) * 120;
              o.vy = -(dy / dist) * 120;
              if (hole.shields <= 0) {
                api.endRun(score, `Swallowed ${swallowedCount} cosmic objects!`);
                return;
              }
            }
          } else {
            swallowedCount += 1;
            score += o.pts;
            hole.r = Math.min(54, hole.r + o.grow);
            api.sound.correct(Math.min(8, swallowedCount));
            emitBurst(o.x, o.y, o.rim, 8);
            api.setScore(score);
            objects.splice(i, 1);
          }
        }
      }

      while (objects.length < 14) {
        spawnSpaceObject();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, elapsed * 14);

      for (let i = 0; i < objects.length; i++) {
        const o = objects[i];
        const canEat = !o.isNova && o.r <= hole.r * 0.95;
        c.save();
        c.fillStyle = o.color;
        c.strokeStyle = o.isNova ? "#fef08a" : canEat ? o.rim : "#fca5a5";
        c.lineWidth = canEat ? 1.8 : 2.5;
        c.beginPath();
        c.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        if (o.isNova) {
          c.fillStyle = "#fff";
          c.font = "bold 12px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("!", o.x, o.y + 0.5);
        }
        c.restore();
      }

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        c.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;

      if (hole.invuln <= 0 || Math.floor(hole.invuln * 16) % 2 === 0) {
        c.save();
        c.translate(hole.x, hole.y);

        // Glowing accretion vortex ring
        const glow = c.createRadialGradient(0, 0, hole.r * 0.4, 0, 0, hole.r * 1.45);
        glow.addColorStop(0, "#020617");
        glow.addColorStop(0.65, "#4c1d95");
        glow.addColorStop(0.85, "rgba(56, 189, 248, 0.7)");
        glow.addColorStop(1, "rgba(56, 189, 248, 0)");
        c.fillStyle = glow;
        c.beginPath();
        c.arc(0, 0, hole.r * 1.45, 0, Math.PI * 2);
        c.fill();

        // Swirling arms
        c.rotate(hole.spin);
        c.strokeStyle = "rgba(196, 181, 253, 0.75)";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, hole.r * 1.08, 0, Math.PI * 0.8);
        c.stroke();
        c.beginPath();
        c.arc(0, 0, hole.r * 1.08, Math.PI, Math.PI * 1.8);
        c.stroke();

        // Void core + tiny Pet peeking from center
        c.rotate(-hole.spin);
        c.fillStyle = "#020617";
        c.beginPath();
        c.arc(0, 0, hole.r * 0.78, 0, Math.PI * 2);
        c.fill();

        const petImg = api.getSprite("pet");
        if (petImg && petImg.complete && petImg.naturalWidth > 0) {
          const pSize = Math.min(34, hole.r * 1.15);
          c.drawImage(petImg, -pSize * 0.5, -pSize * 0.5, pSize, pSize);
        }
        c.restore();
      }

      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 188, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, hole.shields)) || "💥";
      c.fillText(`Size ${Math.round(hole.r)}  •  ${hearts}`, 24, 28);
      c.restore();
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
      onPointerUp
    };
  }
});
