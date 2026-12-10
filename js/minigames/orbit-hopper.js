// Mini-Game 5: Orbit Hopper (Gravity Slingshot from planet to planet)
window.MiniGameLab && window.MiniGameLab.registerGame({
  id: "orbit-hopper",
  title: "Orbit Hopper",
  icon: "🪐",
  tagline: "Launch your Pet from spinning planet orbits to climb the galaxy!",
  controlsHint: "Tap / Click / Space / ↑ to Launch",
  create(ctx, api) {
    const stars = api.createStars(55);
    const PLANET_COLORS = ["#38bdf8", "#a855f7", "#34d399", "#fb923c", "#f472b6", "#facc15"];

    let w = 360;
    let h = 520;
    let planets = [];
    let coins = [];
    let particles = [];
    let pet = null;
    let score = 0;
    let cameraScroll = 0;

    function spawnPlanetAbove(refY, index) {
      const r = 20 + Math.random() * 14;
      const orbitR = r + 24 + Math.random() * 10;
      const minX = orbitR + 20;
      const maxX = Math.max(minX + 10, w - orbitR - 20);
      const px = index === 0 ? w * 0.5 : minX + Math.random() * (maxX - minX);
      const py = refY;
      const color = PLANET_COLORS[index % PLANET_COLORS.length];
      const p = {
        id: index,
        x: px,
        y: py,
        r,
        orbitR,
        color,
        spinSpeed: (index % 2 === 0 ? 1 : -1) * (2.3 + Math.min(1.6, index * 0.05)),
        visited: index === 0
      };
      planets.push(p);

      if (index > 0 && Math.random() < 0.5) {
        coins.push({
          x: px,
          y: py + 62,
          r: 10,
          collected: false,
          bob: Math.random() * Math.PI * 2
        });
      }
      return p;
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
          r: 2 + Math.random() * 2.5,
          color,
          life: 0.42,
          maxLife: 0.42
        });
      }
    }

    function launchPet() {
      if (!pet || pet.mode !== "orbit") return;
      const host = pet.planet;
      const tangentAng = pet.orbitAngle + (host.spinSpeed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      const launchSpeed = 420;
      pet.vx = Math.cos(tangentAng) * launchSpeed;
      pet.vy = Math.sin(tangentAng) * launchSpeed;
      pet.mode = "flying";
      pet.ignorePlanetId = host.id;
      pet.flightGrace = 0.14;
      api.sound.click();
      emitPuffs(pet.x, pet.y, host.color, 8);
    }

    function init() {
      const size = api.getSize();
      w = size.width;
      h = size.height;
      planets = [];
      coins = [];
      particles = [];
      score = 0;
      cameraScroll = 0;

      const startP = spawnPlanetAbove(h * 0.72, 0);
      let nextY = h * 0.72 - 145;
      for (let i = 1; i < 7; i++) {
        spawnPlanetAbove(nextY, i);
        nextY -= 128 + Math.random() * 34;
      }

      pet = {
        mode: "orbit",
        planet: startP,
        orbitAngle: -Math.PI * 0.5,
        x: startP.x,
        y: startP.y - startP.orbitR,
        vx: 0,
        vy: 0,
        r: 18,
        ignorePlanetId: -1,
        flightGrace: 0
      };
      api.setScore(0);
    }

    function onResize(newW, newH) {
      w = newW;
      h = newH;
    }

    function onKeyDown(key) {
      if (key === " " || key === "ArrowUp" || key === "w" || key === "W") {
        launchPet();
      }
    }

    function onPointerDown() {
      launchPet();
    }

    function update(dt) {
      if (pet.mode === "orbit") {
        const p = pet.planet;
        pet.orbitAngle += p.spinSpeed * dt;
        pet.x = p.x + Math.cos(pet.orbitAngle) * p.orbitR;
        pet.y = p.y + Math.sin(pet.orbitAngle) * p.orbitR;

        // Keep orbiting planet gently centered around lower 70% of viewport
        const desiredY = h * 0.7;
        if (p.y < desiredY) {
          const shift = Math.min((desiredY - p.y) * Math.min(1, dt * 6), desiredY - p.y);
          cameraScroll += shift;
          for (let i = 0; i < planets.length; i++) planets[i].y += shift;
          for (let i = 0; i < coins.length; i++) coins[i].y += shift;
          for (let i = 0; i < particles.length; i++) particles[i].y += shift;
          pet.y += shift;
        }
      } else {
        pet.flightGrace = Math.max(0, pet.flightGrace - dt);
        pet.x += pet.vx * dt;
        pet.y += pet.vy * dt;

        // Soft side bumper bounce inside galaxy lane so launches feel forgiving
        if (pet.x - pet.r < 8) {
          pet.x = 8 + pet.r;
          pet.vx = Math.abs(pet.vx);
        } else if (pet.x + pet.r > w - 8) {
          pet.x = w - 8 - pet.r;
          pet.vx = -Math.abs(pet.vx);
        }

        for (let i = 0; i < planets.length; i++) {
          const p = planets[i];
          if (pet.flightGrace > 0 && p.id === pet.ignorePlanetId) continue;
          const dist = Math.hypot(pet.x - p.x, pet.y - p.y);
          if (dist <= p.orbitR + 12) {
            pet.mode = "orbit";
            pet.planet = p;
            pet.orbitAngle = Math.atan2(pet.y - p.y, pet.x - p.x);
            if (!p.visited) {
              p.visited = true;
              const perfect = dist <= p.orbitR - 4;
              score += perfect ? 15 : 10;
              api.sound.correct(perfect ? 4 : 1);
              emitPuffs(pet.x, pet.y, p.color, 12);
              api.setScore(score);
            } else {
              api.sound.click();
            }
            break;
          }
        }

        if (pet.y < -80 || pet.y > h + 70) {
          api.sound.wrong();
          api.endRun(score, "Flew out of the planetary orbit lane!");
          return;
        }
      }

      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.bob += dt * 4;
        if (!c.collected && Math.hypot(pet.x - c.x, pet.y - c.y) < pet.r + c.r + 6) {
          c.collected = true;
          score += 20;
          api.sound.unlock();
          emitPuffs(c.x, c.y, "#facc15", 10);
          api.setScore(score);
        }
        if (c.collected || c.y > h + 60) coins.splice(i, 1);
      }

      let topY = planets.reduce((minY, p) => Math.min(minY, p.y), h);
      let nextIdx = planets.length > 0 ? planets[planets.length - 1].id + 1 : 0;
      while (topY > -160) {
        topY -= 128 + Math.random() * 36;
        spawnPlanetAbove(topY, nextIdx++);
      }
      for (let i = planets.length - 1; i >= 0; i--) {
        if (planets[i] !== pet.planet && planets[i].y > h + 140) {
          planets.splice(i, 1);
        }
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
      api.drawStarfield(c, width, height, stars, cameraScroll * 0.45);

      for (let i = 0; i < planets.length; i++) {
        const p = planets[i];
        c.save();
        c.strokeStyle = p.visited ? "rgba(148, 163, 184, 0.25)" : "rgba(56, 189, 248, 0.45)";
        c.setLineDash([5, 5]);
        c.lineWidth = 2;
        c.beginPath();
        c.arc(p.x, p.y, p.orbitR, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);

        c.fillStyle = p.color;
        c.strokeStyle = "#f8fafc";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Planet ring stripe
        c.strokeStyle = "rgba(255,255,255,0.35)";
        c.beginPath();
        c.ellipse(p.x, p.y, p.r * 1.35, p.r * 0.34, -0.25, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }

      // Direction guide arrow when orbiting
      if (pet.mode === "orbit" && pet.planet) {
        const host = pet.planet;
        const tangentAng = pet.orbitAngle + (host.spinSpeed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        c.save();
        c.strokeStyle = "rgba(253, 224, 71, 0.75)";
        c.lineWidth = 2.5;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(pet.x, pet.y);
        c.lineTo(pet.x + Math.cos(tangentAng) * 44, pet.y + Math.sin(tangentAng) * 44);
        c.stroke();
        c.restore();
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
      c.save();
      c.translate(pet.x, pet.y);
      if (petImg && petImg.complete && petImg.naturalWidth > 0) {
        c.drawImage(petImg, -26, -24, 52, 48);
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
      onPointerDown
    };
  }
});
