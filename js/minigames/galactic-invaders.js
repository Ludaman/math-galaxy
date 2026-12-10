// Mini-Game 6: Galactic Invaders (Galaga / Space Invaders mimic)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "galactic-invaders",
  title: "Galactic Invaders",
  icon: "👾",
  tagline: "Slide your Ship and blast descending alien squadrons!",
  controlsHint: "Drag Left/Right • Auto-Fire + Tap/Space Boost • ← →",
  create(ctx, api) {
    const stars = api.createStars(60);
    const keys = { left: false, right: false };

    let w = 360;
    let h = 520;
    let ship = null;
    let aliens = [];
    let bolts = [];
    let enemyBolts = [];
    let particles = [];
    let score = 0;
    let wave = 1;
    let swarmDir = 1;
    let fireTimer = 0;
    let pointerActive = false;
    let pointerX = null;

    function getLaserColor() {
      const eq = api.getEquipped();
      const rewards = window.GAME_REWARDS;
      if (rewards && rewards.shipWeapons && eq && eq.shipWeaponId) {
        const wItem = rewards.shipWeapons.find((item) => item.id === eq.shipWeaponId);
        if (wItem && wItem.color) return wItem.color;
      }
      return "#38bdf8";
    }

    function spawnSquadron(waveNum) {
      aliens = [];
      const cols = w < 420 ? 5 : 7;
      const rows = Math.min(4, 2 + Math.floor((waveNum + 1) / 2));
      const formationW = Math.min(250, Math.max(160, w * 0.62));
      const startX = (w - formationW) * 0.5;
      const spacingX = formationW / Math.max(1, cols - 1);
      const colors = ["#a855f7", "#f43f5e", "#fb923c", "#34d399"];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          aliens.push({
            x: startX + c * spacingX,
            y: 52 + r * 34,
            r: 14,
            hp: r === 0 && waveNum >= 2 ? 2 : 1,
            color: colors[r % colors.length],
            bobOffset: c * 0.5 + r
          });
        }
      }
      swarmDir = 1;
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 130;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 2.5,
          color,
          life: 0.38,
          maxLife: 0.38
        });
      }
    }

    function fireBolt(bonusSpread) {
      const color = getLaserColor();
      bolts.push({ x: ship.x, y: ship.y - 24, vx: 0, vy: -540, r: 4, color });
      if (bonusSpread) {
        bolts.push({ x: ship.x - 10, y: ship.y - 20, vx: -55, vy: -520, r: 3.5, color });
        bolts.push({ x: ship.x + 10, y: ship.y - 20, vx: 55, vy: -520, r: 3.5, color });
      }
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      ship = { x: w * 0.5, y: h - 46, r: 19, shields: 3, invuln: 0 };
      bolts = [];
      enemyBolts = [];
      particles = [];
      score = 0;
      wave = 1;
      fireTimer = 0.12;
      spawnSquadron(wave);
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (ship) {
        ship.y = h - 46;
        ship.x = Math.max(26, Math.min(w - 26, ship.x));
      }
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
      if (key === " ") {
        fireBolt(false);
        api.sound.click();
      }
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function onPointerDown(x) {
      pointerActive = true;
      pointerX = x;
      fireBolt(false);
    }

    function onPointerMove(x) {
      if (!pointerActive) return;
      pointerX = x;
    }

    function onPointerUp() {
      pointerActive = false;
      pointerX = null;
    }

    function update(dt) {
      ship.invuln = Math.max(0, ship.invuln - dt);

      if (keys.left && !keys.right) ship.x -= 340 * dt;
      else if (keys.right && !keys.left) ship.x += 340 * dt;
      else if (pointerActive && pointerX !== null) {
        ship.x += (pointerX - ship.x) * Math.min(1, dt * 16);
      }
      ship.x = Math.max(24, Math.min(w - 24, ship.x));

      fireTimer -= dt;
      if (fireTimer <= 0) {
        fireBolt(false);
        fireTimer = Math.max(0.16, 0.23 - wave * 0.01);
      }

      const speedX = (28 + Math.min(36, wave * 6)) * swarmDir;
      let hitWall = false;
      for (let i = 0; i < aliens.length; i++) {
        const a = aliens[i];
        a.x += speedX * dt;
        a.bobOffset += dt * 4;
        if ((swarmDir > 0 && a.x + a.r >= w - 12) || (swarmDir < 0 && a.x - a.r <= 12)) {
          hitWall = true;
        }
      }
      if (hitWall) {
        swarmDir = -swarmDir;
        for (let i = 0; i < aliens.length; i++) {
          aliens[i].x += swarmDir * 2;
          aliens[i].y += 12;
          if (aliens[i].y + aliens[i].r >= ship.y - 16) {
            api.sound.wrong();
            api.endRun(score, `Squadron reached your flight deck on Wave ${wave}!`);
            return;
          }
        }
      }

      // Enemy plasma drops
      if (aliens.length > 0 && Math.random() < dt * (0.55 + wave * 0.25)) {
        const shooter = aliens[Math.floor(Math.random() * aliens.length)];
        enemyBolts.push({
          x: shooter.x,
          y: shooter.y + 12,
          vy: 145 + wave * 12,
          r: 4.5
        });
      }

      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        let hit = false;
        for (let ai = aliens.length - 1; ai >= 0; ai--) {
          const a = aliens[ai];
          if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + b.r) {
            hit = true;
            a.hp -= 1;
            emitBurst(a.x, a.y, a.color, 9);
            if (a.hp <= 0) {
              score += 25 * wave;
              api.sound.correct(wave);
              aliens.splice(ai, 1);
            } else {
              api.sound.click();
            }
            break;
          }
        }
        if (hit || b.y < -12) bolts.splice(i, 1);
      }

      for (let i = enemyBolts.length - 1; i >= 0; i--) {
        const eb = enemyBolts[i];
        eb.y += eb.vy * dt;
        if (
          ship.invuln <= 0 &&
          Math.hypot(eb.x - ship.x, eb.y - ship.y) < ship.r + eb.r - 2
        ) {
          ship.shields -= 1;
          ship.invuln = 1.3;
          api.sound.wrong();
          emitBurst(ship.x, ship.y, "#f87171", 12);
          enemyBolts.splice(i, 1);
          if (ship.shields <= 0) {
            api.endRun(score, `Defeated ${wave - 1} alien waves!`);
            return;
          }
          continue;
        }
        if (eb.y > h + 16) enemyBolts.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      if (aliens.length === 0) {
        wave += 1;
        score += 100;
        api.sound.unlock();
        spawnSquadron(wave);
      }

      api.setScore(score);
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, 0);

      for (let i = 0; i < aliens.length; i++) {
        const a = aliens[i];
        const ay = a.y + Math.sin(a.bobOffset) * 3;
        c.save();
        c.translate(a.x, ay);
        c.fillStyle = a.color;
        c.strokeStyle = a.hp > 1 ? "#fef08a" : "#fff";
        c.lineWidth = a.hp > 1 ? 2.5 : 1.6;
        c.beginPath();
        c.ellipse(0, 0, a.r, a.r * 0.72, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#0f172a";
        c.beginPath();
        c.arc(-4.5, -1, 2.3, 0, Math.PI * 2);
        c.arc(4.5, -1, 2.3, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      for (let i = 0; i < bolts.length; i++) {
        const b = bolts[i];
        c.fillStyle = b.color;
        c.beginPath();
        c.roundRect(b.x - 2.5, b.y - 8, 5, 14, 2.5);
        c.fill();
      }

      for (let i = 0; i < enemyBolts.length; i++) {
        const eb = enemyBolts[i];
        c.fillStyle = "#fb7185";
        c.beginPath();
        c.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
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
      c.globalAlpha = 1;

      if (ship.invuln <= 0 || Math.floor(ship.invuln * 16) % 2 === 0) {
        const shipImg = api.getSprite("ship");
        c.save();
        c.translate(ship.x, ship.y);
        c.rotate(-Math.PI * 0.5);
        if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
          c.drawImage(shipImg, -28, -18, 56, 36);
        } else {
          c.fillStyle = "#38bdf8";
          c.beginPath();
          c.moveTo(20, 0);
          c.lineTo(-14, -12);
          c.lineTo(-14, 12);
          c.closePath();
          c.fill();
        }
        c.restore();
      }

      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 178, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, ship.shields)) || "💥";
      c.fillText(`Wave ${wave}  •  ${hearts}`, 24, 28);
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
