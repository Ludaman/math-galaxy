// Mini-Game 2: Solar System Duel (Bouncing ship duel around planets & alien raiders)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "solar-duel",
  title: "Solar System Duel",
  icon: "🔫",
  tagline: "Ricochet your ship through planets & blast enemy space raiders!",
  controlsHint: "Drag to Steer • Tap to Shoot • WASD/Arrows + Space",
  create(ctx, api) {
    const stars = api.createStars(60);
    const keys = { left: false, right: false, up: false, down: false };

    let w = 360;
    let h = 520;
    let player = null;
    let bodies = [];
    let enemies = [];
    let playerShots = [];
    let enemyShots = [];
    let particles = [];
    let pickups = [];
    let score = 0;
    let wave = 1;
    let fireCooldown = 0;
    let pointerDown = false;
    let pointerStart = null;
    let pointerCur = null;
    let pointerMoved = false;

    function getWeaponColor() {
      const eq = api.getEquipped();
      const rewards = window.GAME_REWARDS;
      if (rewards && rewards.shipWeapons && eq && eq.shipWeaponId) {
        const wItem = rewards.shipWeapons.find((item) => item.id === eq.shipWeaponId);
        if (wItem && wItem.color) return wItem.color;
      }
      return "#38bdf8";
    }

    function buildSolarBodies() {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const minDim = Math.min(w, h);
      bodies = [
        {
          x: cx,
          y: cy,
          r: Math.max(24, minDim * 0.085),
          color: "#f59e0b",
          rim: "#fef08a",
          isSun: true,
          orbitR: 0,
          angle: 0,
          speed: 0
        },
        {
          x: cx,
          y: cy,
          r: Math.max(15, minDim * 0.048),
          color: "#38bdf8",
          rim: "#bae6fd",
          isSun: false,
          orbitR: minDim * 0.25,
          angle: 0.7,
          speed: 0.45
        },
        {
          x: cx,
          y: cy,
          r: Math.max(17, minDim * 0.055),
          color: "#a855f7",
          rim: "#e9d5ff",
          isSun: false,
          orbitR: minDim * 0.37,
          angle: 3.6,
          speed: -0.32
        }
      ];
      updateSolarBodies(0);
    }

    function updateSolarBodies(dt) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.orbitR > 0) {
          b.angle += b.speed * dt;
          b.x = cx + Math.cos(b.angle) * b.orbitR;
          b.y = cy + Math.sin(b.angle) * b.orbitR;
        } else {
          b.x = cx;
          b.y = cy;
        }
      }
    }

    function spawnWave(waveNum) {
      enemies = [];
      const count = Math.min(5, 1 + waveNum);
      for (let i = 0; i < count; i++) {
        const edge = i % 4;
        const ex = edge === 0 ? 40 : edge === 1 ? w - 40 : 60 + Math.random() * (w - 120);
        const ey = edge === 2 ? 40 : edge === 3 ? h - 40 : 60 + Math.random() * (h - 120);
        const ang = Math.random() * Math.PI * 2;
        const spd = 85 + waveNum * 12;
        enemies.push({
          x: ex,
          y: ey,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 19,
          hp: waveNum >= 3 && i === 0 ? 2 : 1,
          shootTimer: 1.2 + Math.random() * 1.3,
          telegraph: 0,
          aimAngle: 0,
          color: i % 2 === 0 ? "#f43f5e" : "#fb923c"
        });
      }
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 50 + Math.random() * 140;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 3,
          color,
          life: 0.4,
          maxLife: 0.4
        });
      }
    }

    function bounceOffBodiesAndWalls(ent, elasticity) {
      if (ent.x - ent.r < 8) {
        ent.x = 8 + ent.r;
        ent.vx = Math.abs(ent.vx) * elasticity;
      } else if (ent.x + ent.r > w - 8) {
        ent.x = w - 8 - ent.r;
        ent.vx = -Math.abs(ent.vx) * elasticity;
      }
      if (ent.y - ent.r < 8) {
        ent.y = 8 + ent.r;
        ent.vy = Math.abs(ent.vy) * elasticity;
      } else if (ent.y + ent.r > h - 8) {
        ent.y = h - 8 - ent.r;
        ent.vy = -Math.abs(ent.vy) * elasticity;
      }

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const dx = ent.x - b.x;
        const dy = ent.y - b.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minDist = ent.r + b.r;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          ent.x = b.x + nx * (minDist + 2);
          ent.y = b.y + ny * (minDist + 2);
          const dot = ent.vx * nx + ent.vy * ny;
          if (dot < 0) {
            ent.vx = (ent.vx - 2 * dot * nx) * elasticity;
            ent.vy = (ent.vy - 2 * dot * ny) * elasticity;
          }
          // Minimum crisp bounce push so ship springs away cleanly
          const bouncePush = 120;
          ent.vx += nx * bouncePush * 0.35;
          ent.vy += ny * bouncePush * 0.35;
          emitBurst(b.x + nx * b.r, b.y + ny * b.r, b.rim, 4);
        }
      }
    }

    function firePlayerShot(tx, ty) {
      if (fireCooldown > 0) return;
      let ang = player.angle;
      if (typeof tx === "number" && typeof ty === "number") {
        ang = Math.atan2(ty - player.y, tx - player.x);
      } else if (enemies.length > 0) {
        // Spacebar auto-aims toward nearest raider
        let best = enemies[0];
        let bestD = Infinity;
        for (let i = 0; i < enemies.length; i++) {
          const d = Math.hypot(enemies[i].x - player.x, enemies[i].y - player.y);
          if (d < bestD) {
            bestD = d;
            best = enemies[i];
          }
        }
        ang = Math.atan2(best.y - player.y, best.x - player.x);
      }
      player.angle = ang;
      fireCooldown = 0.22;
      playerShots.push({
        x: player.x + Math.cos(ang) * 24,
        y: player.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 480,
        vy: Math.sin(ang) * 480,
        r: 5,
        bounces: 1,
        life: 1.5,
        color: getWeaponColor()
      });
      // Snappy duel recoil impulse
      player.vx -= Math.cos(ang) * 48;
      player.vy -= Math.sin(ang) * 48;
      api.sound.click();
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      buildSolarBodies();
      player = {
        x: w * 0.5,
        y: h * 0.82,
        vx: 110,
        vy: -90,
        r: 20,
        angle: -Math.PI * 0.5,
        hp: 3,
        invuln: 0
      };
      enemies = [];
      playerShots = [];
      enemyShots = [];
      particles = [];
      pickups = [];
      score = 0;
      wave = 1;
      fireCooldown = 0;
      spawnWave(wave);
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      buildSolarBodies();
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
      if (key === "ArrowUp" || key === "w" || key === "W") keys.up = true;
      if (key === "ArrowDown" || key === "s" || key === "S") keys.down = true;
      if (key === " ") firePlayerShot();
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
      if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
      if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
    }

    function onPointerDown(x, y) {
      pointerDown = true;
      pointerStart = { x, y };
      pointerCur = { x, y };
      pointerMoved = false;
    }

    function onPointerMove(x, y) {
      if (!pointerDown || !pointerStart) return;
      pointerCur = { x, y };
      if (Math.hypot(x - pointerStart.x, y - pointerStart.y) > 12) {
        pointerMoved = true;
      }
    }

    function onPointerUp(x, y) {
      if (pointerDown && !pointerMoved) {
        firePlayerShot(x, y);
      }
      pointerDown = false;
      pointerStart = null;
      pointerCur = null;
      pointerMoved = false;
    }

    function update(dt) {
      updateSolarBodies(dt);
      fireCooldown = Math.max(0, fireCooldown - dt);
      player.invuln = Math.max(0, player.invuln - dt);

      let ax = 0;
      let ay = 0;
      if (keys.left) ax -= 1;
      if (keys.right) ax += 1;
      if (keys.up) ay -= 1;
      if (keys.down) ay += 1;
      if (pointerDown && pointerMoved && pointerCur && pointerStart) {
        const dx = pointerCur.x - pointerStart.x;
        const dy = pointerCur.y - pointerStart.y;
        const len = Math.hypot(dx, dy) || 1;
        ax = dx / len;
        ay = dy / len;
      }
      if (ax !== 0 || ay !== 0) {
        const mag = Math.hypot(ax, ay) || 1;
        player.vx += (ax / mag) * 430 * dt;
        player.vy += (ay / mag) * 430 * dt;
        player.angle = Math.atan2(ay, ax);
      } else if (Math.hypot(player.vx, player.vy) > 25) {
        player.angle = Math.atan2(player.vy, player.vx);
      }

      const speed = Math.hypot(player.vx, player.vy);
      if (speed > 290) {
        player.vx = (player.vx / speed) * 290;
        player.vy = (player.vy / speed) * 290;
      }
      player.vx *= 1 - Math.min(0.4, dt * 0.45);
      player.vy *= 1 - Math.min(0.4, dt * 0.45);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      bounceOffBodiesAndWalls(player, 1.02);

      // Update player duel bolts (ricochet once off walls/planets!)
      for (let i = playerShots.length - 1; i >= 0; i--) {
        const s = playerShots[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;

        let hitRemoved = false;
        if (s.x < 8 || s.x > w - 8) {
          if (s.bounces > 0) {
            s.vx = -s.vx;
            s.x = Math.max(8, Math.min(w - 8, s.x));
            s.bounces--;
          } else hitRemoved = true;
        }
        if (s.y < 8 || s.y > h - 8) {
          if (s.bounces > 0) {
            s.vy = -s.vy;
            s.y = Math.max(8, Math.min(h - 8, s.y));
            s.bounces--;
          } else hitRemoved = true;
        }
        for (let bi = 0; bi < bodies.length && !hitRemoved; bi++) {
          const b = bodies[bi];
          if (Math.hypot(s.x - b.x, s.y - b.y) < b.r + s.r) {
            emitBurst(s.x, s.y, b.rim, 4);
            hitRemoved = true;
          }
        }
        for (let ei = enemies.length - 1; ei >= 0 && !hitRemoved; ei--) {
          const en = enemies[ei];
          if (Math.hypot(s.x - en.x, s.y - en.y) < en.r + s.r) {
            hitRemoved = true;
            en.hp -= 1;
            emitBurst(en.x, en.y, en.color, 12);
            if (en.hp <= 0) {
              score += 50 * wave;
              api.sound.correct(wave);
              if (Math.random() < 0.25) {
                pickups.push({ x: en.x, y: en.y, r: 10, life: 8 });
              }
              enemies.splice(ei, 1);
            } else {
              api.sound.click();
            }
          }
        }
        if (hitRemoved || s.life <= 0) playerShots.splice(i, 1);
      }

      // Enemies bounce & duel back
      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        bounceOffBodiesAndWalls(en, 1.0);

        en.shootTimer -= dt;
        if (en.shootTimer <= 0.42 && en.telegraph === 0) {
          en.telegraph = 1;
          en.aimAngle = Math.atan2(player.y - en.y, player.x - en.x);
        }
        if (en.shootTimer <= 0) {
          en.shootTimer = Math.max(1.25, 2.5 - wave * 0.14) + Math.random() * 0.6;
          en.telegraph = 0;
          const ang = en.aimAngle || Math.atan2(player.y - en.y, player.x - en.x);
          enemyShots.push({
            x: en.x + Math.cos(ang) * 18,
            y: en.y + Math.sin(ang) * 18,
            vx: Math.cos(ang) * (205 + wave * 12),
            vy: Math.sin(ang) * (205 + wave * 12),
            r: 5,
            life: 2.8
          });
        }

        if (
          player.invuln <= 0 &&
          Math.hypot(en.x - player.x, en.y - player.y) < en.r + player.r - 4
        ) {
          player.hp -= 1;
          player.invuln = 1.4;
          api.sound.wrong();
          emitBurst(player.x, player.y, "#f87171", 14);
          // Push apart
          const ang = Math.atan2(player.y - en.y, player.x - en.x);
          player.vx = Math.cos(ang) * 220;
          player.vy = Math.sin(ang) * 220;
        }
      }

      for (let i = enemyShots.length - 1; i >= 0; i--) {
        const es = enemyShots[i];
        es.x += es.vx * dt;
        es.y += es.vy * dt;
        es.life -= dt;
        let dead = es.x < 4 || es.x > w - 4 || es.y < 4 || es.y > h - 4 || es.life <= 0;
        for (let bi = 0; bi < bodies.length && !dead; bi++) {
          if (Math.hypot(es.x - bodies[bi].x, es.y - bodies[bi].y) < bodies[bi].r + es.r) {
            dead = true;
            emitBurst(es.x, es.y, "#fb7185", 4);
          }
        }
        if (!dead && player.invuln <= 0 && Math.hypot(es.x - player.x, es.y - player.y) < player.r + es.r - 3) {
          dead = true;
          player.hp -= 1;
          player.invuln = 1.4;
          api.sound.wrong();
          emitBurst(player.x, player.y, "#f87171", 14);
        }
        if (dead) enemyShots.splice(i, 1);
      }

      for (let i = pickups.length - 1; i >= 0; i--) {
        const pk = pickups[i];
        pk.life -= dt;
        if (Math.hypot(pk.x - player.x, pk.y - player.y) < player.r + pk.r) {
          player.hp = Math.min(3, player.hp + 1);
          score += 20;
          api.sound.unlock();
          emitBurst(pk.x, pk.y, "#4ade80", 10);
          pickups.splice(i, 1);
        } else if (pk.life <= 0) {
          pickups.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      if (enemies.length === 0) {
        wave += 1;
        score += 100;
        api.sound.unlock();
        spawnWave(wave);
      }

      api.setScore(score);

      if (player.hp <= 0) {
        api.endRun(score, `Reached Wave ${wave} in the Solar System Duel!`);
      }
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, 0);

      // Orbit rings & solar rim
      const cx = width * 0.5;
      const cy = height * 0.5;
      c.save();
      c.strokeStyle = "rgba(148, 163, 184, 0.16)";
      c.lineWidth = 1.5;
      for (let i = 1; i < bodies.length; i++) {
        c.beginPath();
        c.arc(cx, cy, bodies[i].orbitR, 0, Math.PI * 2);
        c.stroke();
      }
      c.strokeStyle = "rgba(56, 189, 248, 0.35)";
      c.lineWidth = 3;
      c.strokeRect(8, 8, width - 16, height - 16);
      c.restore();

      // Sun & planets
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        c.save();
        if (b.isSun) {
          const glow = c.createRadialGradient(b.x, b.y, b.r * 0.3, b.x, b.y, b.r * 2);
          glow.addColorStop(0, "rgba(253, 224, 71, 0.55)");
          glow.addColorStop(1, "rgba(245, 158, 11, 0)");
          c.fillStyle = glow;
          c.beginPath();
          c.arc(b.x, b.y, b.r * 2, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = b.color;
        c.strokeStyle = b.rim;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();
      }

      for (let i = 0; i < pickups.length; i++) {
        const pk = pickups[i];
        c.save();
        c.fillStyle = "#4ade80";
        c.beginPath();
        c.arc(pk.x, pk.y, pk.r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#052e16";
        c.font = "bold 12px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("+", pk.x, pk.y + 0.5);
        c.restore();
      }

      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        c.save();
        c.translate(en.x, en.y);
        if (en.telegraph) {
          c.strokeStyle = "#fde047";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, 0, en.r + 7, 0, Math.PI * 2);
          c.stroke();
        }
        c.fillStyle = en.color;
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(0, 0, en.r, en.r * 0.65, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#bae6fd";
        c.beginPath();
        c.arc(0, -4, en.r * 0.42, Math.PI, 0);
        c.fill();
        c.restore();
      }

      for (let i = 0; i < playerShots.length; i++) {
        const s = playerShots[i];
        c.fillStyle = s.color;
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 0; i < enemyShots.length; i++) {
        const es = enemyShots[i];
        c.fillStyle = "#fb7185";
        c.beginPath();
        c.arc(es.x, es.y, es.r, 0, Math.PI * 2);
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

      if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
        const shipImg = api.getSprite("ship");
        c.save();
        c.translate(player.x, player.y);
        c.rotate(player.angle);
        if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
          c.drawImage(shipImg, -30, -19, 60, 38);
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

      // Shield hearts + Wave HUD
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 178, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, player.hp)) || "💥";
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
