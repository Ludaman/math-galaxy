// Mini-Game 7: Meteor Coin Frenzy (Catch Star Coins & Dodge Fiery Meteors)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "comet-catcher",
  title: "Meteor Coin Frenzy",
  icon: "🌟",
  tagline: "Collect raining Star Coins for combo multipliers while dodging red meteors!",
  controlsHint: "Drag Left/Right • Tap Sides • ← → / A D",
  create(ctx, api) {
    const stars = api.createStars(55);
    const keys = { left: false, right: false };

    let w = 360;
    let h = 520;
    let ship = null;
    let drops = [];
    let particles = [];
    let score = 0;
    let combo = 1;
    let coinsCaught = 0;
    let spawnTimer = 0;
    let elapsed = 0;
    let pointerActive = false;
    let pointerX = null;

    function spawnDrop() {
      const meteorChance = Math.min(0.42, 0.22 + elapsed * 0.004);
      const roll = Math.random();
      const kind = roll < meteorChance ? "meteor" : roll > 0.88 ? "gem" : "coin";
      drops.push({
        x: 24 + Math.random() * Math.max(40, w - 48),
        y: -22,
        vy:
          kind === "meteor"
            ? 210 + Math.min(180, elapsed * 3) + Math.random() * 65
            : 165 + Math.min(120, elapsed * 2) + Math.random() * 50,
        vx: (Math.random() - 0.5) * 40,
        r: kind === "meteor" ? 16 : kind === "gem" ? 13 : 11,
        kind,
        rot: Math.random() * Math.PI * 2
      });
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 125;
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

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      ship = { x: w * 0.5, y: h - 50, r: 22, shields: 3, invuln: 0, tilt: 0 };
      drops = [];
      particles = [];
      score = 0;
      combo = 1;
      coinsCaught = 0;
      spawnTimer = 0.2;
      elapsed = 0;
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (ship) {
        ship.y = h - 50;
        ship.x = Math.max(24, Math.min(w - 24, ship.x));
      }
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function onPointerDown(x) {
      pointerActive = true;
      pointerX = x;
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
      elapsed += dt;
      ship.invuln = Math.max(0, ship.invuln - dt);

      const prevX = ship.x;
      if (keys.left && !keys.right) ship.x -= 370 * dt;
      else if (keys.right && !keys.left) ship.x += 370 * dt;
      else if (pointerActive && pointerX !== null) {
        ship.x += (pointerX - ship.x) * Math.min(1, dt * 16);
      }
      ship.x = Math.max(24, Math.min(w - 24, ship.x));
      const dx = ship.x - prevX;
      ship.tilt = Math.max(-0.35, Math.min(0.35, dx * 0.03));

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnDrop();
        spawnTimer = Math.max(0.26, 0.62 - elapsed * 0.006);
      }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += dt * 3;
        if (d.x < d.r || d.x > w - d.r) d.vx = -d.vx;

        const dist = Math.hypot(d.x - ship.x, d.y - ship.y);
        if (dist < ship.r + d.r) {
          if (d.kind === "meteor") {
            if (ship.invuln <= 0) {
              ship.shields -= 1;
              ship.invuln = 1.25;
              combo = 1;
              api.sound.wrong();
              emitBurst(ship.x, ship.y, "#f87171", 14);
              drops.splice(i, 1);
              if (ship.shields <= 0) {
                api.endRun(score, `Caught ${coinsCaught} space stars & gems!`);
                return;
              }
              continue;
            }
          } else {
            coinsCaught += 1;
            const base = d.kind === "gem" ? 30 : 10;
            score += base * combo;
            combo = Math.min(5, combo + (coinsCaught % 4 === 0 ? 1 : 0));
            if (d.kind === "gem") api.sound.unlock();
            else api.sound.correct(combo);
            emitBurst(d.x, d.y, d.kind === "gem" ? "#38bdf8" : "#facc15", 10);
            api.setScore(score);
            drops.splice(i, 1);
            continue;
          }
        }

        if (d.y > h + 28) drops.splice(i, 1);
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
      api.drawStarfield(c, width, height, stars, elapsed * 45);

      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        c.save();
        c.translate(d.x, d.y);
        c.rotate(d.rot);
        if (d.kind === "meteor") {
          c.fillStyle = "#ef4444";
          c.strokeStyle = "#fca5a5";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, 0, d.r, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = "#7f1d1d";
          c.beginPath();
          c.arc(-4, -3, 3.5, 0, Math.PI * 2);
          c.arc(4, 3, 2.5, 0, Math.PI * 2);
          c.fill();
        } else if (d.kind === "gem") {
          c.fillStyle = "#38bdf8";
          c.strokeStyle = "#e0f2fe";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(0, -d.r);
          c.lineTo(d.r, 0);
          c.lineTo(0, d.r);
          c.lineTo(-d.r, 0);
          c.closePath();
          c.fill();
          c.stroke();
        } else {
          c.fillStyle = "#facc15";
          c.strokeStyle = "#fef08a";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, 0, d.r, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = "#713f12";
          c.font = "bold 11px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("★", 0, 0.5);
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

      if (ship.invuln <= 0 || Math.floor(ship.invuln * 16) % 2 === 0) {
        const shipImg = api.getSprite("ship");
        c.save();
        c.translate(ship.x, ship.y);
        c.rotate(-Math.PI * 0.5 + ship.tilt);
        if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
          c.drawImage(shipImg, -30, -19, 60, 38);
        } else {
          c.fillStyle = "#38bdf8";
          c.beginPath();
          c.arc(0, 0, ship.r, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 192, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, ship.shields)) || "💥";
      c.fillText(`${hearts}  •  x${combo} Combo`, 24, 28);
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
