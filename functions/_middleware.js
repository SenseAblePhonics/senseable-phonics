import { OLD_URLS } from './_lib/old-urls.js';

// Send old WordPress URLs to their new pages. WordPress links end with a slash,
// so match both "/slug" and "/slug/". The _redirects file has a 4 KB limit,
// which is too small for the whole list, so the list lives in _lib/old-urls.js.
export async function onRequest(context) {
  const { request } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return context.next();
  const url = new URL(request.url);
  let path = url.pathname;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  const target = OLD_URLS[path];
  if (!target) return context.next();
  return Response.redirect(url.origin + target, 301);
}
