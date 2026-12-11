// Mini-Game 9: Warp Lane Dash (3-lane flying ship dodger with lane swipes & hyper-jumps)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "warp-lanes",
  title: "Warp Lane Dash",
  icon: "🛸",
  tagline: "Fly down 3 star lanes! Swipe Left/Right to weave and Swipe Up/Tap to jump barriers!",
  controlsHint: "Swipe ← → & ↑ (or Tap to Jump) • Arrow Keys / WASD / Space",
  create(ctx, api) {
    const stars = api.createStars(60);
    const LANE_COUNT = 3;

    let w = 360;
    let h = 520;
    let ship = null;
    let items = [];
    let particles = [];
    let score = 0;
    let speed = 230;
    let distance = 0;
    let spawnTimer = 0.45;
    let swipeStart = null;
    let swipeHandled = false;

    function getLaneX(laneIdx) {
      const roadW = Math.min(280, w * 0.78);
      const laneW = roadW / LANE_COUNT;
      const startX = (w - roadW) * 0.5;
      return startX + laneW * (laneIdx + 0.5);
    }

    function emitBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 120;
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

    function moveLane(delta) {
      const next = Math.max(0, Math.min(LANE_COUNT - 1, ship.targetLane + delta));
      if (next !== ship.targetLane) {
        ship.targetLane = next;
        api.sound.click();
      }
    }

    function triggerJump() {
      if (!ship || ship.jumpZ > 2) return;
      ship.jumpVz = 470;
      api.sound.click();
      emitBurst(ship.x, ship.y + 14, "#38bdf8", 8);
    }

    function spawnRow() {
      const hazardLanes = [];
      const countRoll = Math.random();
      const hazardTypeRoll = Math.random();
      const tallProb = score > 150 ? 0.34 : 0.2;

      const blockedCount = countRoll < 0.25 ? 2 : 1;
      const lanesPool = [0, 1, 2];
      for (let i = 0; i < blockedCount; i++) {
        const idx = Math.floor(Math.random() * lanesPool.length);
        const lane = lanesPool.splice(idx, 1)[0];
        const kind = Math.random() < tallProb && i === 0 ? "tall" : "barrier";
        items.push({
          lane,
          y: -36,
          kind,
          collected: false
        });
        hazardLanes.push(lane);
      }

      // Always leave at least 1 clear or coin-rewarding lane
      const coinLane = lanesPool[Math.floor(Math.random() * lanesPool.length)];
      if (typeof coinLane === "number" && Math.random() < 0.8) {
        items.push({
          lane: coinLane,
          y: -36,
          kind: hazardTypeRoll > 0.85 ? "gem" : "coin",
          collected: false
        });
      }
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      ship = {
        targetLane: 1,
        x: getLaneX(1),
        y: h - 78,
        jumpZ: 0,
        jumpVz: 0,
        shields: 3,
        invuln: 0,
        bank: 0
      };
      items = [];
      particles = [];
      score = 0;
      speed = 230;
      distance = 0;
      spawnTimer = 0.45;
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      if (ship) ship.y = h - 78;
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") moveLane(-1);
      if (key === "ArrowRight" || key === "d" || key === "D") moveLane(1);
      if (key === "ArrowUp" || key === "w" || key === "W" || key === " ") triggerJump();
    }

    function onPointerDown(x, y) {
      swipeStart = { x, y };
      swipeHandled = false;
    }

    function onPointerMove(x, y) {
      if (!swipeStart || swipeHandled) return;
      const dx = x - swipeStart.x;
      const dy = y - swipeStart.y;
      if (Math.hypot(dx, dy) > 22) {
        swipeHandled = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          moveLane(dx > 0 ? 1 : -1);
        } else if (dy < 0) {
          triggerJump();
        }
      }
    }

    function onPointerUp(x) {
      if (swipeStart && !swipeHandled) {
        // Quick tap: center third jumps, side thirds switch lane cleanly (or jump if at edge)
        const distFromShip = x - ship.x;
        if (Math.abs(distFromShip) < 42) {
          triggerJump();
        } else {
          moveLane(distFromShip > 0 ? 1 : -1);
        }
      }
      swipeStart = null;
      swipeHandled = false;
    }

    function update(dt) {
      speed = Math.min(440, 230 + distance * 0.015);
      distance += speed * dt;
      ship.invuln = Math.max(0, ship.invuln - dt);

      const desiredX = getLaneX(ship.targetLane);
      const dx = desiredX - ship.x;
      ship.x += dx * Math.min(1, dt * 16);
      ship.bank = Math.max(-0.32, Math.min(0.32, dx * 0.008));

      if (ship.jumpZ > 0 || ship.jumpVz !== 0) {
        ship.jumpZ += ship.jumpVz * dt;
        ship.jumpVz -= 1320 * dt;
        if (ship.jumpZ <= 0) {
          ship.jumpZ = 0;
          ship.jumpVz = 0;
        }
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnRow();
        spawnTimer = Math.max(0.55, 1.08 - (speed - 230) * 0.002);
      }

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += speed * dt;
        const ix = getLaneX(it.lane);
        const horizHit = Math.abs(ix - ship.x) < 28;
        const vertHit = Math.abs(it.y - ship.y) < 24;

        if (!it.collected && horizHit && vertHit) {
          if (it.kind === "coin" || it.kind === "gem") {
            it.collected = true;
            const pts = it.kind === "gem" ? 35 : 15;
            score += pts;
            if (it.kind === "gem") api.sound.unlock();
            else api.sound.correct(2);
            emitBurst(ix, it.y, it.kind === "gem" ? "#38bdf8" : "#facc15", 10);
            api.setScore(score);
          } else if (ship.invuln <= 0) {
            const clearedJump = it.kind === "barrier" && ship.jumpZ > 22;
            if (!clearedJump) {
              it.collected = true;
              ship.shields -= 1;
              ship.invuln = 1.25;
              api.sound.wrong();
              emitBurst(ship.x, ship.y, "#f87171", 14);
              if (ship.shields <= 0) {
                const finalScore = score + Math.floor(distance * 0.03);
                api.setScore(finalScore);
                api.endRun(finalScore, "Crashed through the Warp Lane!");
                return;
              }
            }
          }
        }

        if (it.collected || it.y > h + 50) {
          items.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      const liveScore = score + Math.floor(distance * 0.03);
      api.setScore(liveScore);
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, distance * 0.8);

      const roadW = Math.min(280, width * 0.78);
      const laneW = roadW / LANE_COUNT;
      const startX = (width - roadW) * 0.5;

      // Glowing 3-lane highway deck
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.55)";
      c.fillRect(startX, 0, roadW, height);
      c.strokeStyle = "rgba(56, 189, 248, 0.45)";
      c.lineWidth = 2.5;
      c.strokeRect(startX, -2, roadW, height + 4);

      // Dashed lane dividers scrolling downward
      c.strokeStyle = "rgba(148, 163, 184, 0.35)";
      c.setLineDash([18, 18]);
      c.lineDashOffset = -(distance % 36);
      c.lineWidth = 2;
      for (let l = 1; l < LANE_COUNT; l++) {
        const lx = startX + l * laneW;
        c.beginPath();
        c.moveTo(lx, 0);
        c.lineTo(lx, height);
        c.stroke();
      }
      c.setLineDash([]);
      c.restore();

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const ix = getLaneX(it.lane);
        c.save();
        if (it.kind === "coin") {
          c.fillStyle = "#facc15";
          c.strokeStyle = "#fef08a";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(ix, it.y, 12, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = "#713f12";
          c.font = "bold 12px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("★", ix, it.y + 0.5);
        } else if (it.kind === "gem") {
          c.fillStyle = "#38bdf8";
          c.strokeStyle = "#e0f2fe";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(ix, it.y - 14);
          c.lineTo(ix + 13, it.y);
          c.lineTo(ix, it.y + 14);
          c.lineTo(ix - 13, it.y);
          c.closePath();
          c.fill();
          c.stroke();
        } else if (it.kind === "tall") {
          // Tall solid asteroid pillar (must weave left/right around!)
          c.fillStyle = "#7f1d1d";
          c.strokeStyle = "#f87171";
          c.lineWidth = 2.5;
          c.beginPath();
          c.roundRect(ix - laneW * 0.36, it.y - 22, laneW * 0.72, 44, 10);
          c.fill();
          c.stroke();
          c.fillStyle = "#fecaca";
          c.font = "bold 11px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("WALL", ix, it.y);
        } else {
          // Low laser gate (can jump over OR weave around!)
          c.fillStyle = "rgba(249, 115, 22, 0.88)";
          c.strokeStyle = "#fde047";
          c.lineWidth = 2;
          c.beginPath();
          c.roundRect(ix - laneW * 0.38, it.y - 9, laneW * 0.76, 18, 8);
          c.fill();
          c.stroke();
          c.fillStyle = "#fff";
          c.font = "bold 10px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("JUMP ↑", ix, it.y + 0.5);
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

      // Ground shadow when jumping
      if (ship.jumpZ > 2) {
        c.save();
        c.fillStyle = "rgba(56, 189, 248, 0.35)";
        c.beginPath();
        c.ellipse(ship.x, ship.y + 10, 20, 8, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      if (ship.invuln <= 0 || Math.floor(ship.invuln * 16) % 2 === 0) {
        const shipImg = api.getSprite("ship");
        const jumpScale = 1 + ship.jumpZ * 0.0045;
        c.save();
        c.translate(ship.x, ship.y - ship.jumpZ * 0.55);
        c.scale(jumpScale, jumpScale);
        c.rotate(-Math.PI * 0.5 + ship.bank);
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

      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.72)";
      c.beginPath();
      c.roundRect(14, 14, 150, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 13px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, ship.shields)) || "💥";
      c.fillText(`Warp  •  ${hearts}`, 24, 28);
      c.restore();
    }

    return {
      init,
      update,
      draw,
      onResize,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp
    };
  }
});
