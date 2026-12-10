// Mini-Game 8: Star Trail (Space Snake with your equipped Ship & glowing Trail)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "star-trail",
  title: "Star Trail",
  icon: "🐍",
  tagline: "Steer your Ship to collect Star Orbs & grow a neon trail!",
  controlsHint: "Swipe Direction • Tap Quadrants • Arrow Keys / WASD",
  create(ctx, api) {
    const CELL = 24;
    const stars = api.createStars(50);

    let w = 360;
    let h = 520;
    let cols = 14;
    let rows = 20;
    let offsetX = 12;
    let offsetY = 12;

    let snake = [];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = { x: 9, y: 10 };
    let stepTimer = 0;
    let score = 0;
    let swipeStart = null;

    function getTrailColor() {
      const eq = api.getEquipped();
      const rewards = window.GAME_REWARDS;
      if (rewards && rewards.shipTrails && eq && eq.shipTrailId) {
        const tItem = rewards.shipTrails.find((item) => item.id === eq.shipTrailId);
        if (tItem && tItem.color) return tItem.color;
      }
      return "#38bdf8";
    }

    function recalcGrid() {
      cols = Math.max(10, Math.floor((w - 16) / CELL));
      rows = Math.max(12, Math.floor((h - 16) / CELL));
      offsetX = Math.floor((w - cols * CELL) * 0.5);
      offsetY = Math.floor((h - rows * CELL) * 0.5);
    }

    function spawnFood() {
      const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
      for (let tries = 0; tries < 80; tries++) {
        const fx = Math.floor(Math.random() * cols);
        const fy = Math.floor(Math.random() * rows);
        if (!occupied.has(`${fx},${fy}`)) {
          food = { x: fx, y: fy };
          return;
        }
      }
    }

    function queueDirection(nx, ny) {
      if (nx === -dir.x && ny === -dir.y) return;
      nextDir = { x: nx, y: ny };
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      recalcGrid();
      const cx = Math.floor(cols * 0.5);
      const cy = Math.floor(rows * 0.5);
      snake = [
        { x: cx, y: cy },
        { x: cx - 1, y: cy },
        { x: cx - 2, y: cy }
      ];
      dir = { x: 1, y: 0 };
      nextDir = { x: 1, y: 0 };
      stepTimer = 0;
      score = 0;
      spawnFood();
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
      recalcGrid();
    }

    function onKeyDown(key) {
      if (key === "ArrowLeft" || key === "a" || key === "A") queueDirection(-1, 0);
      if (key === "ArrowRight" || key === "d" || key === "D") queueDirection(1, 0);
      if (key === "ArrowUp" || key === "w" || key === "W") queueDirection(0, -1);
      if (key === "ArrowDown" || key === "s" || key === "S") queueDirection(0, 1);
    }

    function onPointerDown(x, y) {
      swipeStart = { x, y };
    }

    function onPointerMove(x, y) {
      if (!swipeStart) return;
      const dx = x - swipeStart.x;
      const dy = y - swipeStart.y;
      if (Math.hypot(dx, dy) > 18) {
        if (Math.abs(dx) > Math.abs(dy)) queueDirection(dx > 0 ? 1 : -1, 0);
        else queueDirection(0, dy > 0 ? 1 : -1);
        swipeStart = { x, y };
      }
    }

    function onPointerUp(x, y) {
      if (!swipeStart) return;
      const dx = x - swipeStart.x;
      const dy = y - swipeStart.y;
      if (Math.hypot(dx, dy) <= 18 && snake.length > 0) {
        // Tap relative to ship head turns cleanly
        const headPxX = offsetX + (snake[0].x + 0.5) * CELL;
        const headPxY = offsetY + (snake[0].y + 0.5) * CELL;
        const relX = x - headPxX;
        const relY = y - headPxY;
        if (Math.abs(relX) > Math.abs(relY)) queueDirection(relX >= 0 ? 1 : -1, 0);
        else queueDirection(0, relY >= 0 ? 1 : -1);
      }
      swipeStart = null;
    }

    function update(dt) {
      const stepDelay = Math.max(0.085, 0.165 - Math.floor(score / 40) * 0.008);
      stepTimer += dt;
      if (stepTimer < stepDelay) return;
      stepTimer -= stepDelay;

      dir = nextDir;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

      if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows) {
        api.sound.wrong();
        api.endRun(score, `Grew a ${snake.length}-star cosmic trail!`);
        return;
      }

      const eating = head.x === food.x && head.y === food.y;
      const checkLen = eating ? snake.length : snake.length - 1;
      for (let i = 0; i < checkLen; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
          api.sound.wrong();
          api.endRun(score, `Crossed your own ${snake.length}-star trail!`);
          return;
        }
      }

      snake.unshift(head);
      if (eating) {
        score += 10;
        api.sound.correct(Math.min(8, Math.floor(score / 20)));
        api.setScore(score);
        spawnFood();
      } else {
        snake.pop();
      }
    }

    function draw(c, width, height) {
      api.drawStarfield(c, width, height, stars, 0);

      // Arena border
      c.save();
      c.strokeStyle = "rgba(56, 189, 248, 0.45)";
      c.lineWidth = 2;
      c.strokeRect(offsetX, offsetY, cols * CELL, rows * CELL);
      c.restore();

      // Food star orb
      const fx = offsetX + (food.x + 0.5) * CELL;
      const fy = offsetY + (food.y + 0.5) * CELL;
      c.save();
      c.fillStyle = "#facc15";
      c.strokeStyle = "#fef08a";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(fx, fy, CELL * 0.36, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();

      // Trail segments
      const trailColor = getTrailColor();
      for (let i = snake.length - 1; i >= 1; i--) {
        const seg = snake[i];
        const sx = offsetX + (seg.x + 0.5) * CELL;
        const sy = offsetY + (seg.y + 0.5) * CELL;
        const frac = 1 - i / Math.max(2, snake.length);
        c.save();
        c.globalAlpha = 0.4 + frac * 0.55;
        c.fillStyle = trailColor;
        c.beginPath();
        c.arc(sx, sy, CELL * (0.28 + frac * 0.1), 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      // Ship head
      if (snake.length > 0) {
        const hx = offsetX + (snake[0].x + 0.5) * CELL;
        const hy = offsetY + (snake[0].y + 0.5) * CELL;
        const shipImg = api.getSprite("ship");
        const ang = Math.atan2(dir.y, dir.x);
        c.save();
        c.translate(hx, hy);
        c.rotate(ang);
        if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
          c.drawImage(shipImg, -20, -13, 40, 26);
        } else {
          c.fillStyle = "#38bdf8";
          c.beginPath();
          c.arc(0, 0, CELL * 0.42, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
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
