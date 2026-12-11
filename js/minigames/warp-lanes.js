// Mini-Game 9: Warp Lane Dash (3-lane flying ship dodger with lane swipes, forced jumps & blaster)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "warp-lanes",
  title: "Warp Lane Dash",
  icon: "🛸",
  tagline: "Swipe ← → to dodge long walls, Swipe ↑/Tap to jump lasers, Swipe ↓ or tap 🔥 to blast crates!",
  controlsHint: "Swipe ← → (Lanes) • Swipe ↑/Tap Ship (Jump) • Swipe ↓ or 🔥 Button (Blast) • Keys: Arrows/WASD/Space",
  create(ctx, api) {
    const stars = api.createStars(60);
    const LANE_COUNT = 3;
    const JUMP_CLEAR_Z = 22;
    const MAX_AMMO = 3;
    const AMMO_RECHARGE_SEC = 1.15;

    let w = 360;
    let h = 520;
    let ship = null;
    let items = [];
    let shots = [];
    let particles = [];
    let popups = [];
    let score = 0;
    let speed = 220;
    let distance = 0;
    let spawnTimer = 0.45;
    let waveCount = 0;
    let hasJumped = false;
    let hasSwitched = false;
    let hasShot = false;
    let guideTimer = 0;
    const activePointers = new Map();

    function getLaneX(laneIdx) {
      const roadW = Math.min(280, w * 0.78);
      const laneW = roadW / LANE_COUNT;
      const startX = (w - roadW) * 0.5;
      return startX + laneW * (laneIdx + 0.5);
    }

    function getBlastBtnPos() {
      return {
        x: w - 42,
        y: h - 54,
        r: 25
      };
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
          life: 0.4,
          maxLife: 0.4
        });
      }
    }

    function addPopup(x, y, text, color) {
      popups.push({
        x,
        y,
        text,
        color: color || "#f8fafc",
        life: 0.75,
        maxLife: 0.75
      });
    }

    function moveLane(delta) {
      if (!ship) return;
      const next = Math.max(0, Math.min(LANE_COUNT - 1, ship.targetLane + delta));
      if (next !== ship.targetLane) {
        ship.targetLane = next;
        hasSwitched = true;
        api.sound.click();
      }
    }

    function triggerJump() {
      if (!ship || ship.jumpZ > 2) return;
      ship.jumpVz = 490;
      hasJumped = true;
      api.sound.click();
      emitBurst(ship.x, ship.y + 14, "#38bdf8", 10);
    }

    function triggerShoot() {
      if (!ship || ship.ammo <= 0 || ship.shootCd > 0) return;
      ship.ammo -= 1;
      ship.shootCd = 0.22;
      hasShot = true;
      shots.push({
        lane: ship.targetLane,
        x: ship.x,
        y: ship.y - 24
      });
      api.sound.click();
      emitBurst(ship.x, ship.y - 20, "#fb923c", 6);
    }

    function pushItem(lane, y, kind) {
      items.push({
        lane,
        y,
        kind,
        collected: false,
        leapRewarded: false
      });
    }

    function spawnRow() {
      waveCount += 1;

      // Scripted opening 3 waves so Jump, Wall Dodge, and Blaster are self-explanatory
      if (waveCount === 1) {
        for (let l = 0; l < LANE_COUNT; l++) {
          pushItem(l, -30, "barrier");
          pushItem(l, -86, "coin");
        }
        return 1.25;
      }

      if (waveCount === 2) {
        const openLane = Math.random() < 0.5 ? 0 : 2;
        for (let l = 0; l < LANE_COUNT; l++) {
          if (l === openLane) pushItem(l, -30, "coin");
          else pushItem(l, -56, "tall");
        }
        return 1.2;
      }

      if (waveCount === 3) {
        pushItem(0, -56, "tall");
        pushItem(1, -36, "cracked");
        pushItem(2, -36, "coin");
        pushItem(1, -86, "gem");
        return 1.15;
      }

      // Main waves: guarantee forced jumps, forced tactical choices, and never 3 solid tall walls
      const patternRoll = Math.random();
      let extraGap = 0;

      if (patternRoll < 0.24) {
        // Mandatory jump hurdle across all 3 lanes (cannot weave past without jumping)
        const bonusLane = Math.floor(Math.random() * LANE_COUNT);
        for (let l = 0; l < LANE_COUNT; l++) {
          pushItem(l, -30, "barrier");
          if (l === bonusLane || Math.random() < 0.45) {
            pushItem(l, -82, Math.random() < 0.2 ? "gem" : "coin");
          }
        }
        extraGap = 0.26;
      } else if (patternRoll < 0.48) {
        // Full tactical canyon: mix of Solid Wall, Low Jump Laser, and/or Cracked Crate (no blank lane)
        const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
        pushItem(lanes[0], -56, "tall");
        pushItem(lanes[1], -30, "barrier");
        if (Math.random() < 0.65) {
          pushItem(lanes[2], -36, "cracked");
          pushItem(lanes[2], -86, "gem");
        } else {
          pushItem(lanes[2], -30, "barrier");
          pushItem(lanes[2], -80, "coin");
        }
        extraGap = 0.22;
      } else {
        // Classic weave with 1 or 2 hazards and coins in the clear lane(s)
        const lanesPool = [0, 1, 2];
        const blockedCount = Math.random() < 0.52 ? 2 : 1;
        const tallProb = score > 160 ? 0.45 : 0.34;
        let hasTall = false;

        for (let i = 0; i < blockedCount; i++) {
          const idx = Math.floor(Math.random() * lanesPool.length);
          const lane = lanesPool.splice(idx, 1)[0];
          const r = Math.random();
          let kind = "barrier";
          if (r < tallProb) {
            kind = "tall";
            hasTall = true;
          } else if (r < tallProb + 0.32) {
            kind = "cracked";
          }
          pushItem(lane, kind === "tall" ? -56 : -34, kind);
        }

        const coinLane = lanesPool[Math.floor(Math.random() * lanesPool.length)];
        if (typeof coinLane === "number" && Math.random() < 0.85) {
          pushItem(coinLane, -34, Math.random() > 0.84 ? "gem" : "coin");
        }
        if (hasTall) extraGap = 0.2;
      }

      return Math.max(0.62, 1.08 - (speed - 220) * 0.0018) + extraGap;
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
        bank: 0,
        ammo: MAX_AMMO,
        ammoTimer: 0,
        shootCd: 0
      };
      items = [];
      shots = [];
      particles = [];
      popups = [];
      activePointers.clear();
      score = 0;
      speed = 220;
      distance = 0;
      spawnTimer = 0.45;
      waveCount = 0;
      hasJumped = false;
      hasSwitched = false;
      hasShot = false;
      guideTimer = 0;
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
      if (key === "ArrowDown" || key === "s" || key === "S" || key === "f" || key === "F") {
        triggerShoot();
      }
    }

    function onPointerDown(x, y, pointerId) {
      const id = pointerId !== undefined && pointerId !== null ? pointerId : "mouse";
      const btn = getBlastBtnPos();
      if (Math.hypot(x - btn.x, y - btn.y) <= btn.r + 10) {
        triggerShoot();
        activePointers.set(id, { mode: "button", handled: true });
        return;
      }
      activePointers.set(id, { startX: x, startY: y, handled: false, mode: "track" });
    }

    function onPointerMove(x, y, pointerId) {
      const id = pointerId !== undefined && pointerId !== null ? pointerId : "mouse";
      const st = activePointers.get(id);
      if (!st || st.mode !== "track" || st.handled) return;

      const dx = x - st.startX;
      const dy = y - st.startY;
      if (Math.hypot(dx, dy) > 20) {
        st.handled = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          moveLane(dx > 0 ? 1 : -1);
        } else if (dy < 0) {
          triggerJump();
        } else {
          triggerShoot();
        }
      }
    }

    function onPointerUp(x, _y, pointerId) {
      const id = pointerId !== undefined && pointerId !== null ? pointerId : "mouse";
      const st = activePointers.get(id);
      activePointers.delete(id);
      if (st && st.mode === "track" && !st.handled && ship) {
        const distFromShip = x - ship.x;
        if (Math.abs(distFromShip) < 52) {
          triggerJump();
        } else {
          moveLane(distFromShip > 0 ? 1 : -1);
        }
      }
    }

    function getHalfHeight(kind) {
      if (kind === "tall") return 52;
      if (kind === "cracked") return 22;
      if (kind === "barrier") return 12;
      return 16;
    }

    function updateShots(dt) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const sh = shots[i];
        sh.y -= 780 * dt;
        sh.x += (getLaneX(sh.lane) - sh.x) * Math.min(1, dt * 18);

        let hit = false;
        for (let j = items.length - 1; j >= 0; j--) {
          const it = items[j];
          if (it.collected || it.lane !== sh.lane) continue;
          if (it.kind !== "cracked" && it.kind !== "tall") continue;
          const hitDist = getHalfHeight(it.kind) + 10;
          if (Math.abs(sh.y - it.y) <= hitDist) {
            hit = true;
            if (it.kind === "cracked") {
              it.collected = true;
              score += 25;
              api.sound.unlock();
              const ix = getLaneX(it.lane);
              emitBurst(ix, it.y, "#f472b6", 14);
              addPopup(ix, it.y - 10, "+25 BLAST!", "#f472b6");
              api.setScore(score + Math.floor(distance * 0.03));
            } else {
              // Tall solid walls deflect blaster bolts cleanly
              const ix = getLaneX(it.lane);
              emitBurst(ix, it.y + 42, "#94a3b8", 6);
              addPopup(ix, it.y + 34, "SOLID!", "#fca5a5");
            }
            break;
          }
        }

        if (hit || sh.y < -30) {
          shots.splice(i, 1);
        }
      }
    }

    function update(dt) {
      guideTimer += dt;
      const baseSpeed = waveCount <= 2 ? 200 : 220;
      speed = Math.min(440, baseSpeed + distance * 0.015);
      distance += speed * dt;
      ship.invuln = Math.max(0, ship.invuln - dt);
      ship.shootCd = Math.max(0, ship.shootCd - dt);

      if (ship.ammo < MAX_AMMO) {
        ship.ammoTimer += dt;
        if (ship.ammoTimer >= AMMO_RECHARGE_SEC) {
          ship.ammoTimer -= AMMO_RECHARGE_SEC;
          ship.ammo += 1;
        }
      } else {
        ship.ammoTimer = 0;
      }

      const desiredX = getLaneX(ship.targetLane);
      const dx = desiredX - ship.x;
      ship.x += dx * Math.min(1, dt * 16);
      ship.bank = Math.max(-0.32, Math.min(0.32, dx * 0.008));

      if (ship.jumpZ > 0 || ship.jumpVz !== 0) {
        ship.jumpZ += ship.jumpVz * dt;
        ship.jumpVz -= 1300 * dt;
        if (ship.jumpZ <= 0) {
          ship.jumpZ = 0;
          ship.jumpVz = 0;
        }
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = spawnRow();
      }

      updateShots(dt);

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += speed * dt;
        const ix = getLaneX(it.lane);
        const horizHit = Math.abs(ix - ship.x) < 28;
        const vertHit = Math.abs(it.y - ship.y) < getHalfHeight(it.kind) + 12;

        if (!it.collected && horizHit && vertHit) {
          if (it.kind === "coin" || it.kind === "gem") {
            it.collected = true;
            const pts = it.kind === "gem" ? 35 : 15;
            score += pts;
            if (it.kind === "gem") {
              ship.ammo = MAX_AMMO;
              ship.ammoTimer = 0;
              api.sound.unlock();
              addPopup(ix, it.y - 10, "+35 AMMO FULL!", "#38bdf8");
            } else {
              api.sound.correct(2);
            }
            emitBurst(ix, it.y, it.kind === "gem" ? "#38bdf8" : "#facc15", 10);
            api.setScore(score + Math.floor(distance * 0.03));
          } else if (it.kind === "barrier" && ship.jumpZ > JUMP_CLEAR_Z) {
            if (!it.leapRewarded) {
              it.leapRewarded = true;
              score += 10;
              emitBurst(ship.x, ship.y + 8, "#38bdf8", 8);
              addPopup(ship.x, ship.y - 36, "+10 LEAP!", "#38bdf8");
              api.setScore(score + Math.floor(distance * 0.03));
            }
          } else if (ship.invuln <= 0) {
            it.collected = true;
            ship.shields -= 1;
            ship.invuln = 1.25;
            api.sound.wrong();
            emitBurst(ship.x, ship.y, "#f87171", 16);
            if (ship.shields <= 0) {
              const finalScore = score + Math.floor(distance * 0.03);
              api.setScore(finalScore);
              api.endRun(finalScore, "Crashed in the Warp Lane!");
              return;
            }
          }
        }

        if (it.collected || it.y > h + 90) {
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

      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y -= 42 * dt;
        pop.life -= dt;
        if (pop.life <= 0) popups.splice(i, 1);
      }

      const liveScore = score + Math.floor(distance * 0.03);
      api.setScore(liveScore);
    }

    function getActiveGuideText() {
      if (waveCount <= 1 && !hasJumped) {
        return "⬆️ SWIPE UP or TAP SHIP to JUMP OVER LASERS!";
      }
      if (waveCount === 2 && !hasSwitched) {
        return "⬅️ ➡️ SWIPE LEFT / RIGHT to DODGE LONG WALLS!";
      }
      if (waveCount === 3 && !hasShot) {
        return "🔥 TAP BLAST or SWIPE DOWN to SHATTER CRATES!";
      }
      if (waveCount <= 3 && guideTimer < 11) {
        if (!hasJumped) return "⬆️ SWIPE UP or TAP SHIP to JUMP LASERS!";
        if (!hasSwitched) return "⬅️ ➡️ SWIPE SIDEWAYS around SOLID WALLS!";
      }
      return null;
    }

    function drawTallWall(c, ix, laneW, y) {
      const boxW = laneW * 0.78;
      const boxH = 108;
      const left = ix - boxW * 0.5;
      const top = y - boxH * 0.5;

      // 3D depth shadow base along the lane
      c.fillStyle = "#450a0a";
      c.strokeStyle = "#f87171";
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(left, top, boxW, boxH, 10);
      c.fill();
      c.stroke();

      // Raised metallic bulkhead face + hazard stripes
      c.fillStyle = "#7f1d1d";
      c.beginPath();
      c.roundRect(left + 4, top + 4, boxW - 8, boxH - 18, 7);
      c.fill();

      c.strokeStyle = "#fca5a5";
      c.lineWidth = 2;
      for (let sy = top + 14; sy < top + boxH - 22; sy += 22) {
        c.beginPath();
        c.moveTo(left + 8, sy);
        c.lineTo(left + boxW - 8, sy - 8);
        c.stroke();
      }

      c.fillStyle = "#fef2f2";
      c.font = "bold 11px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("SOLID", ix, y - 10);
      c.fillText("WALL", ix, y + 6);
      c.fillStyle = "#fecaca";
      c.font = "bold 9px system-ui, sans-serif";
      c.fillText("◀ DODGE ▶", ix, y + 26);
    }

    function drawLowBarrier(c, ix, laneW, y) {
      const barW = laneW * 0.84;
      const left = ix - barW * 0.5;

      // Floor warning chevron just ahead of the beam
      c.fillStyle = "rgba(251, 146, 60, 0.25)";
      c.fillRect(left + 6, y - 6, barW - 12, 12);

      // Left & right emitter pylons
      c.fillStyle = "#475569";
      c.strokeStyle = "#fde047";
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(left, y - 10, 10, 20, 4);
      c.roundRect(left + barW - 10, y - 10, 10, 20, 4);
      c.fill();
      c.stroke();

      // Thin low laser beam deck hurdle
      c.fillStyle = "rgba(249, 115, 22, 0.92)";
      c.strokeStyle = "#fef08a";
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(left + 8, y - 7, barW - 16, 14, 6);
      c.fill();
      c.stroke();

      c.fillStyle = "#ffffff";
      c.font = "bold 9px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("▲ JUMP ▲", ix, y + 0.5);
    }

    function drawCrackedBlock(c, ix, laneW, y) {
      const bw = laneW * 0.72;
      const bh = 44;
      const left = ix - bw * 0.5;
      const top = y - bh * 0.5;

      c.fillStyle = "#581c87";
      c.strokeStyle = "#f472b6";
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(left, top, bw, bh, 9);
      c.fill();
      c.stroke();

      // Fracture cracks
      c.strokeStyle = "#fbcfe8";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(left + 10, top + 8);
      c.lineTo(ix - 4, y);
      c.lineTo(left + bw - 12, top + bh - 8);
      c.moveTo(ix + 10, top + 6);
      c.lineTo(ix - 2, y + 8);
      c.stroke();

      c.fillStyle = "#fdf2f8";
      c.font = "bold 10px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("🔥 BLAST", ix, y + 0.5);
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, distance * 0.8);

      const roadW = Math.min(280, width * 0.78);
      const laneW = roadW / LANE_COUNT;
      const startX = (width - roadW) * 0.5;

      // Glowing 3-lane highway deck
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.58)";
      c.fillRect(startX, 0, roadW, height);
      c.strokeStyle = "rgba(56, 189, 248, 0.45)";
      c.lineWidth = 2.5;
      c.strokeRect(startX, -2, roadW, height + 4);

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
          drawTallWall(c, ix, laneW, it.y);
        } else if (it.kind === "cracked") {
          drawCrackedBlock(c, ix, laneW, it.y);
        } else {
          drawLowBarrier(c, ix, laneW, it.y);
        }
        c.restore();
      }

      // Plasma blaster shots
      for (let i = 0; i < shots.length; i++) {
        const sh = shots[i];
        c.save();
        c.fillStyle = "#fb923c";
        c.strokeStyle = "#fef08a";
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(sh.x - 4, sh.y - 14, 8, 28, 4);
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

      // Ground shadow & jump ring beneath the ship
      if (ship.jumpZ > 2) {
        c.save();
        const shadowRx = Math.max(9, 22 - ship.jumpZ * 0.09);
        const shadowRy = Math.max(4, 9 - ship.jumpZ * 0.04);
        c.fillStyle = "rgba(15, 23, 42, 0.55)";
        c.beginPath();
        c.ellipse(ship.x, ship.y + 12, shadowRx, shadowRy, 0, 0, Math.PI * 2);
        c.fill();

        if (ship.jumpZ > JUMP_CLEAR_Z) {
          c.strokeStyle = "rgba(56, 189, 248, 0.7)";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(ship.x, ship.y - ship.jumpZ * 0.72, 26, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }

      if (ship.invuln <= 0 || Math.floor(ship.invuln * 16) % 2 === 0) {
        const shipImg = api.getSprite("ship");
        const jumpScale = 1 + ship.jumpZ * 0.0085;
        c.save();
        c.translate(ship.x, ship.y - ship.jumpZ * 0.72);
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

      // Pulsing upward chevron prompt above ship before first jump
      if (waveCount <= 1 && !hasJumped) {
        const bob = Math.sin(guideTimer * 7) * 5;
        c.save();
        c.fillStyle = "#38bdf8";
        c.font = "bold 14px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText("⬆️ JUMP!", ship.x, ship.y - 42 + bob);
        c.restore();
      }

      // Floating score/feedback popups
      for (let i = 0; i < popups.length; i++) {
        const pop = popups[i];
        c.save();
        c.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        c.fillStyle = pop.color;
        c.font = "bold 12px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(pop.text, pop.x, pop.y);
        c.restore();
      }

      // Top HUD pill (shields + blaster charges)
      c.save();
      c.fillStyle = "rgba(15, 23, 42, 0.78)";
      c.beginPath();
      c.roundRect(14, 14, 188, 28, 10);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = "bold 12px system-ui, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hearts = "🛡️".repeat(Math.max(0, ship.shields)) || "💥";
      const bolts = "⚡".repeat(Math.max(0, ship.ammo)) + "·".repeat(Math.max(0, MAX_AMMO - ship.ammo));
      c.fillText(`${hearts}  •  ${bolts}`, 24, 28);
      c.restore();

      // Onboarding guide banner during waves 1–3
      const guide = getActiveGuideText();
      if (guide) {
        c.save();
        c.fillStyle = "rgba(15, 23, 42, 0.88)";
        c.strokeStyle = "#38bdf8";
        c.lineWidth = 2;
        const gw = Math.min(width - 24, 326);
        const gx = (width - gw) * 0.5;
        c.beginPath();
        c.roundRect(gx, 52, gw, 32, 10);
        c.fill();
        c.stroke();
        c.fillStyle = "#f8fafc";
        c.font = "bold 11.5px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(guide, width * 0.5, 68);
        c.restore();
      }

      // Dedicated multi-touch / 1-finger BLAST button in bottom-right corner
      const btn = getBlastBtnPos();
      const ready = ship.ammo > 0;
      c.save();
      c.fillStyle = ready ? "rgba(234, 88, 12, 0.88)" : "rgba(30, 41, 59, 0.78)";
      c.strokeStyle = ready ? "#fde047" : "#64748b";
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#ffffff";
      c.font = "bold 15px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("🔥", btn.x, btn.y - 3);
      c.font = "bold 8px system-ui, sans-serif";
      c.fillText(ready ? `${ship.ammo}/${MAX_AMMO}` : "WAIT", btn.x, btn.y + 13);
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
