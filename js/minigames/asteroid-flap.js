// Mini-Game 3: Flappy Asteroid Run (Flappy Bird mimic with your Space Ship)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "asteroid-flap",
  title: "Flappy Asteroid Run",
  icon: "☄️",
  tagline: "Tap to boost your Star Ship through flying asteroid-belt gates!",
  controlsHint: "Tap / Click / Space / ↑ to Boost",
  create(ctx, api) {
    const GRAVITY = 1120;
    const FLAP_IMPULSE = -395;

    const stars = api.createStars(55);
    let w = 360;
    let h = 520;
    let ship = null;
    let gates = [];
    let particles = [];
    let score = 0;
    let scrollX = 0;
    let started = false;
    let spawnTimer = 0;

    function spawnGate() {
      const gapH = Math.max(122, 166 - Math.min(40, score * 1.4));
      const margin = 56;
      const minCenter = margin + gapH * 0.5;
      const maxCenter = Math.max(minCenter + 10, h - margin - gapH * 0.5);
      const gapY = minCenter + Math.random() * (maxCenter - minCenter);
      gates.push({
        x: w + 40,
        w: 56,
        gapY,
        gapH,
        passed: false,
        hasCoin: Math.random() < 0.55,
        coinCollected: false
      });
    }

    function emitTrail(x, y, count, color) {
      for (let i = 0; i < count; i++) {
        particles.push({
          x,
          y: y + (Math.random() - 0.5) * 10,
          vx: -80 - Math.random() * 90,
          vy: (Math.random() - 0.5) * 60,
          r: 2.5 + Math.random() * 2.5,
          color: color || "#38bdf8",
          life: 0.35,
          maxLife: 0.35
        });
      }
    }

    function flap() {
      started = true;
      ship.vy = FLAP_IMPULSE;
      api.sound.click();
      emitTrail(ship.x - 18, ship.y + 2, 6, "#fde047");
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      ship = {
        x: Math.min(115, w * 0.28),
        y: h * 0.48,
        vy: 0,
        r: 16
      };
      gates = [];
      particles = [];
      score = 0;
      scrollX = 0;
      started = false;
      spawnTimer = 0.35;
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (ship) ship.x = Math.min(115, w * 0.28);
    }

    function onKeyDown(key) {
      if (key === " " || key === "ArrowUp" || key === "w" || key === "W") {
        flap();
      }
    }

    function onPointerDown() {
      flap();
    }

    function update(dt) {
      const speed = 155 + Math.min(90, score * 2.2);
      scrollX += speed * dt;

      if (!started) {
        ship.y = h * 0.48 + Math.sin(scrollX * 0.03) * 8;
        return;
      }

      ship.vy += GRAVITY * dt;
      ship.y += ship.vy * dt;

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnGate();
        spawnTimer = Math.max(1.25, 1.85 - Math.min(0.45, score * 0.015));
      }

      for (let i = gates.length - 1; i >= 0; i--) {
        const g = gates[i];
        g.x -= speed * dt;

        const topBottom = g.gapY - g.gapH * 0.5;
        const botTop = g.gapY + g.gapH * 0.5;

        if (!g.passed && g.x + g.w < ship.x) {
          g.passed = true;
          score += 1;
          api.sound.correct(score);
          api.setScore(score);
        }

        if (g.hasCoin && !g.coinCollected) {
          const cx = g.x + g.w * 0.5;
          if (Math.hypot(ship.x - cx, ship.y - g.gapY) < ship.r + 13) {
            g.coinCollected = true;
            score += 3;
            api.sound.unlock();
            emitTrail(cx, g.gapY, 10, "#facc15");
            api.setScore(score);
          }
        }

        // Forgiving circular vs rect overlap
        const hitHoriz = ship.x + ship.r - 2 > g.x && ship.x - ship.r + 2 < g.x + g.w;
        if (hitHoriz && (ship.y - ship.r + 2 < topBottom || ship.y + ship.r - 2 > botTop)) {
          api.sound.wrong();
          api.endRun(score, "Crashed into the asteroid belt!");
          return;
        }

        if (g.x + g.w < -40) gates.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      if (ship.y - ship.r < 0) {
        ship.y = ship.r;
        ship.vy = 40;
      } else if (ship.y + ship.r > h) {
        api.sound.wrong();
        api.endRun(score, "Drifted out of the flight lane!");
      }
    }

    function drawAsteroidPillar(c, x, y, width, height, alignBottom) {
      if (height <= 0) return;
      c.save();
      const grad = c.createLinearGradient(x, 0, x + width, 0);
      grad.addColorStop(0, "#475569");
      grad.addColorStop(0.5, "#64748b");
      grad.addColorStop(1, "#334155");
      c.fillStyle = grad;
      c.strokeStyle = "#94a3b8";
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(x, y, width, height, alignBottom ? [14, 14, 4, 4] : [4, 4, 14, 14]);
      c.fill();
      c.stroke();

      c.fillStyle = "rgba(15, 23, 42, 0.35)";
      const rows = Math.max(1, Math.floor(height / 44));
      for (let r = 0; r < rows; r++) {
        c.beginPath();
        c.arc(x + width * (r % 2 === 0 ? 0.35 : 0.65), y + 22 + r * 42, 6, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    function draw(c, width, height) {
      // Horizontal star drift effect mapped via drawStarfield
      api.drawStarfield(c, width, height, stars, scrollX * 0.15);

      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        const topH = Math.max(0, g.gapY - g.gapH * 0.5);
        const botY = g.gapY + g.gapH * 0.5;
        drawAsteroidPillar(c, g.x, -4, g.w, topH + 4, false);
        drawAsteroidPillar(c, g.x, botY, g.w, height - botY + 4, true);

        if (g.hasCoin && !g.coinCollected) {
          const cx = g.x + g.w * 0.5;
          c.save();
          c.fillStyle = "#facc15";
          c.strokeStyle = "#fef08a";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(cx, g.gapY, 11, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = "#713f12";
          c.font = "bold 12px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("★", cx, g.gapY + 0.5);
          c.restore();
        }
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

      const shipImg = api.getSprite("ship");
      const tilt = Math.max(-0.45, Math.min(0.65, ship.vy / 650));
      c.save();
      c.translate(ship.x, ship.y);
      c.rotate(tilt);
      if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
        c.drawImage(shipImg, -32, -20, 64, 40);
      } else {
        c.fillStyle = "#38bdf8";
        c.beginPath();
        c.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      if (!started) {
        c.save();
        c.fillStyle = "rgba(15, 23, 42, 0.78)";
        c.strokeStyle = "#38bdf8";
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(width * 0.5 - 118, height * 0.64, 236, 46, 14);
        c.fill();
        c.stroke();
        c.fillStyle = "#f8fafc";
        c.font = "bold 15px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("Tap or press Space to launch!", width * 0.5, height * 0.64 + 23);
        c.restore();
      }
    }

    return {
      init,
      update,
      draw,
      onResize,
      onKeyDown,
      onPointerDown
    };
  }
});
