const CACHE_VERSION = "1.9.20";
const CACHE_NAME = `math-galaxy-v${CACHE_VERSION}`;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json?v=1.2.3",
  "./styles.css?v=1.9.20",
  "./data/addition.js?v=1.2.0",
  "./data/subtraction.js?v=1.2.0",
  "./data/multiplication.js?v=1.2.0",
  "./data/division.js?v=1.2.0",
  "./data/rewards.js?v=1.5.0",
  "./data/gate-blitz-levels.js?v=1.9.20",
  "./js/sound.js?v=1.2.0",
  "./js/svg-renderer.js?v=1.4.0",
  "./js/storage.js?v=1.7.0",
  "./vendor/three.min.js?v=0.187.0",
  "./js/minigames/lab.js?v=1.9.14",
  "./js/minigames/pet-jump.js?v=1.7.2",
  "./js/minigames/solar-duel.js?v=1.6.0",
  "./js/minigames/thruster-dash.js?v=1.7.1",
  "./js/minigames/brick-breaker.js?v=1.7.1",
  "./js/minigames/orbit-hopper.js?v=1.7.6",
  "./js/minigames/alien-squadron.js?v=1.7.1",
  "./js/minigames/comet-catcher.js?v=1.6.1",
  "./js/minigames/star-trail.js?v=1.6.1",
  "./js/minigames/warp-lanes.js?v=1.8.1",
  "./js/minigames/black-hole.js?v=1.8.0",
  "./js/minigames/crash-junction.js?v=1.9.5",
  "./js/minigames/pet-racer.js?v=1.9.15",
  "./js/minigames/demolition-derby.js?v=1.9.16",
  "./js/minigames/alien-swarm.js?v=1.9.19",
  "./js/minigames/gate-blitz.js?v=1.9.20",
  "./js/app.js?v=1.9.20"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const nextCache = await caches.open(CACHE_NAME);
      const oldKeys = (await caches.keys()).filter(
        (key) => key.startsWith("math-galaxy-") && key !== CACHE_NAME
      );
      const oldCaches = await Promise.all(oldKeys.map((key) => caches.open(key)));

      await Promise.all(
        CORE_ASSETS.map(async (relUrl) => {
          const absUrl = new URL(relUrl, self.location.href).href;
          const isAppShell = relUrl === "./" || relUrl === "./index.html";

          if (!isAppShell) {
            for (const oldCache of oldCaches) {
              const cachedHit = await oldCache.match(absUrl);
              if (cachedHit && cachedHit.ok) {
                await nextCache.put(absUrl, cachedHit.clone());
                return;
              }
            }
          }

          const resp = await fetch(absUrl, { cache: "no-cache" });
          if (resp && resp.ok) {
            await nextCache.put(absUrl, resp);
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("math-galaxy-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  const reqUrl = new URL(req.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.pathname.endsWith("/sw.js")) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;

      try {
        const netResp = await fetch(req);
        if (netResp && netResp.ok && reqUrl.origin === self.location.origin) {
          cache.put(req, netResp.clone());
        }
        return netResp;
      } catch (err) {
        if (req.mode === "navigate") {
          const shell = await cache.match(new URL("./index.html", self.location.href).href);
          if (shell) return shell;
        }
        throw err;
      }
    })()
  );
});
