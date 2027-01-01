// SenseAble Phonics service worker — keeps the games and pages working offline.
// Pages, scripts and styles use network-first, so a new deploy reaches returning
// users on their next online load. Fonts, images and the 3D library are served
// from the cache and refreshed in the background (stale-while-revalidate).
// VERSION is stamped at build time by scripts/stage.sh.
const VERSION = 'v1';
const CACHE = 'senseable-' + VERSION;
const OFFLINE_URL = '/offline.html';

const CORE = [
  '/',
  '/learn',
  '/manual',
  '/blog',
  '/phonics-games',
  '/worksheets',
  '/teacher-tools',
  '/packs',
  '/lesson',
  '/offline.html',
  '/manifest.webmanifest',
  '/css/site.css',
  '/assets/fonts/baloo2-latin.woff2',
  '/assets/fonts/nunito-latin.woff2',
  '/assets/img/owl-mascot-64.webp',
  '/assets/img/owl-mascot-192.webp',
  '/assets/img/owl-mascot-512.webp',
  '/assets/img/hero-kids-480.webp',
  '/assets/img/hero-kids-800.webp',
  '/assets/img/hero-kids-1248.webp',
  '/assets/img/icon-192.png',
  '/assets/img/icon-512.png',
  '/assets/img/symbols/a.webp',
  '/assets/img/symbols/b.webp',
  '/assets/img/symbols/c.webp',
  '/assets/img/symbols/d.webp',
  '/assets/img/symbols/e.webp',
  '/assets/img/symbols/f.webp',
  '/assets/img/symbols/g.webp',
  '/assets/img/symbols/h.webp',
  '/assets/img/symbols/i.webp',
  '/assets/img/symbols/j.webp',
  '/assets/img/symbols/k.webp',
  '/assets/img/symbols/l.webp',
  '/assets/img/symbols/m.webp',
  '/assets/img/symbols/n.webp',
  '/assets/img/symbols/o.webp',
  '/assets/img/symbols/p.webp',
  '/assets/img/symbols/q.webp',
  '/assets/img/symbols/r.webp',
  '/assets/img/symbols/s.webp',
  '/assets/img/symbols/t.webp',
  '/assets/img/symbols/u.webp',
  '/assets/img/symbols/v.webp',
  '/assets/img/symbols/w.webp',
  '/assets/img/symbols/x.webp',
  '/assets/img/symbols/y.webp',
  '/assets/img/symbols/z.webp',
  '/assets/img/symbols/soft-c.webp',
  '/assets/img/symbols/soft-g.webp',
  '/assets/img/symbols/short-vowels.webp',
  '/assets/img/symbols/short-long-vowels.webp',
  '/assets/img/symbols/consonants.webp',
  '/js/offline.js',
  '/js/comfort.js',
  '/js/kit.js',
  '/js/audio.js',
  '/js/main.js',
  '/js/learning.js',
  '/js/learn-data.js',
  '/js/member.js',
  '/js/entry.js',
  '/js/teacher.js',
  '/js/manual-data.js',
  '/js/manual.js',
  '/js/share.js',
  '/js/hero3d.js',
  '/js/join.js',
  '/js/lesson.js',
  '/js/lesson-content.js',
  '/js/sight-data.js',
  '/js/worksheets.js',
  '/js/teacher-tools.js',
  '/js/packs.js',
  '/js/pack-data.js',
  '/js/games/asteroids.js',
  '/js/games/blend.js',
  '/js/games/breaker.js',
  '/js/games/bubbles.js',
  '/js/games/builders.js',
  '/js/games/catcher.js',
  '/js/games/memory.js',
  '/js/games/pals.js',
  '/js/games/rhyme.js',
  '/js/games/safari.js',
  '/js/games/sightwords.js',
  '/js/games/missing.js',
  '/js/games/syllables.js',
  '/js/games/trace.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing file must not stop the whole offline cache from being made.
    await Promise.all(CORE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('senseable-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameSite = url.origin === self.location.origin;
  const cdn = url.hostname === 'cdn.jsdelivr.net';
  // Member data always comes fresh from the server, never from the cache.
  if (sameSite && url.pathname.startsWith('/api/')) return;
  if (!sameSite && !cdn) return;
  if (req.headers.has('range')) return;

  // Network-first: try the server, save a copy, and use the cache only offline.
  const networkFirst = async (fallbackToOfflinePage) => {
    try {
      // no-cache asks the server to confirm the file is still current (ETag), so
      // a new deploy is picked up even if the browser holds an old copy.
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok && sameSite) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(req, { ignoreSearch: fallbackToOfflinePage });
      if (saved) return saved;
      if (!fallbackToOfflinePage) return Response.error();
      const offline = await cache.match(OFFLINE_URL);
      return offline || Response.error();
    }
  };

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(true));
    return;
  }

  const p = url.pathname;
  const freshCode = sameSite && (p.startsWith('/js/') || p.startsWith('/css/'));
  if (freshCode) {
    event.respondWith(networkFirst(false));
    return;
  }

  // Everything else: serve the cached copy at once, then refresh it in the background.
  // waitUntil is called right away (not after an await) so the browser keeps the
  // worker alive until the fresh copy is saved.
  const cacheReady = caches.open(CACHE);
  const refresh = cacheReady.then(async (cache) => {
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) {
        await cache.put(req, res.clone());
      }
      return res;
    } catch (err) {
      return null;
    }
  });
  event.waitUntil(refresh);
  event.respondWith((async () => {
    const cache = await cacheReady;
    const hit = await cache.match(req);
    if (hit) return hit;
    return (await refresh) || Response.error();
  })());
});
