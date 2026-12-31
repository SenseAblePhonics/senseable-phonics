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

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
