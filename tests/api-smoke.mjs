// HTTP smoke test for the member API (works against `wrangler pages dev` or production).
// Usage: node tests/api-smoke.mjs [baseUrl]
// Creates one throw-away member, then logs out. Safe to re-run (unique email each time).

const BASE = (process.argv[2] || 'http://127.0.0.1:8799').replace(/\/$/, '');
const email = `smoke-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
const runIp = '198.51.100.' + (1 + Math.floor(Math.random() * 250));
const password = 'SmokeTest-1234';
let cookie = '';
let failures = 0;

function check(name, cond, extra) {
  if (cond) console.log(`PASS ${name}`);
  else { failures++; console.log(`FAIL ${name}`, extra !== undefined ? JSON.stringify(extra) : ''); }
}

async function call(method, path, body, extraHeaders) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'CF-Connecting-IP': runIp,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(extraHeaders || {}),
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
check('lessons 58', lessons.status === 200 && Array.isArray(lessons.data.lessons) && lessons.data.lessons.length === 58, lessons.status === 200 ? { count: lessons.data.lessons && lessons.data.lessons.length } : lessons);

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

// Public form rate limit (only counts when the caller sends a client IP, as Cloudflare does live)
const ipHdr = { 'CF-Connecting-IP': '203.0.113.7' };
let limited = 0;
for (let i = 0; i < 7; i++) {
  const r = await call('POST', '/api/forgot', { email: 'nobody@example.com' }, ipHdr);
  if (r.status === 429) limited++;
}
check('forgot rate limit gives 429', limited >= 1, limited);

// ---------- Student, parent and teacher roles ----------
const stamp = Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);
const teacherEmail = `teacher-${stamp}@example.com`;
const parentEmail = `parent-${stamp}@example.com`;
const otherParentEmail = `other-parent-${stamp}@example.com`;
const studentUser = `st${stamp}`.slice(0, 20);
const studentPin = '4821';

const tSignup = await call('POST', '/api/signup', { name: 'Test Teacher', email: teacherEmail, password, role: 'teacher' });
check('teacher signup 200 + role teacher', tSignup.status === 200 && tSignup.data.user && tSignup.data.user.role === 'teacher', tSignup);

const badRole = await call('POST', '/api/signup', { name: 'Bad Role', email: `bad-${stamp}@example.com`, password, role: 'student' });
check('signup cannot self-register as student 400', badRole.status === 400, badRole);

const emptyClass = await call('GET', '/api/students');
check('teacher class starts empty with limit 60', emptyClass.status === 200 && emptyClass.data.students.length === 0 && emptyClass.data.limit === 60 && emptyClass.data.role === 'teacher', emptyClass);

const badPin = await call('POST', '/api/students', { name: 'Maya', username: studentUser, pin: '12', program: 'mid' });
check('student bad pin 400', badPin.status === 400, badPin);

const addStudent = await call('POST', '/api/students', { name: 'Maya', username: studentUser, pin: studentPin, program: 'mid' });
check('teacher adds student 200', addStudent.status === 200 && addStudent.data.student && addStudent.data.student.username === studentUser && addStudent.data.student.program === 'mid' && addStudent.data.student.email === undefined, addStudent);
const studentId = addStudent.data && addStudent.data.student && addStudent.data.student.id;

const dupStudent = await call('POST', '/api/students', { name: 'Maya Two', username: studentUser, pin: '9999', program: 'basic' });
check('duplicate student username 409', dupStudent.status === 409, dupStudent);

const editStudent = await call('PATCH', '/api/students', { id: studentId, name: 'Maya Rose', username: studentUser, program: 'advanced', pin: '9152' });
check('teacher edits student program and code 200', editStudent.status === 200 && editStudent.data.student.name === 'Maya Rose' && editStudent.data.student.program === 'advanced', editStudent);

const invite = await call('POST', '/api/invite', { studentId, email: parentEmail });
const inviteLink = invite.data && invite.data.link;
check('teacher invites parent 200 (link when email is off)', invite.status === 200 && invite.data.ok === true && (invite.data.emailed === true || typeof inviteLink === 'string'), invite);
const inviteToken = inviteLink ? new URL(inviteLink).searchParams.get('invite') : '';
check('invite link points to /parent with token', !inviteLink || (/^https?:\/\/[^/]+\/parent\?invite=/.test(inviteLink) && inviteToken.length > 20), inviteLink);

const inviteBad = await call('POST', '/api/invite', { studentId, email: 'not-an-email' });
check('invite bad email 400', inviteBad.status === 400, inviteBad);

// log the teacher out, then sign in as a student with username + secret code
await call('POST', '/api/logout');
const studentWrong = await call('POST', '/api/login', { email: studentUser, password: '0000' });
check('student wrong code 401', studentWrong.status === 401, studentWrong);
const studentLogin = await call('POST', '/api/login', { email: studentUser, password: '9152' });
check('student login with new code 200, email hidden', studentLogin.status === 200 && studentLogin.data.user.role === 'student' && studentLogin.data.user.email === '' && studentLogin.data.user.username === studentUser && studentLogin.data.user.program === 'advanced', studentLogin);

const studentMe = await call('GET', '/api/me');
check('student me 200', studentMe.status === 200 && studentMe.data.user.role === 'student', studentMe);
const studentStudents = await call('GET', '/api/students');
check('student cannot use class tools 403', studentStudents.status === 403, studentStudents);
const studentInvite = await call('POST', '/api/invite', { studentId, email: parentEmail });
check('student cannot invite parent 403', studentInvite.status === 403, studentInvite);
await call('POST', '/api/logout');

// parent account: free limit 8, cannot invite, accepts the teacher's invitation
const pSignup = await call('POST', '/api/signup', { name: 'Test Parent', email: otherParentEmail, password, role: 'parent' });
check('parent signup 200 + role parent', pSignup.status === 200 && pSignup.data.user && pSignup.data.user.role === 'parent', pSignup);
const pList = await call('GET', '/api/students');
check('parent starts with empty list and limit 8', pList.status === 200 && pList.data.students.length === 0 && pList.data.limit === 8 && pList.data.role === 'parent', pList);
const pInvite = await call('POST', '/api/invite', { studentId, email: parentEmail });
check('parent cannot invite 403', pInvite.status === 403, pInvite);
if (inviteToken) {
  const wrongAccept = await call('POST', '/api/invite/accept', { token: inviteToken });
  check('invite accept by wrong email 403', wrongAccept.status === 403, wrongAccept);
  await call('POST', '/api/logout');
  const invitedSignup = await call('POST', '/api/signup', { name: 'Invited Parent', email: parentEmail, password, role: 'parent' });
  check('invited parent signup 200', invitedSignup.status === 200, invitedSignup);
  const accept = await call('POST', '/api/invite/accept', { token: inviteToken });
  check('invite accept 200 + student linked', accept.status === 200 && accept.data.ok === true && accept.data.student && accept.data.student.id === studentId, accept);
  const acceptAgain = await call('POST', '/api/invite/accept', { token: inviteToken });
  check('invite token is single use 400', acceptAgain.status === 400, acceptAgain);
  const linked = await call('GET', '/api/students');
  check('parent now sees linked child', linked.status === 200 && linked.data.students.some((s) => s.id === studentId), linked);
} else {
  console.log('SKIP invite accept flow: email sending is on, so no link was returned in this environment.');
}
const report = await call('POST', '/api/report', {});
check('teacher/parent report 200 or 503 when email is off', report.status === 200 || report.status === 503, report);

const progressStudent = await call('PUT', '/api/progress', { progress: { letters: ['A', 'B'], lessons: [1], games: {} } });
// a parent's own progress endpoint still works on their own row (kept for old members)
check('parent progress endpoint works', progressStudent.status === 200, progressStudent);
await call('POST', '/api/logout');
const studentsAfterLogout = await call('GET', '/api/students');
check('students after logout 401', studentsAfterLogout.status === 401, studentsAfterLogout);

// ---------- Removing a child or student ----------
const t2Email = `teacher2-${stamp}@example.com`;
const p2Email = `parent2-${stamp}@example.com`;
const s2User = `k2${stamp}`.slice(0, 20);
const t2Signup = await call('POST', '/api/signup', { name: 'Teacher Two', email: t2Email, password, role: 'teacher' });
check('teacher 2 signup 200', t2Signup.status === 200, t2Signup);
const add2 = await call('POST', '/api/students', { name: 'Kid Two', username: s2User, pin: '4821', program: 'basic' });
const s2Id = add2.data && add2.data.student && add2.data.student.id;
check('teacher 2 adds student', add2.status === 200 && !!s2Id, add2);
const inv2 = await call('POST', '/api/invite', { studentId: s2Id, email: p2Email });
const tok2 = inv2.data && inv2.data.link ? new URL(inv2.data.link).searchParams.get('invite') : '';
await call('POST', '/api/logout');
if (tok2) {
  const p2Signup = await call('POST', '/api/signup', { name: 'Parent Two', email: p2Email, password, role: 'parent' });
  check('parent 2 signup 200', p2Signup.status === 200, p2Signup);
  const acc2 = await call('POST', '/api/invite/accept', { token: tok2 });
  check('parent 2 accepts invite', acc2.status === 200, acc2);
  const wrongRemove = await call('DELETE', '/api/students', { id: 999999 });
  check('remove student not in list 403', wrongRemove.status === 403, wrongRemove);
  const rmParent = await call('DELETE', '/api/students', { id: s2Id });
  check('parent removes child, student login kept for teacher', rmParent.status === 200 && rmParent.data.ok === true && rmParent.data.deleted === false, rmParent);
  const p2List = await call('GET', '/api/students');
  check('parent list is empty after remove', p2List.status === 200 && p2List.data.students.length === 0, p2List);
  const rmAgain = await call('DELETE', '/api/students', { id: s2Id });
  check('remove child not linked 403', rmAgain.status === 403, rmAgain);
  await call('POST', '/api/logout');
  const t2Login = await call('POST', '/api/login', { email: t2Email, password });
  check('teacher 2 login 200', t2Login.status === 200, t2Login);
  const rmTeacher = await call('DELETE', '/api/students', { id: s2Id });
  check('teacher removes last link and deletes student login', rmTeacher.status === 200 && rmTeacher.data.deleted === true, rmTeacher);
  const goneLogin = await call('POST', '/api/login', { email: s2User, password: '4821' });
  check('deleted student cannot log in 401', goneLogin.status === 401, goneLogin);
  await call('POST', '/api/logout');
} else {
  console.log('SKIP parent remove flow: no invite link returned.');
  const rmTeacher = await call('DELETE', '/api/students', { id: s2Id });
  check('teacher removes own student', rmTeacher.status === 200 && rmTeacher.data.deleted === true, rmTeacher);
  await call('POST', '/api/logout');
}

// ---------- Deleting an adult account and its data ----------
// Uses the throw-away accounts made above, so no extra signups are needed.
const kidSelfDelLogin = await call('POST', '/api/login', { email: studentUser, password: '9152' });
check('delete flow: child logs in before self-delete check', kidSelfDelLogin.status === 200, kidSelfDelLogin);
const kidSelfDel = await call('DELETE', '/api/account', { confirm: true, password: '9152' });
check('delete flow: child cannot delete own account 403', kidSelfDel.status === 403, kidSelfDel);
const kidMe = await call('GET', '/api/me');
check('delete flow: child session stays after blocked delete', kidMe.status === 200 && kidMe.data.user.role === 'student', kidMe);
await call('POST', '/api/logout');

const parentDelLogin = await call('POST', '/api/login', { email: otherParentEmail, password });
check('delete flow: parent logs in 200', parentDelLogin.status === 200, parentDelLogin);
const parentDelWrong = await call('DELETE', '/api/account', { confirm: true, password: 'WrongPass-999' });
check('delete flow: parent delete wrong password 403', parentDelWrong.status === 403, parentDelWrong);
const parentStill = await call('GET', '/api/me');
check('delete flow: parent account still open after wrong password', parentStill.status === 200, parentStill);
const parentDel = await call('DELETE', '/api/account', { confirm: true, password });
check('delete flow: parent deletes account 200 + cookie cleared', parentDel.status === 200 && parentDel.data.ok === true && cookie === '', parentDel);
const parentMeGone = await call('GET', '/api/me');
check('delete flow: deleted parent session is gone 401', parentMeGone.status === 401, parentMeGone);
const parentRelogin = await call('POST', '/api/login', { email: otherParentEmail, password });
check('delete flow: deleted parent cannot sign in 401', parentRelogin.status === 401, parentRelogin);

if (inviteToken) {
  const linkedParentLogin = await call('POST', '/api/login', { email: parentEmail, password });
  check('delete flow: linked parent logs in 200', linkedParentLogin.status === 200, linkedParentLogin);
  const linkedParentDel = await call('DELETE', '/api/account', { confirm: true, password });
  check('delete flow: linked parent deletes own account 200', linkedParentDel.status === 200 && linkedParentDel.data.ok === true, linkedParentDel);
}
const teacherDelLogin = await call('POST', '/api/login', { email: teacherEmail, password });
check('delete flow: teacher logs in 200', teacherDelLogin.status === 200, teacherDelLogin);
if (inviteToken) {
  const still = await call('GET', '/api/students');
  check('delete flow: parent deletion keeps child made by teacher', still.status === 200 && still.data.students.some((s) => s.id === studentId), still);
}
const teacherNoConfirm = await call('DELETE', '/api/account', {});
check('delete flow: delete needs confirm 400', teacherNoConfirm.status === 400, teacherNoConfirm);
const teacherNoPass = await call('DELETE', '/api/account', { confirm: true });
check('delete flow: delete needs password 400', teacherNoPass.status === 400, teacherNoPass);
const teacherBadPass = await call('DELETE', '/api/account', { confirm: true, password: 'WrongPass-999' });
check('delete flow: teacher delete wrong password 403', teacherBadPass.status === 403, teacherBadPass);
const teacherStill = await call('GET', '/api/me');
check('delete flow: teacher account still open after wrong password', teacherStill.status === 200 && teacherStill.data.user.role === 'teacher', teacherStill);
const teacherDel = await call('DELETE', '/api/account', { confirm: true, password });
check('delete flow: teacher deletes account 200 + cookie cleared', teacherDel.status === 200 && teacherDel.data.ok === true && cookie === '', teacherDel);
const teacherMeGone = await call('GET', '/api/me');
check('delete flow: deleted teacher session is gone 401', teacherMeGone.status === 401, teacherMeGone);
const teacherRelogin = await call('POST', '/api/login', { email: teacherEmail, password });
check('delete flow: deleted teacher cannot sign in 401', teacherRelogin.status === 401, teacherRelogin);
const kidGoneLogin = await call('POST', '/api/login', { email: studentUser, password: '9152' });
check('delete flow: child login made by teacher is deleted 401', kidGoneLogin.status === 401, kidGoneLogin);

// ---------- Login throttling ----------
const badStatuses = [];
for (let i = 0; i < 8; i++) {
  const r = await call('POST', '/api/login', { email: t2Email, password: 'WrongPass-999' });
  badStatuses.push(r.status);
}
check('login lockout: first 7 wrong tries 401, 8th locks with 429', badStatuses.slice(0, 7).every((s) => s === 401) && badStatuses[7] === 429, badStatuses);
const lockedRight = await call('POST', '/api/login', { email: t2Email, password });
check('login locked even with right password 429', lockedRight.status === 429, lockedRight);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
