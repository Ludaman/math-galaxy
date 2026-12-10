// Mini-Game 4: Space Brick Breaker (Paddle-and-orb asteroid block breaker)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "brick-breaker",
  title: "Space Brick Breaker",
  icon: "🧱",
  tagline: "Bounce energy orbs off your Ship to shatter asteroid blocks!",
  controlsHint: "Drag Left/Right • Tap to Launch • ← → / Space",
  create(ctx, api) {
    const stars = api.createStars(55);
    const keys = { left: false, right: false };

    let w = 360;
    let h = 520;
    let paddle = null;
    let balls = [];
    let bricks = [];
    let powerups = [];
    let particles = [];
    let score = 0;
    let level = 1;
    let shields = 3;
    let wideTimer = 0;
    let pointerActive = false;
    let pointerX = null;

    const ROW_COLORS = ["#f43f5e", "#fb923c", "#facc15", "#4ade80", "#38bdf8", "#a855f7"];

    function getLaserColor() {
      const eq = api.getEquipped();
      const rewards = window.GAME_REWARDS;
      if (rewards && rewards.shipWeapons && eq && eq.shipWeaponId) {
        const wItem = rewards.shipWeapons.find((item) => item.id === eq.shipWeaponId);
        if (wItem && wItem.color) return wItem.color;
      }
      return "#38bdf8";
    }

    function buildLevel(lvl) {
      bricks = [];
      const cols = w < 420 ? 6 : 8;
      const rows = Math.min(6, 3 + lvl);
      const marginX = 14;
      const gap = 6;
      const brickW = (w - marginX * 2 - gap * (cols - 1)) / cols;
      const brickH = 20;
      const startY = 58;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isArmored = lvl >= 2 && r === 0 && (c + r) % 2 === 0;
          const isStar = !isArmored && Math.random() < 0.14;
          bricks.push({
            x: marginX + c * (brickW + gap),
            y: startY + r * (brickH + gap),
            w: brickW,
            h: brickH,
            hp: isArmored ? 2 : 1,
            maxHp: isArmored ? 2 : 1,
            color: ROW_COLORS[r % ROW_COLORS.length],
            isStar
          });
        }
      }
    }

    function resetBallDocked() {
      balls = [
        {
          x: paddle.x,
          y: paddle.y - 16,
          vx: 165 * (Math.random() < 0.5 ? -1 : 1),
          vy: -290,
          r: 8,
          stuck: true
        }
      ];
    }

    function launchStuckBalls() {
      let launched = false;
      for (let i = 0; i < balls.length; i++) {
        if (balls[i].stuck) {
          balls[i].stuck = false;
          api.sound.click();
          launched = true;
        }
      }
      return launched;
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 120;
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
      score = 0;
      level = 1;
      shields = 3;
      wideTimer = 0;
      powerups = [];
      particles = [];
      paddle = {
        x: w * 0.5,
        y: h - 42,
        baseW: Math.min(112, Math.max(82, w * 0.25)),
        w: Math.min(112, Math.max(82, w * 0.25)),
        h: 16
      };
      buildLevel(level);
      resetBallDocked();
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (paddle) {
        paddle.y = h - 42;
        paddle.baseW = Math.min(112, Math.max(82, w * 0.25));
        paddle.x = Math.max(paddle.w * 0.5 + 8, Math.min(w - paddle.w * 0.5 - 8, paddle.x));
      }
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = true;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = true;
      if (key === " " || key === "ArrowUp") launchStuckBalls();
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function onPointerDown(x) {
      pointerActive = true;
      pointerX = x;
      launchStuckBalls();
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
      if (wideTimer > 0) {
        wideTimer = Math.max(0, wideTimer - dt);
      }
      paddle.w = wideTimer > 0 ? paddle.baseW * 1.45 : paddle.baseW;

      if (keys.left && !keys.right) paddle.x -= 420 * dt;
      else if (keys.right && !keys.left) paddle.x += 420 * dt;
      else if (pointerActive && pointerX !== null) {
        paddle.x += (pointerX - paddle.x) * Math.min(1, dt * 18);
      }
      paddle.x = Math.max(paddle.w * 0.5 + 8, Math.min(w - paddle.w * 0.5 - 8, paddle.x));

      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (b.stuck) {
          b.x = paddle.x;
          b.y = paddle.y - 16;
          continue;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x - b.r < 6) {
          b.x = 6 + b.r;
          b.vx = Math.abs(b.vx);
        } else if (b.x + b.r > w - 6) {
          b.x = w - 6 - b.r;
          b.vx = -Math.abs(b.vx);
        }
        if (b.y - b.r < 6) {
          b.y = 6 + b.r;
          b.vy = Math.abs(b.vy);
        }

        // Paddle bounce
        const padLeft = paddle.x - paddle.w * 0.5;
        const padRight = paddle.x + paddle.w * 0.5;
        const padTop = paddle.y - paddle.h * 0.5;
        if (
          b.vy > 0 &&
          b.x + b.r >= padLeft &&
          b.x - b.r <= padRight &&
          b.y + b.r >= padTop &&
          b.y - b.r <= paddle.y + paddle.h
        ) {
          const hitNorm = Math.max(-1, Math.min(1, (b.x - paddle.x) / (paddle.w * 0.5)));
          const speed = Math.min(460, Math.hypot(b.vx, b.vy) + 4);
          const ang = hitNorm * 1.15;
          b.vx = Math.sin(ang) * speed;
          b.vy = -Math.abs(Math.cos(ang) * speed);
          b.y = padTop - b.r - 1;
          api.sound.click();
          emitBurst(b.x, padTop, getLaserColor(), 5);
        }

        // Brick collisions
        for (let bi = bricks.length - 1; bi >= 0; bi--) {
          const br = bricks[bi];
          const closestX = Math.max(br.x, Math.min(b.x, br.x + br.w));
          const closestY = Math.max(br.y, Math.min(b.y, br.y + br.h));
          const dx = b.x - closestX;
          const dy = b.y - closestY;
          if (dx * dx + dy * dy <= b.r * b.r) {
            if (Math.abs(dx) > Math.abs(dy)) b.vx = -b.vx;
            else b.vy = -b.vy;

            br.hp -= 1;
            if (br.hp <= 0) {
              score += br.isStar ? 35 : 15;
              api.sound.correct(level);
              emitBurst(br.x + br.w * 0.5, br.y + br.h * 0.5, br.color, 10);
              if (br.isStar || Math.random() < 0.14) {
                powerups.push({
                  x: br.x + br.w * 0.5,
                  y: br.y + br.h * 0.5,
                  vy: 145,
                  r: 12,
                  kind: Math.random() < 0.5 ? "multi" : "wide"
                });
              }
              bricks.splice(bi, 1);
            } else {
              score += 5;
              api.sound.click();
              emitBurst(closestX, closestY, "#e2e8f0", 5);
            }
            break;
          }
        }

        if (b.y - b.r > h + 18) {
          balls.splice(i, 1);
        }
      }

      if (balls.length === 0) {
        shields -= 1;
        api.sound.wrong();
        if (shields <= 0) {
          api.endRun(score, `Shattered blocks through Sector ${level}!`);
          return;
        }
        resetBallDocked();
      }

      for (let i = powerups.length - 1; i >= 0; i--) {
        const pu = powerups[i];
        pu.y += pu.vy * dt;
        const caught =
          Math.abs(pu.x - paddle.x) < paddle.w * 0.5 + pu.r &&
          Math.abs(pu.y - paddle.y) < paddle.h + pu.r;
        if (caught) {
          api.sound.unlock();
          if (pu.kind === "wide") {
            wideTimer = 10;
          } else if (balls.length < 4 && balls.length > 0) {
            const src = balls[0];
            balls.push({
              x: src.x,
              y: src.y,
              vx: -src.vx || 180,
              vy: src.vy || -260,
              r: src.r,
              stuck: false
            });
          }
          powerups.splice(i, 1);
        } else if (pu.y > h + 24) {
          powerups.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      if (bricks.length === 0) {
        level += 1;
        score += 100;
        api.sound.unlock();
        buildLevel(level);
        resetBallDocked();
      }

      api.setScore(score);
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, 0);

      for (let i = 0; i < bricks.length; i++) {
        const br = bricks[i];
        c.save();
        c.fillStyle = br.color;
        c.strokeStyle = br.hp > 1 ? "#f8fafc" : "rgba(255,255,255,0.45)";
        c.lineWidth = br.hp > 1 ? 2.5 : 1.5;
        c.beginPath();
        c.roundRect(br.x, br.y, br.w, br.h, 6);
        c.fill();
        c.stroke();
        if (br.isStar) {
          c.fillStyle = "#fff";
          c.font = "bold 12px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("★", br.x + br.w * 0.5, br.y + br.h * 0.5 + 0.5);
        }
        c.restore();
      }

      for (let i = 0; i < powerups.length; i++) {
        const pu = powerups[i];
        c.save();
        c.fillStyle = pu.kind === "multi" ? "#38bdf8" : "#4ade80";
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(pu.x - 16, pu.y - 10, 32, 20, 10);
        c.fill();
        c.stroke();
        c.fillStyle = "#0f172a";
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(pu.kind === "multi" ? "x2" : "↔", pu.x, pu.y + 0.5);
        c.restore();
      }

      // Paddle shield + equipped Ship
      const orbColor = getLaserColor();
      c.save();
      c.fillStyle = wideTimer > 0 ? "#4ade80" : orbColor;
      c.strokeStyle = "#f8fafc";
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(paddle.x - paddle.w * 0.5, paddle.y - paddle.h * 0.5, paddle.w, paddle.h, 8);
      c.fill();
      c.stroke();

      const shipImg = api.getSprite("ship");
      if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
        c.save();
        c.translate(paddle.x, paddle.y + 12);
        c.rotate(-Math.PI * 0.5);
        c.drawImage(shipImg, -20, -13, 40, 26);
        c.restore();
      }
      c.restore();

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        c.save();
        c.fillStyle = "#fef08a";
        c.strokeStyle = orbColor;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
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

      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 178, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const shieldIcons = "🛡️".repeat(Math.max(0, shields)) || "💥";
      c.fillText(`Sector ${level}  •  ${shieldIcons}`, 24, 28);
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
