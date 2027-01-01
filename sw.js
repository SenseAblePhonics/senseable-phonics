// SenseAble Phonics service worker — keeps the games and pages working offline.
// Pages use network-first; scripts, styles, fonts, images and the 3D library are cache-first.
const VERSION = 'v1';
const CACHE = 'senseable-' + VERSION;
const OFFLINE_URL = '/offline.html';

const CORE = [
  '/',
  '/learn',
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
  '/js/offline.js',
  '/js/kit.js',
  '/js/audio.js',
  '/js/main.js',
  '/js/learning.js',
  '/js/learn-data.js',
  '/js/member.js',
  '/js/entry.js',
  '/js/teacher.js',
  '/js/manual-data.js',
  '/js/hero3d.js',
  '/js/join.js',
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

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok && sameSite) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      } catch (err) {
        const cache = await caches.open(CACHE);
        const saved = await cache.match(req, { ignoreSearch: true });
        if (saved) return saved;
        const offline = await cache.match(OFFLINE_URL);
        return offline || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
