// Bump VERSION with every deploy (tests check it matches src/build.js).
const VERSION = '1.0.0-rc10';
const CACHE = `sitestrike-${VERSION}`;
const CORE = ["./css/ui.css", "./assets/ui/loading_bg.jpg", "./assets/ui/logo.png", "./assets/ui/menu_bg.jpg", "./", "./index.html", "./manifest.webmanifest", "./css/main.css", "./css/menu.css", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./src/audio/audio.js", "./src/audio/hooks.js", "./src/build.js", "./src/config.js", "./src/core/appstate.js", "./src/core/device.js", "./src/core/events.js", "./src/core/graphics.js", "./src/core/platform.js", "./src/core/rng.js", "./src/core/storage.js", "./src/core/touchlayout.js", "./src/dev/inputtest.js", "./src/dev/mapview.js", "./src/entities/bot.js", "./src/entities/character.js", "./src/entities/hitboxes.js", "./src/entities/player.js", "./src/game/damage.js", "./src/game/economy.js", "./src/game/modes/deathmatch.js", "./src/game/modes/online.js", "./src/game/modes/range.js", "./src/game/rounds.js", "./src/game/sim.js", "./src/input/binds.js", "./src/input/gamepad.js", "./src/input/hints.js", "./src/input/input.js", "./src/input/kbm.js", "./src/input/touch.js", "./src/main.js", "./src/net/interp.js", "./src/net/net.js", "./src/net/netsim.js", "./src/ui/backdrop.js", "./src/ui/buy.js", "./src/ui/debug.js", "./src/ui/hints.js", "./src/ui/hud.js", "./src/ui/layouteditor.js", "./src/ui/menu.js", "./src/ui/quicksettings.js", "./src/ui/screen.js", "./src/ui/settings.js", "./src/ui/utility.js", "./src/weapons/fx.js", "./src/weapons/grenades.js", "./src/weapons/viewmodel.js", "./src/weapons/weapons.js", "./src/world/blockout.js", "./src/world/collision.js", "./src/world/glbmap.js", "./src/world/maploader.js", "./src/world/nav.js"];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url), own = url.origin === self.location.origin, library = url.hostname === 'cdn.jsdelivr.net';
  if (!own && !library) return;
  const asset = library || url.pathname.includes('/assets/');
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const fromNetwork = () => fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; });
    const hit = await cache.match(req, { ignoreSearch: own });
    if (asset) {                                   // cache first; your own assets refresh for next time
      if (!hit) return fromNetwork();
      if (own) e.waitUntil(fromNetwork().catch(() => {}));
      return hit;
    }
    try { return await fromNetwork(); } catch (err) { if (hit) return hit; throw err; }   // code: network first
  }));
});
