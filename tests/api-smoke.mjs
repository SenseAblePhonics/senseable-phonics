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

// ---------- Teacher class join code ----------
const classTeacherEmail = `class-teacher-${stamp}@example.com`;
const ctSignup = await call('POST', '/api/signup', { name: 'Class Teacher', email: classTeacherEmail, password, role: 'teacher' });
check('class flow: teacher signs up 200', ctSignup.status === 200 && ctSignup.data.user.role === 'teacher', ctSignup);
const noClass = await call('GET', '/api/class');
check('class flow: no class at first', noClass.status === 200 && noClass.data.class === null, noClass);
const classNoName = await call('POST', '/api/class', { name: '', program: 'basic' });
check('class flow: class needs a name 400', classNoName.status === 400, classNoName);
const classMade = await call('POST', '/api/class', { name: 'Room 12', program: 'mid' });
const classInfo = classMade.data && classMade.data.class;
check('class flow: teacher makes class with 6-char code', classMade.status === 200 && classInfo && classInfo.name === 'Room 12' && classInfo.program === 'mid' && /^[A-Z2-9]{6}$/.test(classInfo.joinCode) && classInfo.studentCount === 0, classMade);
const classAgain = await call('POST', '/api/class', { name: 'Room 13' });
check('class flow: second class 409', classAgain.status === 409, classAgain);
await call('POST', '/api/logout');

if (inviteToken) {
  const parentClassLogin = await call('POST', '/api/login', { email: parentEmail, password });
  const parentClass = await call('GET', '/api/class');
  check('class flow: parent cannot use class codes 403', parentClassLogin.status === 200 && parentClass.status === 403, parentClass);
  const parentMakeClass = await call('POST', '/api/class', { name: 'Nope' });
  check('class flow: parent cannot make a class 403', parentMakeClass.status === 403, parentMakeClass);
  await call('POST', '/api/logout');
}

const codeTypo = classInfo.joinCode.slice(0, 5) + (classInfo.joinCode[5] === '2' ? '3' : '2');
const joinBadFormat = await call('POST', '/api/class/join', { code: 'ABC', name: 'Maya' });
check('class flow: join bad code format 400 and shows a valid example', joinBadFormat.status === 400 && /K7M2QP/.test(joinBadFormat.data.error || ''), joinBadFormat);
const joinBadName = await call('POST', '/api/class/join', { code: classInfo.joinCode, name: '<script>!' });
check('class flow: join bad name 400', joinBadName.status === 400, joinBadName);
const joinWrong = await call('POST', '/api/class/join', { code: codeTypo, name: 'Maya' });
check('class flow: join wrong code 404', joinWrong.status === 404, joinWrong);
const joinMissingName = await call('POST', '/api/class/join', { code: classInfo.joinCode, name: '   ' });
check('class flow: join missing name 400', joinMissingName.status === 400, joinMissingName);
const codeSpaced = ' ' + classInfo.joinCode.slice(0, 3).toLowerCase() + '-' + classInfo.joinCode.slice(3).toLowerCase() + ' ';
const joinOne = await call('POST', '/api/class/join', { code: codeSpaced, name: 'Maya' });
const firstChild = joinOne.data && joinOne.data.user;
check('class flow: child joins with code and name', joinOne.status === 200 && firstChild && firstChild.role === 'student' && firstChild.name === 'Maya' && firstChild.program === 'mid' && firstChild.email === '' && joinOne.data.created === true && cookie !== '', joinOne);
check('class flow: child gets a safe login name', /^[a-z][a-z0-9]{2,19}$/.test(firstChild && firstChild.username), firstChild && firstChild.username);
const childMe = await call('GET', '/api/me');
check('class flow: joined child is signed in', childMe.status === 200 && childMe.data.user.id === firstChild.id, childMe);
const childGetClass = await call('GET', '/api/class');
check('class flow: student cannot see class code 403', childGetClass.status === 403, childGetClass);
const childMakeClass = await call('POST', '/api/class', { name: 'Nope' });
check('class flow: student cannot make a class 403', childMakeClass.status === 403, childMakeClass);
await call('POST', '/api/logout');
const joinAgain = await call('POST', '/api/class/join', { code: classInfo.joinCode, name: '  maya  ' });
check('class flow: same name signs in to same child', joinAgain.status === 200 && joinAgain.data.created === false && joinAgain.data.user.id === firstChild.id && joinAgain.data.user.username === firstChild.username, joinAgain);
await call('POST', '/api/logout');
const joinTwo = await call('POST', '/api/class/join', { code: classInfo.joinCode, name: 'Jay' });
check('class flow: second child joins', joinTwo.status === 200 && joinTwo.data.created === true && joinTwo.data.user.id !== firstChild.id, joinTwo);
await call('POST', '/api/logout');

const ctLogin = await call('POST', '/api/login', { email: classTeacherEmail, password });
check('class flow: class teacher login 200', ctLogin.status === 200, ctLogin);
const ctClass = await call('GET', '/api/class');
check('class flow: class shows two students and code', ctClass.status === 200 && ctClass.data.class.studentCount === 2 && ctClass.data.class.joinCode === classInfo.joinCode, ctClass);
const ctStudents = await call('GET', '/api/students');
check('class flow: teacher sees joined children', ctStudents.status === 200 && ctStudents.data.students.length === 2 && ctStudents.data.students.some((s) => s.name === 'Maya' && s.codeOnly === true) && ctStudents.data.students.some((s) => s.name === 'Jay' && s.codeOnly === true), ctStudents);
const classPatch = await call('PATCH', '/api/class', { name: 'Room 12 Reading', program: 'advanced' });
check('class flow: teacher renames class and program', classPatch.status === 200 && classPatch.data.class.name === 'Room 12 Reading' && classPatch.data.class.program === 'advanced', classPatch);
const classRotate = await call('PATCH', '/api/class', { newCode: true });
const newCode = classRotate.data && classRotate.data.class && classRotate.data.class.joinCode;
check('class flow: new code is different 6 chars', classRotate.status === 200 && /^[A-Z2-9]{6}$/.test(newCode) && newCode !== classInfo.joinCode, classRotate);
const oldCodeJoin = await call('POST', '/api/class/join', { code: classInfo.joinCode, name: 'Old Code Kid' });
check('class flow: old code stops working 404', oldCodeJoin.status === 404, oldCodeJoin);
const dupManualUser = `m2${stamp}`.slice(0, 20);
const dupManual = await call('POST', '/api/students', { name: 'Maya', username: dupManualUser, pin: '4821', program: 'basic' });
check('class flow: teacher adds a second child named Maya', dupManual.status === 200, dupManual);
const dupJoin = await call('POST', '/api/class/join', { code: newCode, name: 'MAYA' });
check('class flow: duplicate name asks teacher for help 409', dupJoin.status === 409 && /more than one child/i.test(dupJoin.data.error || ''), dupJoin);
await call('POST', '/api/logout');
const newJoin = await call('POST', '/api/class/join', { code: newCode, name: 'New Kid' });
check('class flow: new code works and uses new class program', newJoin.status === 200 && newJoin.data.created === true && newJoin.data.user.program === 'advanced', newJoin);
await call('POST', '/api/logout');
const ctLogin2 = await call('POST', '/api/login', { email: classTeacherEmail, password });
check('class flow: class teacher login again 200', ctLogin2.status === 200, ctLogin2);
const stopJoining = await call('PATCH', '/api/class', { joining: false });
check('class flow: teacher stops new children joining', stopJoining.status === 200 && stopJoining.data.class.joining === false, stopJoining);
const blockedJoin = await call('POST', '/api/class/join', { code: newCode, name: 'Blocked Kid' });
check('class flow: new child blocked when joining is off 403', blockedJoin.status === 403 && /not taking new children/i.test(blockedJoin.data.error || ''), blockedJoin);
const existingJoinOff = await call('POST', '/api/class/join', { code: newCode, name: 'New Kid' });
check('class flow: existing child still signs in when joining is off', existingJoinOff.status === 200 && existingJoinOff.data.created === false && existingJoinOff.data.user.name === 'New Kid', existingJoinOff);
await call('POST', '/api/logout');
const ctLogin3 = await call('POST', '/api/login', { email: classTeacherEmail, password });
check('class flow: class teacher login third time 200', ctLogin3.status === 200, ctLogin3);
const openJoining = await call('PATCH', '/api/class', { joining: true });
check('class flow: teacher allows new children again', openJoining.status === 200 && openJoining.data.class.joining === true, openJoining);
const allowedJoin = await call('POST', '/api/class/join', { code: newCode, name: 'Allowed Kid' });
check('class flow: new child can join after joining is on', allowedJoin.status === 200 && allowedJoin.data.created === true, allowedJoin);
await call('POST', '/api/logout');
const ctLogin4 = await call('POST', '/api/login', { email: classTeacherEmail, password });
check('class flow: class teacher login fourth time 200', ctLogin4.status === 200, ctLogin4);
const ctDel = await call('DELETE', '/api/account', { confirm: true, password });
check('class flow: teacher deletes account and class 200', ctDel.status === 200 && ctDel.data.ok === true && cookie === '', ctDel);
const joinDeleted = await call('POST', '/api/class/join', { code: newCode, name: 'After Delete' });
check('class flow: class code stops after teacher deletes 404', joinDeleted.status === 404, joinDeleted);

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
