// HTTP smoke test for the member API (works against `wrangler pages dev` or production).
// Usage: node tests/api-smoke.mjs [baseUrl]
// Creates one throw-away member, then logs out. Safe to re-run (unique email each time).

const BASE = (process.argv[2] || 'http://127.0.0.1:8799').replace(/\/$/, '');
const email = `smoke-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
const password = 'SmokeTest-1234';
let cookie = '';
let failures = 0;

function check(name, cond, extra) {
  if (cond) console.log(`PASS ${name}`);
  else { failures++; console.log(`FAIL ${name}`, extra !== undefined ? JSON.stringify(extra) : ''); }
}

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of setCookies) {
    const pair = c.split(';')[0];
    if (pair.startsWith('sa_session=')) cookie = pair.endsWith('sa_session=') ? '' : pair;
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  return { status: res.status, data, setCookies };
}

const health = await call('GET', '/api/health');
check('health 200', health.status === 200 && health.data.ok === true, health);

const signup = await call('POST', '/api/signup', { name: 'Smoke Tester', email, password });
check('signup 200 + user + cookie', signup.status === 200 && signup.data.user && signup.data.user.email === email && !('pass_hash' in signup.data.user) && signup.data.user.plan === 'free' && cookie !== '', signup);
check('cookie flags', signup.setCookies.some((c) => /HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Lax/.test(c) && /Path=\//.test(c) && /Max-Age=2592000/.test(c)), signup.setCookies);

const dup = await call('POST', '/api/signup', { name: 'Dup', email, password: 'AnotherPass1' });
check('duplicate signup 409', dup.status === 409 && /already exists/i.test(dup.data.error || ''), dup);

const weak = await call('POST', '/api/signup', { name: 'Weak', email: 'weak-' + Date.now() + '@example.com', password: 'short' });
check('short password 400', weak.status === 400, weak);

const me = await call('GET', '/api/me');
check('me 200 after signup', me.status === 200 && me.data.user.email === email && me.data.progress && Array.isArray(me.data.progress.letters), me);

const put = await call('PUT', '/api/progress', { progress: { letters: ['A', 'B', 'A', 'Z', '!'], lessons: [1, 2, 2], games: { asteroids: { best: 12, plays: 3 }, bad: 'nope' } } });
check('put progress 200 sanitized', put.status === 200 && JSON.stringify(put.data.progress.letters) === '["A","B","Z"]' && JSON.stringify(put.data.progress.lessons) === '[1,2]' && put.data.progress.games.asteroids.best === 12 && !('bad' in put.data.progress.games), put);

const got = await call('GET', '/api/progress');
check('get progress matches', got.status === 200 && JSON.stringify(got.data.progress.letters) === '["A","B","Z"]', got);

const lessons = await call('GET', '/api/lessons');
check('lessons 59', lessons.status === 200 && Array.isArray(lessons.data.lessons) && lessons.data.lessons.length === 59, lessons.status === 200 ? { count: lessons.data.lessons && lessons.data.lessons.length } : lessons);

const membersForbidden = await call('GET', '/api/members');
check('members 403 for member', membersForbidden.status === 403, membersForbidden);

await call('POST', '/api/logout');
const meAfterLogout = await call('GET', '/api/me');
check('me 401 after logout', meAfterLogout.status === 401, meAfterLogout);

const wrong = await call('POST', '/api/login', { email, password: 'WrongPassword1' });
check('login wrong password 401', wrong.status === 401, wrong);

const login = await call('POST', '/api/login', { email, password });
check('login 200', login.status === 200 && login.data.user && login.data.user.email === email && cookie !== '', login);

const meAgain = await call('GET', '/api/me');
check('me 200 after login + progress kept', meAgain.status === 200 && meAgain.data.progress.games.asteroids.best === 12, meAgain);

// logout again to leave a clean session table
await call('POST', '/api/logout');

// Billing + waitlist (payments stay off in local dev unless Stripe env vars are set)
const billingInfo = await call('GET', '/api/billing');
check('billing 200 + payments flag', billingInfo.status === 200 && typeof billingInfo.data.payments === 'boolean' && billingInfo.data.waitlist === true, billingInfo);

const wlEmail = `wl-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
const wl1 = await call('POST', '/api/waitlist', { name: 'Wait List', email: wlEmail, plan: 'annual' });
check('waitlist 200', wl1.status === 200 && wl1.data.ok === true, wl1);
const wl2 = await call('POST', '/api/waitlist', { name: 'Wait List', email: wlEmail.toUpperCase(), plan: 'monthly' });
check('waitlist same email again 200', wl2.status === 200 && wl2.data.ok === true, wl2);
const wlBad = await call('POST', '/api/waitlist', { name: 'Bad', email: 'not-an-email', plan: 'monthly' });
check('waitlist bad email 400', wlBad.status === 400, wlBad);

const coNoAuth = await call('POST', '/api/checkout', { plan: 'monthly' });
check('checkout without sign-in 401 or 503', coNoAuth.status === 401 || coNoAuth.status === 503, coNoAuth);

const badHook = await fetch(BASE + '/api/stripe-webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"x"}' });
check('webhook without signature 400 or 503', badHook.status === 400 || badHook.status === 503, badHook.status);

// Password reset (without email keys, forgot returns a clear 503; reset rejects a bad token)
const forgotBad = await call('POST', '/api/forgot', { email: 'not-an-email' });
check('forgot bad email 400 or 503', forgotBad.status === 400 || forgotBad.status === 503, forgotBad);
const forgotReq = await call('POST', '/api/forgot', { email });
check('forgot 503 or 200', forgotReq.status === 503 || forgotReq.status === 200, forgotReq);
const resetBad = await call('POST', '/api/reset', { token: 'nope', password: 'NewPassword-123' });
check('reset bad token 400', resetBad.status === 400, resetBad);
const resetShort = await call('POST', '/api/reset', { token: 'nope', password: 'short' });
check('reset short password 400', resetShort.status === 400, resetShort);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
