// Mini-Game 1: Astro Pet Jump (Vertical bouncing on falling small asteroids)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "pet-jump",
  title: "Astro Pet Jump",
  icon: "🐾",
  supportsTilt: true,
  tagline: "Bounce your Space Pet up falling asteroids and boost comets!",
  controlsHint: "Tilt Phone • Drag Left/Right • ← → / A D",
  create(ctx, api) {
    const GRAVITY = 1040;
    const JUMP_VEL = -575;
    const BOOST_VEL = -875;

    const stars = api.createStars(55);
    const keys = { left: false, right: false };

    let w = 360;
    let h = 520;
    let pet = null;
    let platforms = [];
    let coins = [];
    let particles = [];
    let score = 0;
    let maxClimb = 0;
    let bonusPoints = 0;
    let cameraScroll = 0;
    let pointerActive = false;
    let pointerTargetX = null;
    let touchSteerDir = 0;
    let tiltGamma = 0;
    let hasTiltData = false;

    function spawnPlatform(y, kindOverride) {
      const platW = kindOverride === "base" ? Math.min(180, w * 0.5) : 64 + Math.random() * 20;
      const platH = 16;
      const roll = Math.random();
      const kind =
        kindOverride ||
        (roll < 0.14 ? "boost" : roll < 0.34 ? "mover" : roll < 0.48 ? "crumble" : "normal");
      const plat = {
        x: kindOverride === "base" ? w * 0.5 - platW * 0.5 : 14 + Math.random() * Math.max(20, w - platW - 28),
        y,
        w: platW,
        h: platH,
        kind,
        vx: kind === "mover" ? (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 45) : 0,
        fallSpeed: kindOverride === "base" ? 6 : 16 + Math.min(28, maxClimb * 0.008) + Math.random() * 14,
        cracked: false,
        bounceTimer: 0
      };
      platforms.push(plat);

      if (!kindOverride && Math.random() < 0.3) {
        coins.push({
          x: plat.x + plat.w * 0.5,
          y: plat.y - 26,
          r: 10,
          collected: false,
          bob: Math.random() * Math.PI * 2
        });
      }
    }

    function emitPuffs(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 110;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45,
          maxLife: 0.45,
          r: 2 + Math.random() * 3,
          color
        });
      }
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      platforms = [];
      coins = [];
      particles = [];
      score = 0;
      maxClimb = 0;
      bonusPoints = 0;
      cameraScroll = 0;
      tiltGamma = 0;
      hasTiltData = false;

      pet = {
        x: w * 0.5,
        y: h - 92,
        vx: 0,
        vy: JUMP_VEL * 0.85,
        r: 24,
        facing: 1,
        squash: 0
      };

      spawnPlatform(h - 46, "base");
      let py = h - 125;
      while (py > -120) {
        spawnPlatform(py);
        py -= 66 + Math.random() * 24;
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
    }

    function onKeyUp(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    }

    function onPointerDown(x) {
      pointerActive = true;
      pointerTargetX = x;
      touchSteerDir = x < w * 0.5 ? -1 : 1;
    }

    function onPointerMove(x) {
      if (!pointerActive) return;
      pointerTargetX = x;
    }

    function onPointerUp() {
      pointerActive = false;
      pointerTargetX = null;
      touchSteerDir = 0;
    }

    function onTilt(gamma) {
      tiltGamma = gamma;
      hasTiltData = true;
    }

    function update(dt) {
      let targetVx = 0;
      if (keys.left && !keys.right) targetVx = -310;
      else if (keys.right && !keys.left) targetVx = 310;
      else if (pointerActive && pointerTargetX !== null) {
        const diff = pointerTargetX - pet.x;
        if (Math.abs(diff) > 8) {
          targetVx = Math.max(-360, Math.min(360, diff * 7.5));
        } else {
          targetVx = touchSteerDir * 220;
        }
      } else if (hasTiltData) {
        const deadzone = 3.5;
        const absG = Math.abs(tiltGamma);
        if (absG > deadzone) {
          const sign = tiltGamma > 0 ? 1 : -1;
          const norm = Math.min(1, (absG - deadzone) / 22);
          targetVx = sign * norm * 390;
        }
      }

      pet.vx += (targetVx - pet.vx) * Math.min(1, dt * 14);
      if (Math.abs(pet.vx) > 15) pet.facing = pet.vx >= 0 ? 1 : -1;

      const prevBottom = pet.y + pet.r;
      pet.vy += GRAVITY * dt;
      pet.x += pet.vx * dt;
      pet.y += pet.vy * dt;
      pet.squash = Math.max(0, pet.squash - dt * 4);

      if (pet.x < -pet.r) pet.x = w + pet.r;
      if (pet.x > w + pet.r) pet.x = -pet.r;

      for (let i = platforms.length - 1; i >= 0; i--) {
        const p = platforms[i];
        p.y += p.fallSpeed * dt;
        if (p.vx !== 0) {
          p.x += p.vx * dt;
          if (p.x < 8) {
            p.x = 8;
            p.vx = Math.abs(p.vx);
          } else if (p.x + p.w > w - 8) {
            p.x = w - 8 - p.w;
            p.vx = -Math.abs(p.vx);
          }
        }
        if (p.bounceTimer > 0) p.bounceTimer = Math.max(0, p.bounceTimer - dt * 5);

        const nextBottom = pet.y + pet.r;
        const hitsHoriz = pet.x + 16 >= p.x && pet.x - 16 <= p.x + p.w;
        if (pet.vy > 0 && !p.cracked && hitsHoriz && prevBottom <= p.y + 10 && nextBottom >= p.y) {
          if (p.kind === "boost") {
            pet.vy = BOOST_VEL;
            pet.squash = 1;
            api.sound.unlock();
            emitPuffs(pet.x, p.y, "#38bdf8", 12);
          } else {
            pet.vy = JUMP_VEL;
            pet.squash = 0.7;
            api.sound.click();
            emitPuffs(pet.x, p.y, p.kind === "crumble" ? "#bae6fd" : "#94a3b8", 6);
          }
          p.bounceTimer = 1;
          if (p.kind === "crumble") {
            p.cracked = true;
          }
        }

        if (p.y > h + 40 || p.cracked) {
          platforms.splice(i, 1);
        }
      }

      const climbLine = h * 0.42;
      if (pet.y < climbLine) {
        const shift = climbLine - pet.y;
        pet.y = climbLine;
        cameraScroll += shift;
        maxClimb += shift;
        for (let i = 0; i < platforms.length; i++) platforms[i].y += shift;
        for (let i = 0; i < coins.length; i++) coins[i].y += shift;
        for (let i = 0; i < particles.length; i++) particles[i].y += shift;
      }

      let highestY = platforms.reduce((minY, p) => Math.min(minY, p.y), h);
      while (highestY > -40) {
        const nextY = highestY - (62 + Math.random() * 28);
        spawnPlatform(nextY);
        highestY = nextY;
      }

      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.bob += dt * 4;
        const dx = pet.x - c.x;
        const dy = pet.y - c.y;
        if (!c.collected && dx * dx + dy * dy < (pet.r + c.r + 4) * (pet.r + c.r + 4)) {
          c.collected = true;
          bonusPoints += 25;
          api.sound.correct(2);
          emitPuffs(c.x, c.y, "#facc15", 10);
        }
        if (c.collected || c.y > h + 30) coins.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      score = Math.floor(maxClimb * 0.18) + bonusPoints;
      api.setScore(score);

      if (pet.y - pet.r > h + 28) {
        api.sound.wrong();
        api.endRun(score, `Climbed past falling asteroids with ${bonusPoints / 25} bonus stars!`);
      }
    }

    function drawAsteroid(p) {
      const bounceOffset = Math.sin(p.bounceTimer * Math.PI) * 5;
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h * 0.5 + bounceOffset;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(p.x, p.y + bounceOffset, p.w, p.h, 8);
      if (p.kind === "boost") {
        ctx.fillStyle = "#0284c7";
        ctx.strokeStyle = "#fde047";
      } else if (p.kind === "crumble") {
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = "#7dd3fc";
      } else if (p.kind === "mover") {
        ctx.fillStyle = "#5b21b6";
        ctx.strokeStyle = "#c4b5fd";
      } else {
        ctx.fillStyle = "#475569";
        ctx.strokeStyle = "#94a3b8";
      }
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      // Crater dots / boost glow
      if (p.kind === "boost") {
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy + 2);
        ctx.lineTo(cx, cy - 6);
        ctx.lineTo(cx + 10, cy + 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
        ctx.beginPath();
        ctx.arc(p.x + p.w * 0.28, cy, 3.2, 0, Math.PI * 2);
        ctx.arc(p.x + p.w * 0.68, cy + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, cameraScroll * 0.6);

      for (let i = 0; i < platforms.length; i++) {
        drawAsteroid(platforms[i]);
      }

      for (let i = 0; i < coins.length; i++) {
        const coin = coins[i];
        const cy = coin.y + Math.sin(coin.bob) * 4;
        c.save();
        c.fillStyle = "#facc15";
        c.strokeStyle = "#fef08a";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(coin.x, cy, coin.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#713f12";
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("★", coin.x, cy + 0.5);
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

      const petImg = api.getSprite("pet");
      const scaleX = (1 + pet.squash * 0.2) * pet.facing;
      const scaleY = 1 - pet.squash * 0.16;
      c.save();
      c.translate(pet.x, pet.y);
      c.scale(scaleX, scaleY);
      if (petImg && petImg.complete && petImg.naturalWidth > 0) {
        c.drawImage(petImg, -30, -28, 60, 56);
      } else {
        c.fillStyle = "#38bdf8";
        c.beginPath();
        c.arc(0, 0, pet.r, 0, Math.PI * 2);
        c.fill();
      }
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
      onPointerUp,
      onTilt
    };
  }
});
