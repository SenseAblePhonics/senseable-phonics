// British female Google voice for every spoken line (route: GET /api/tts?text=...).
// Fetches the en-GB Google Translate speech audio for the text and caches it
// at the Cloudflare edge, so every browser and phone plays the same voice.
// Add &slow=1 for a clear, slow reading of letter sounds and clues.

const MAX_LEN = 220;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const ALLOWED = /^[\p{L}\p{N}\s.,!?'"’\-:;()]+$/u;

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const text = (url.searchParams.get('text') || '').replace(/\s+/g, ' ').trim();
  const slow = url.searchParams.get('slow') === '1';
  if (!text || text.length > MAX_LEN || !ALLOWED.test(text)) {
    return new Response('Bad text', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const cache = caches.default;
  const cacheUrl = 'https://senseable.com/api/tts?text=' + encodeURIComponent(text) + (slow ? '&slow=1' : '');
  const cacheKey = new Request(cacheUrl);
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const speed = slow ? '0.24' : '1';
  const upstream = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-GB&ttsspeed=' + speed + '&q=' + encodeURIComponent(text);
  let res;
  try {
    res = await fetch(upstream, {
      headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
  } catch (e) {
    return new Response('Voice is not available', { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.startsWith('audio/')) {
    return new Response('Voice is not available', { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
  const audio = await res.arrayBuffer();
  const out = new Response(audio, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audio.byteLength),
      'Cache-Control': 'public, max-age=2592000',
    },
  });
  try { await cache.put(cacheKey, out.clone()); } catch (e) {}
  return out;
}
