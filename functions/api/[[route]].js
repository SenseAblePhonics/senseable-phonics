// SenseAble Phonics member API — Cloudflare Pages Functions (route: /api/*).
// Data lives in D1 (env.DB). See db/schema.sql and functions/_lib/*.
import { json, err, getCookie, sessionCookie, clearSessionCookie, SESSION_COOKIE, SESSION_DAYS, randomToken, sha256Hex } from '../_lib/http.js';
import { hashPassword, verifyPassword } from '../_lib/auth.js';
import { phpassVerify } from '../_lib/phpass.js';
import { billingConfig, stripePost, stripeGet, stripeCancel, verifyStripeSignature } from '../_lib/billing.js';
import { emailConfig, sendEmail } from '../_lib/email.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY_PROGRESS = { letters: [], lessons: [], games: {} };
const MSG_BAD_LOGIN = 'That email, username or password is not right.';
const MSG_NEEDS_RESET = 'This account needs a new password. Contact support and we will set you up.';

const USERNAME_RE = /^[a-z][a-z0-9]{2,19}$/;
const PIN_RE = /^\d{4,6}$/;
const STUDENT_EMAIL_DOMAIN = 'students.senseable.local';
const LOGIN_MAX_TRIES = 8;
const LOGIN_WINDOW_MIN = 15;
const LOGIN_LOCK_MIN = 15;
const LOGIN_KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_CLASS = 60;
const MAX_CHILDREN = 8;
const JOIN_CODE_RE = /^[A-Z2-9]{6}$/;
const JOIN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHILD_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}'’ .-]{0,39}$/u;
const PROGRAM_NAMES = { basic: 'Basic Program', mid: 'Mid-Level Program', advanced: 'Advanced Program' };
const QUIZ_SECTIONS = ['alphabet', 'vowels', 'blends', 'digraphs', 'endings', 'review'];
const JUNK_LESSON = /^(sample vid|vimeo|test jj)$/i;

function validEmail(email) { return email.length <= 254 && EMAIL_RE.test(email); }
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function roleOf(m) { return m.role === 'member' ? 'parent' : m.role; }
function isTeacherRole(m) { return m.role === 'teacher' || m.role === 'admin'; }
function isParentRole(m) { return m.role === 'parent' || m.role === 'member'; }
function cleanProgram(v) { return Object.prototype.hasOwnProperty.call(PROGRAM_NAMES, v) ? v : 'basic'; }
function studentEmail(username) { return `${username}@${STUDENT_EMAIL_DOMAIN}`; }

function cleanClassName(v) { return String(v ?? '').replace(/\s+/g, ' ').trim(); }
function cleanChildName(v) { return String(v ?? '').replace(/\s+/g, ' ').trim(); }
function childNameKey(v) { return cleanChildName(v).normalize('NFKC').toLocaleLowerCase('en'); }
function validChildName(name) { return name.length >= 1 && name.length <= 40 && CHILD_NAME_RE.test(name); }
function cleanJoinCode(v) { return String(v ?? '').trim().toUpperCase().replace(/[\s-]+/g, ''); }

function publicClass(c) {
  return {
    id: c.id,
    name: c.name,
    joinCode: c.join_code,
    program: cleanProgram(c.program),
    joining: Number(c.joining) !== 0,
    createdAt: c.created_at,
    studentCount: Number(c.student_count) || 0,
  };
}

function randomDigits(n) {
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  return Array.from(buf, (x) => String(x % 10)).join('');
}

async function makeJoinCode(env) {
  for (let tries = 0; tries < 30; tries++) {
    const buf = new Uint32Array(6);
    crypto.getRandomValues(buf);
    const code = Array.from(buf, (x) => JOIN_CODE_CHARS[x % JOIN_CODE_CHARS.length]).join('');
    const clash = await env.DB.prepare('SELECT id FROM classes WHERE join_code = ? COLLATE NOCASE').bind(code).first();
    if (!clash) return code;
  }
  throw new Error('Could not make a unique class code');
}

async function uniqueStudentUsername(env, name) {
  let stem = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  if (!stem) stem = 'kid';
  if (!/^[a-z]/.test(stem)) stem = 'k' + stem;
  for (let tries = 0; tries < 40; tries++) {
    const candidate = (stem + randomDigits(4)).slice(0, 20);
    const clash = await env.DB.prepare(
      'SELECT id FROM members WHERE username = ? COLLATE NOCASE OR legacy_login = ? COLLATE NOCASE OR email = ? COLLATE NOCASE'
    ).bind(candidate, candidate, studentEmail(candidate)).first();
    if (!clash) return candidate;
  }
  throw new Error('Could not make a unique student login');
}

function publicUser(m, legacyOverride) {
  const role = roleOf(m);
  return {
    id: m.id,
    wpId: m.wp_id ?? null,
    name: m.name || '',
    email: role === 'student' ? '' : m.email,
    username: m.username || null,
    role,
    program: cleanProgram(m.program),
    plan: m.plan,
    planStatus: m.plan_status,
    planStartedAt: m.plan_started_at || null,
    billing: Boolean(m.stripe_customer_id),
    joined: m.created_at,
    legacy: legacyOverride !== undefined ? legacyOverride : m.hash_scheme === 'phpass',
  };
}

function publicStudent(m) {
  return {
    id: m.id,
    name: m.name || '',
    username: m.username || '',
    program: cleanProgram(m.program),
    createdAt: m.created_at,
    lastLoginAt: m.last_login_at || null,
    codeOnly: m.hash_scheme === 'none',
    progress: parseProgress(m.progress),
  };
}

// The same program split as js/manual-data.js: Basic (lessons 1-3), Mid (4-7), Advanced (8-11).
function programForLesson(l) {
  const sec = l.section || '';
  const title = (l.title || '').trim();
  if (JUNK_LESSON.test(title)) return null;
  if (/^Lesson 12\b/.test(sec)) return null;
  if (/^Lesson (1|2|3)\b/.test(sec)) return 'basic';
  if (/^Lesson (4|5|6|7)\b/.test(sec)) return 'mid';
  if (/^Lesson (8|9|10|11)\b/.test(sec)) return 'advanced';
  if (/soft/i.test(title)) return 'basic';
  if (/ing, ang|silent|suffix|ending|-ie/i.test(title)) return 'advanced';
  if (/blend|digraph|^(ch|sh|th|wh|ph|gh|sc|sk|sl|sm)\b/i.test(title)) return 'mid';
  return 'basic';
}

// Arcade game names, in the order the site lists them.
const GAME_NAMES = {
  asteroids: 'Star Letters', pals: 'Sound Pals', catcher: 'Letter Catcher', memory: 'Memory Match',
  builders: 'Block Builders', bubbles: 'Bubble Pop', blend: 'Blend It', trace: 'Trace & Race',
  rhyme: 'Rhyme Time', safari: 'Sound Safari', breaker: 'Letter Breaker', sightwords: 'Sight Word Flyer',
  missing: 'Missing Letter', syllables: 'Syllable Clap',
};

// Best score for each arcade game the child has played, from progress.games.
function gameBests(progress) {
  const g = (progress && progress.games) || {};
  const out = [];
  for (const [id, name] of Object.entries(GAME_NAMES)) {
    const row = g[id];
    const best = Number(row && row.best);
    if (!Number.isFinite(best) || best <= 0) continue;
    const max = Number(row && row.max);
    out.push({ id, name, best, max: Number.isFinite(max) && max > 0 ? max : 0 });
  }
  return out;
}

function quizStars(progress) {
  const g = (progress && progress.games) || {};
  return QUIZ_SECTIONS.reduce((n, id) => {
    const row = g['quiz-' + id];
    return n + Math.min(3, Math.max(0, Number(row && row.stars) || 0));
  }, 0);
}

function emailButton(url, label) {
  return `<a href="${esc(url)}" style="display:inline-block;background:#C9431F;color:#ffffff;font-weight:bold;text-decoration:none;padding:14px 26px;border-radius:999px;margin:6px 0">${esc(label)}</a>`;
}

function emailShell(title, inner, site = 'https://senseable.com') {
  const host = String(site).replace(/^https?:\/\//, '').replace(/\/$/, '');
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1F2A57;max-width:560px;background:#FFFFFF;border:4px solid #FFC53D;border-radius:18px;padding:24px">
<h1 style="font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.25;color:#1F2A57;margin:0 0 12px">${esc(title)}</h1>
${inner}
<p style="margin-top:22px;font-size:13px;color:#5D688F">SenseAble Phonics · <a href="${esc(site)}" style="color:#0B6EA8">${esc(host)}</a></p>
</div>`;
}

// Best-effort welcome email. Does nothing unless RESEND_API_KEY + MAIL_FROM are set.
async function sendWelcomeEmail(env, row) {
  if (!emailConfig(env).enabled) return { ok: false, skipped: true };
  const site = emailConfig(env).site;
  const first = (row.name || 'there').trim().split(/\s+/)[0] || 'there';
  if (row.role === 'teacher') {
    const text = [
      `Hi ${first},`,
      '',
      'Your free SenseAble teacher account is ready.',
      '',
      '1. Open your teacher dashboard: ' + site + '/member',
      '2. Make your class and share one join code. Children join with the code and their name.',
      '3. Follow the SenseAble Manual for the Basic, Mid-Level and Advanced programs: ' + site + '/manual#teacher-basic',
      '',
      'You can print your class code and student login cards, set each child\'s program, see progress at a glance, email progress reports to yourself and invite parents to follow their child.',
      '',
      'SenseAble Phonics',
    ].join('\n');
    const html = emailShell('Welcome, teacher!', `
<p>Hi ${esc(first)},</p>
<p>Your free <b>SenseAble teacher account</b> is ready.</p>
<ol>
<li>Open your teacher dashboard: ${emailButton(site + '/member', 'Open my class')}</li>
<li>Make your class and share one join code. Children join with the code and their name, or you can add each child with a login name and 4-digit secret code.</li>
<li>Follow the <a href="${site}/manual#teacher-basic" style="color:#0B6EA8">SenseAble Manual</a> for the Basic, Mid-Level and Advanced programs.</li>
</ol>
<p>Print your class code and student login cards, set each child's program, watch progress, email reports to yourself and invite parents to follow their child.</p>`, site);
    return sendEmail(env, { to: row.email, subject: 'Welcome to your SenseAble teacher account', text, html });
  }
  const text = [
    `Hi ${first},`,
    '',
    'Your free SenseAble parent account is ready.',
    '',
    '1. Open your parent dashboard: ' + site + '/member',
    '2. Add your child with a username and a 4-digit secret code.',
    '3. Pick the Basic, Mid-Level or Advanced program and play 5 happy minutes a day.',
    '4. Open the parent guide for each program: ' + site + '/manual#parent-basic',
    '',
    'Free alphabet chart to print: ' + site + '/assets/img/senseable-alphabet-chart-1072.webp',
    '',
    'SenseAble Phonics',
  ].join('\n');
  const html = emailShell('Welcome to SenseAble Phonics!', `
<p>Hi ${esc(first)},</p>
<p>Your free <b>SenseAble parent account</b> is ready.</p>
<ol>
<li>Open your parent dashboard: ${emailButton(site + '/member', 'Open my children')}</li>
<li>Add your child with a username and a 4-digit secret code (no email needed for kids).</li>
<li>Pick the Basic, Mid-Level or Advanced program and play 5 happy minutes a day.</li>
<li>Open the <a href="${site}/manual#parent-basic" style="color:#0B6EA8">parent guide</a> for each program.</li>
</ol>
<p><a href="${site}/assets/img/senseable-alphabet-chart-1072.webp" style="color:#0B6EA8">Print the SenseAble alphabet chart</a></p>`, site);
  return sendEmail(env, { to: row.email, subject: 'Welcome to SenseAble Phonics!', text, html });
}

function background(context, promise) {
  const p = Promise.resolve(promise).catch((e) => console.error('background email error:', e && e.message ? e.message : e));
  if (context && typeof context.waitUntil === 'function') context.waitUntil(p);
  return p;
}

const MSG_TOO_MANY = 'Too many tries from this connection. Please wait a few minutes and try again.';

// Delete old sign-in and form-limit rows. Records are kept for at most one day.
async function pruneLoginAttempts(env, nowMs = Date.now()) {
  await env.DB.prepare('DELETE FROM login_attempts WHERE first_at < ?')
    .bind(new Date(nowMs - LOGIN_KEEP_MS).toISOString()).run();
}

// Simple per-IP limit for public forms. Live requests always carry CF-Connecting-IP.
// Returns true when this connection must wait.
async function overLimit(context, bucket, max, windowMin) {
  const ip = context.request.headers.get('CF-Connecting-IP');
  if (!ip) return false;
  const now = Date.now();
  await pruneLoginAttempts(context.env, now);
  // Store a short one-way key, not the raw IP address.
  const ipKey = (await sha256Hex(ip)).slice(0, 24);
  const key = `rl:${bucket}:${ipKey}`;
  const row = await context.env.DB.prepare('SELECT count, first_at, locked_until FROM login_attempts WHERE login_key = ?').bind(key).first();
  if (row && row.locked_until && Date.parse(row.locked_until) > now) return true;
  const windowStart = new Date(now - windowMin * 60000).toISOString();
  const fresh = !row || row.first_at < windowStart;
  const count = fresh ? 1 : (Number(row.count) || 0) + 1;
  const firstAt = fresh ? new Date(now).toISOString() : row.first_at;
  const lockedUntil = count > max ? new Date(now + windowMin * 60000).toISOString() : null;
  await context.env.DB.prepare(
    `INSERT INTO login_attempts (login_key, count, first_at, locked_until) VALUES (?, ?, ?, ?)
     ON CONFLICT(login_key) DO UPDATE SET count = excluded.count, first_at = excluded.first_at, locked_until = excluded.locked_until`
  ).bind(key, count, firstAt, lockedUntil).run();
  return lockedUntil !== null;
}

async function readJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch (e) {
    return null;
  }
}

async function createSession(env, memberId) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now.toISOString()).run();
  await env.DB.prepare('INSERT INTO sessions (token_hash, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, memberId, now.toISOString(), expires.toISOString()).run();
  return token;
}

// Returns the signed-in member row, or null.
async function getSessionMember(context) {
  const { request, env } = context;
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT s.token_hash AS _token_hash, s.expires_at AS _expires_at, m.* FROM sessions s JOIN members m ON m.id = s.member_id WHERE s.token_hash = ?'
  ).bind(tokenHash).first();
  if (!row) return null;
  if (!(row._expires_at > new Date().toISOString())) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return row;
}

function parseProgress(raw) {
  let p = null;
  try { p = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { p = null; }
  return sanitizeProgress(p);
}

function sanitizeProgress(input) {
  const p = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const letters = Array.isArray(p.letters)
    ? [...new Set(p.letters.filter((x) => typeof x === 'string' && /^[A-Z]$/.test(x)))].slice(0, 26)
    : [];
  const lessons = Array.isArray(p.lessons)
    ? [...new Set(p.lessons.filter((x) => Number.isInteger(x) && x > 0 && x < 100000))].slice(0, 200)
    : [];
  const games = {};
  if (p.games && typeof p.games === 'object' && !Array.isArray(p.games)) {
    for (const [k, v] of Object.entries(p.games).slice(0, 40)) {
      if (typeof k !== 'string' || k.length === 0 || k.length > 40) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const clean = {};
      for (const [kk, vv] of Object.entries(v).slice(0, 20)) {
        if (kk.length === 0 || kk.length > 40) continue;
        if (typeof vv === 'number' && Number.isFinite(vv)) clean[kk] = vv;
        else if (typeof vv === 'string' && vv.length <= 120) clean[kk] = vv;
      }
      games[k] = clean;
    }
  }
  const out = { letters, lessons, games };
  // Never let a single row grow past ~8 KB.
  while (JSON.stringify(out).length > 8000) {
    const gk = Object.keys(out.games);
    if (gk.length) { delete out.games[gk[gk.length - 1]]; continue; }
    if (out.lessons.length) { out.lessons = out.lessons.slice(0, -1); continue; }
    if (out.letters.length) { out.letters = out.letters.slice(0, -1); continue; }
    break;
  }
  return out;
}

// ---------- Handlers ----------

async function signup(context) {
  const { request, env } = context;
  if (await overLimit(context, 'signup', 10, 60)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (name.length < 1 || name.length > 60) return err(400, 'Please enter your name (up to 60 characters).');
  if (email.length > 254 || !EMAIL_RE.test(email)) return err(400, 'Please enter a valid email address.');
  if (password.length < 8) return err(400, 'Your password needs at least 8 characters.');
  if (password.length > 200) return err(400, 'That password is too long.');

  const wantedRole = String(body.role || 'parent').toLowerCase();
  if (!['parent', 'teacher', 'member'].includes(wantedRole)) return err(400, 'Please choose a parent or teacher account.');
  const accountRole = wantedRole === 'teacher' ? 'teacher' : 'parent';

  const existing = await env.DB.prepare('SELECT id FROM members WHERE email = ? COLLATE NOCASE').bind(email).first();
  if (existing) return err(409, 'An account already exists for this email. Sign in instead.');

  const hash = await hashPassword(password);
  const now = new Date().toISOString();
  const info = await env.DB.prepare(
    `INSERT INTO members (email, name, pass_hash, hash_scheme, role, program, plan, plan_status, progress, created_at)
     VALUES (?, ?, ?, 'pbkdf2', ?, 'basic', 'free', 'free', ?, ?)`
  ).bind(email, name, hash, accountRole, JSON.stringify(EMPTY_PROGRESS), now).run();
  const id = info.meta && info.meta.last_row_id;
  const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(id).first();
  const token = await createSession(env, row.id);
  background(context, sendWelcomeEmail(env, row));
  return json({ user: publicUser(row) }, 200, { 'Set-Cookie': sessionCookie(token) });
}

async function login(context) {
  const { request, env } = context;
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const identifier = String(body.email ?? '').trim();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!identifier || !password) return err(400, 'Enter your email or username and your password.');

  // Slow down guessing of passwords and short student codes.
  const loginKey = identifier.toLowerCase();
  const nowMs = Date.now();
  await pruneLoginAttempts(env, nowMs);
  const attempt = await env.DB.prepare('SELECT * FROM login_attempts WHERE login_key = ?').bind(loginKey).first();
  if (attempt && attempt.locked_until && Date.parse(attempt.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Date.parse(attempt.locked_until) - nowMs) / 60000));
    return err(429, `Too many sign-in tries. Please wait ${mins} minute${mins === 1 ? '' : 's'} and try again.`);
  }
  const failLogin = async () => {
    const windowStart = new Date(nowMs - LOGIN_WINDOW_MIN * 60000).toISOString();
    const fresh = !attempt || attempt.first_at < windowStart;
    const count = fresh ? 1 : (Number(attempt.count) || 0) + 1;
    const firstAt = fresh ? new Date(nowMs).toISOString() : attempt.first_at;
    const lockedUntil = count >= LOGIN_MAX_TRIES ? new Date(nowMs + LOGIN_LOCK_MIN * 60000).toISOString() : null;
    await env.DB.prepare(
      `INSERT INTO login_attempts (login_key, count, first_at, locked_until) VALUES (?, ?, ?, ?)
       ON CONFLICT(login_key) DO UPDATE SET count = excluded.count, first_at = excluded.first_at, locked_until = excluded.locked_until`
    ).bind(loginKey, count, firstAt, lockedUntil).run();
    if (lockedUntil) return err(429, `Too many sign-in tries. Please wait ${LOGIN_LOCK_MIN} minutes and try again.`);
    return err(401, MSG_BAD_LOGIN);
  };

  const row = await env.DB.prepare(
    'SELECT * FROM members WHERE email = ? COLLATE NOCASE OR legacy_login = ? COLLATE NOCASE OR username = ? COLLATE NOCASE LIMIT 1'
  ).bind(identifier, identifier, identifier).first();
  if (!row) return failLogin();

  const scheme = row.hash_scheme;
  let ok = false;
  if (scheme === 'phpass') {
    ok = phpassVerify(password, row.pass_hash || '');
  } else if (scheme === 'pbkdf2') {
    ok = await verifyPassword(password, row.pass_hash || '');
  } else {
    return err(401, MSG_NEEDS_RESET);
  }
  if (!ok) return failLogin();

  const clearKeys = [...new Set([loginKey, row.email, row.username, row.legacy_login].filter(Boolean).map((k) => String(k).toLowerCase()))];
  await env.DB.batch(clearKeys.map((k) => env.DB.prepare('DELETE FROM login_attempts WHERE login_key = ?').bind(k)));

  // Freeze the "legacy" flag before the hash upgrade below.
  const user = publicUser(row, scheme === 'phpass');
  const now = new Date().toISOString();

  if (scheme === 'phpass') {
    // Old WordPress password was right: store a modern hash from now on.
    const newHash = await hashPassword(password);
    await env.DB.prepare("UPDATE members SET pass_hash = ?, hash_scheme = 'pbkdf2', last_login_at = ? WHERE id = ?")
      .bind(newHash, now, row.id).run();
  } else {
    await env.DB.prepare('UPDATE members SET last_login_at = ? WHERE id = ?').bind(now, row.id).run();
  }

  const token = await createSession(env, row.id);
  return json({ user }, 200, { 'Set-Cookie': sessionCookie(token) });
}

async function logout(context) {
  const { request, env } = context;
  const token = getCookie(request, SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

async function me(context) {
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in.');
  return json({ user: publicUser(row), progress: parseProgress(row.progress) });
}

async function getProgress(context) {
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in.');
  return json({ progress: parseProgress(row.progress) });
}

async function putProgress(context) {
  const { request, env } = context;
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in.');
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const progress = sanitizeProgress(body.progress);
  await env.DB.prepare('UPDATE members SET progress = ? WHERE id = ?').bind(JSON.stringify(progress), row.id).run();
  return json({ ok: true, progress });
}

async function lessons(context) {
  const { env } = context;
  const res = await env.DB.prepare('SELECT id, wp_id, title, sort, section FROM lessons ORDER BY sort ASC, id ASC').all();
  const list = (res.results || []).map((r) => ({
    id: r.id, wpId: r.wp_id, title: r.title, sort: r.sort, section: r.section || null,
  }));
  return json({ lessons: list });
}

async function members(context) {
  const { env } = context;
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in.');
  if (row.role !== 'admin') return err(403, 'Admins only.');
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM members').first();
  const res = await env.DB.prepare(
    'SELECT id, wp_id, name, email, role, plan, plan_status, created_at, last_login_at FROM members ORDER BY id ASC'
  ).all();
  const list = (res.results || []).map((r) => ({
    id: r.id, wpId: r.wp_id, name: r.name || '', email: r.email, role: r.role,
    plan: r.plan, planStatus: r.plan_status, createdAt: r.created_at, lastLoginAt: r.last_login_at || null,
  }));
  return json({ count: countRow ? countRow.n : list.length, members: list });
}

// ---------- Password reset by email ----------

const RESET_MINUTES = 30;
const MSG_RESET_SENT = 'If that email has a SenseAble account, a reset link is on its way. Check your inbox and spam folder.';

async function forgot(context) {
  const { request, env } = context;
  if (await overLimit(context, 'forgot', 5, 15)) return err(429, MSG_TOO_MANY);
  const cfg = emailConfig(env);
  if (!cfg.enabled) {
    return err(503, 'Password reset by email is not ready yet. Email info@senseable.com and we will reset it for you.');
  }
  const body = await readJson(request);
  const email = String((body && body.email) || '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return err(400, 'Please enter a valid email address.');
  const row = await env.DB.prepare('SELECT id, email, name FROM members WHERE email = ? COLLATE NOCASE').bind(email).first();
  // Same answer for every email address, so nobody can check who has an account.
  if (!row) return json({ ok: true, message: MSG_RESET_SENT });

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + RESET_MINUTES * 60000);
  await env.DB.prepare('DELETE FROM password_resets WHERE member_id = ? OR expires_at <= ?')
    .bind(row.id, now.toISOString()).run();
  await env.DB.prepare('INSERT INTO password_resets (token_hash, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, row.id, now.toISOString(), expires.toISOString()).run();

  const link = `${cfg.site}/member?reset=${encodeURIComponent(token)}`;
  const first = (row.name || 'there').trim().split(/\s+/)[0] || 'there';
  const text = [
    `Hi ${first},`,
    '',
    'Someone asked to reset the password for your SenseAble Phonics account.',
    '',
    'Open this link to make a new password:',
    link,
    '',
    `The link works for ${RESET_MINUTES} minutes and only once.`,
    'If you did not ask for this, you can ignore this email. Your password will not change.',
    '',
    'SenseAble Phonics',
    cfg.site,
  ].join('\n');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1F2A57;max-width:520px">
<p>Hi ${first.replace(/[<>&]/g, '')},</p>
<p>Someone asked to reset the password for your <b>SenseAble Phonics</b> account.</p>
<p><a href="${link}" style="display:inline-block;background:#C9431F;color:#ffffff;font-weight:bold;text-decoration:none;padding:14px 26px;border-radius:999px">Make a new password</a></p>
<p>Or copy this link into your browser:<br><a href="${link}">${link}</a></p>
<p>The link works for ${RESET_MINUTES} minutes and only once. If you did not ask for this, you can ignore this email. Your password will not change.</p>
<p>SenseAble Phonics<br><a href="${cfg.site}">${cfg.site.replace(/^https?:\/\//, '')}</a></p>
</div>`;

  const sent = await sendEmail(env, { to: row.email, subject: 'Make a new SenseAble password', text, html });
  if (!sent.ok) return err(502, 'We could not send the email just now. Please try again in a minute, or email info@senseable.com.');
  return json({ ok: true, message: MSG_RESET_SENT });
}

async function reset(context) {
  const { request, env } = context;
  if (await overLimit(context, 'reset', 10, 15)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const token = typeof body.token === 'string' ? body.token : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!token) return err(400, 'This reset link is not complete. Please ask for a new one.');
  if (password.length < 8) return err(400, 'Your password needs at least 8 characters.');
  if (password.length > 200) return err(400, 'That password is too long.');

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT r.expires_at AS _expires_at, m.* FROM password_resets r JOIN members m ON m.id = r.member_id WHERE r.token_hash = ?'
  ).bind(tokenHash).first();
  if (!row) return err(400, 'This reset link is old or already used. Please ask for a new one.');
  if (!(row._expires_at > new Date().toISOString())) {
    await env.DB.prepare('DELETE FROM password_resets WHERE token_hash = ?').bind(tokenHash).run();
    return err(400, 'This reset link is old or already used. Please ask for a new one.');
  }

  const hash = await hashPassword(password);
  await env.DB.prepare("UPDATE members SET pass_hash = ?, hash_scheme = 'pbkdf2' WHERE id = ?").bind(hash, row.id).run();
  await env.DB.prepare('DELETE FROM password_resets WHERE member_id = ?').bind(row.id).run();
  // Sign out every old session, then sign this one in.
  await env.DB.prepare('DELETE FROM sessions WHERE member_id = ?').bind(row.id).run();
  const token2 = await createSession(env, row.id);
  return json({ user: publicUser(row, false) }, 200, { 'Set-Cookie': sessionCookie(token2) });
}

// ---------- Students, class lists, family links, invites and reports ----------

async function getAdult(context) {
  const row = await getSessionMember(context);
  if (!row) return { error: err(401, 'Please sign in.') };
  if (row.role === 'student') return { error: err(403, 'Only a parent or teacher can use this tool.') };
  return { row };
}

function linkTableFor(adult) {
  return isTeacherRole(adult)
    ? { table: 'classroom_students', col: 'teacher_id', limit: MAX_CLASS }
    : { table: 'family_links', col: 'parent_id', limit: MAX_CHILDREN };
}

async function listStudentsFor(env, adult) {
  const { table, col } = linkTableFor(adult);
  const res = await env.DB.prepare(
    `SELECT m.* FROM ${table} l JOIN members m ON m.id = l.student_id WHERE l.${col} = ? AND m.role = 'student' ORDER BY m.name COLLATE NOCASE, m.id ASC`
  ).bind(adult.id).all();
  return res.results || [];
}

async function canManageStudent(env, adult, studentId) {
  const { table, col } = linkTableFor(adult);
  const row = await env.DB.prepare(`SELECT 1 AS ok FROM ${table} WHERE ${col} = ? AND student_id = ?`).bind(adult.id, studentId).first();
  return !!row;
}

async function getStudents(context) {
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  const rows = await listStudentsFor(context.env, adult);
  const { limit } = linkTableFor(adult);
  return json({ students: rows.map(publicStudent), limit, role: roleOf(adult) });
}

// ---------- Teacher class join code ----------

async function getClassRow(env, teacherId) {
  return env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM classroom_students cs WHERE cs.teacher_id = c.teacher_id) AS student_count
     FROM classes c WHERE c.teacher_id = ?`
  ).bind(teacherId).first();
}

async function getClass(context) {
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  if (!isTeacherRole(adult)) return err(403, 'Only teachers can make a class.');
  const row = await getClassRow(context.env, adult.id);
  return json({ class: row ? publicClass(row) : null });
}

async function createClass(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  if (!isTeacherRole(adult)) return err(403, 'Only teachers can make a class.');
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const name = cleanClassName(body.name);
  if (name.length < 1 || name.length > 60) return err(400, 'Please enter a class name (up to 60 characters).');
  const existing = await env.DB.prepare('SELECT id FROM classes WHERE teacher_id = ?').bind(adult.id).first();
  if (existing) return err(409, 'Your class already has a join code. Change its name or make a new code instead.');
  const code = await makeJoinCode(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO classes (teacher_id, name, join_code, program, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(adult.id, name, code, cleanProgram(body.program), now).run();
  const row = await getClassRow(env, adult.id);
  return json({ class: publicClass(row) });
}

async function updateClass(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  if (!isTeacherRole(adult)) return err(403, 'Only teachers can make a class.');
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const current = await env.DB.prepare('SELECT * FROM classes WHERE teacher_id = ?').bind(adult.id).first();
  if (!current) return err(404, 'Make a class first.');
  const sets = [];
  const binds = [];
  if (body.name !== undefined) {
    const name = cleanClassName(body.name);
    if (name.length < 1 || name.length > 60) return err(400, 'Please enter a class name (up to 60 characters).');
    sets.push('name = ?');
    binds.push(name);
  }
  if (body.program !== undefined) {
    sets.push('program = ?');
    binds.push(cleanProgram(body.program));
  }
  if (body.newCode === true) {
    sets.push('join_code = ?');
    binds.push(await makeJoinCode(env));
  }
  if (body.joining !== undefined) {
    sets.push('joining = ?');
    binds.push(body.joining ? 1 : 0);
  }
  if (!sets.length) return err(400, 'Please choose a change to save.');
  binds.push(current.id);
  await env.DB.prepare(`UPDATE classes SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  const row = await getClassRow(env, adult.id);
  return json({ class: publicClass(row) });
}

async function joinClass(context) {
  const { request, env } = context;
  // A school can share one IP, so allow several full classes plus retries.
  if (await overLimit(context, 'classjoin', 300, 15)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const code = cleanJoinCode(body.code);
  const name = cleanChildName(body.name);
  if (!JOIN_CODE_RE.test(code)) return err(400, 'Type the class code from your teacher. It has 6 letters and numbers, like K7M2QP.');
  if (!validChildName(name)) return err(400, 'Type your first name or the name your teacher knows. Use letters, spaces, apostrophes, hyphens or periods, up to 40 characters.');
  const cls = await env.DB.prepare(
    `SELECT c.*, m.role AS teacher_role FROM classes c JOIN members m ON m.id = c.teacher_id WHERE c.join_code = ? COLLATE NOCASE`
  ).bind(code).first();
  if (!cls || !isTeacherRole({ role: cls.teacher_role })) {
    return err(404, 'That class code is not right. Check it with your teacher and try again.');
  }
  const teacher = await env.DB.prepare('SELECT id, role FROM members WHERE id = ?').bind(cls.teacher_id).first();
  if (!teacher || !isTeacherRole(teacher)) {
    return err(404, 'That class code is not right. Check it with your teacher and try again.');
  }
  const rosterRes = await env.DB.prepare(
    `SELECT m.id, m.name, m.username, m.email, m.legacy_login, m.role, m.program, m.plan, m.plan_status, m.plan_started_at, m.stripe_customer_id, m.hash_scheme, m.created_at
     FROM classroom_students cs JOIN members m ON m.id = cs.student_id
     WHERE cs.teacher_id = ? AND m.role = 'student' ORDER BY m.id ASC`
  ).bind(teacher.id).all();
  const roster = rosterRes.results || [];
  const key = childNameKey(name);
  const matches = roster.filter((s) => childNameKey(s.name) === key);
  if (matches.length > 1) {
    return err(409, 'More than one child in this class has that name. Ask your teacher to add a last initial to your name.');
  }
  let student = matches[0] || null;
  let created = false;
  const now = new Date().toISOString();
  if (!student) {
    if (Number(cls.joining) === 0) return err(403, 'This class is not taking new children now. Ask your teacher for help.');
    if (roster.length >= MAX_CLASS) return err(400, 'This class is full. Ask your teacher for help.');
    const username = await uniqueStudentUsername(env, name);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO members (email, name, username, pass_hash, hash_scheme, role, program, plan, plan_status, added_by, progress, created_at)
         VALUES (?, ?, ?, NULL, 'none', 'student', ?, 'free', 'free', ?, ?, ?)`
      ).bind(studentEmail(username), name, username, cleanProgram(cls.program), teacher.id, JSON.stringify(EMPTY_PROGRESS), now),
      env.DB.prepare(
        `INSERT INTO classroom_students (teacher_id, student_id, created_at) SELECT ?, id, ? FROM members WHERE username = ? COLLATE NOCASE`
      ).bind(teacher.id, now, username),
    ]);
    student = await env.DB.prepare('SELECT * FROM members WHERE username = ? COLLATE NOCASE').bind(username).first();
    if (!student) return err(500, 'The login was not saved. Please try again.');
    created = true;
  }
  await env.DB.prepare('UPDATE members SET last_login_at = ? WHERE id = ?').bind(now, student.id).run();
  student = { ...student, last_login_at: now };
  const clearKeys = [...new Set([student.email, student.username, student.legacy_login].filter(Boolean).map((k) => String(k).toLowerCase()))];
  if (clearKeys.length) await env.DB.batch(clearKeys.map((k) => env.DB.prepare('DELETE FROM login_attempts WHERE login_key = ?').bind(k)));
  const token = await createSession(env, student.id);
  return json({ user: publicUser(student), created }, 200, { 'Set-Cookie': sessionCookie(token) });
}

async function createStudent(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const name = String(body.name ?? '').trim();
  const username = String(body.username ?? '').trim().toLowerCase();
  const pin = String(body.pin ?? '').trim();
  const program = cleanProgram(body.program);
  if (name.length < 1 || name.length > 40) return err(400, 'Please enter the child’s first name (up to 40 characters).');
  if (!USERNAME_RE.test(username)) return err(400, 'Use 3 to 20 lowercase letters and numbers for the username, starting with a letter.');
  if (!PIN_RE.test(pin)) return err(400, 'The secret code must be 4 to 6 numbers.');
  const { table, col, limit } = linkTableFor(adult);
  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`).bind(adult.id).first();
  const count = Number(countRow && countRow.n) || 0;
  if (count >= limit) {
    return err(400, isTeacherRole(adult) ? `One class can hold up to ${MAX_CLASS} students.` : `One parent account can hold up to ${MAX_CHILDREN} children.`);
  }
  const clash = await env.DB.prepare(
    'SELECT id FROM members WHERE username = ? COLLATE NOCASE OR legacy_login = ? COLLATE NOCASE OR email = ? COLLATE NOCASE'
  ).bind(username, username, studentEmail(username)).first();
  if (clash) return err(409, 'That username is taken. Please pick another one.');
  const hash = await hashPassword(pin);
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO members (email, name, username, pass_hash, hash_scheme, role, program, plan, plan_status, added_by, progress, created_at)
       VALUES (?, ?, ?, ?, 'pbkdf2', 'student', ?, 'free', 'free', ?, ?, ?)`
    ).bind(studentEmail(username), name, username, hash, program, adult.id, JSON.stringify(EMPTY_PROGRESS), now),
    env.DB.prepare(
      `INSERT INTO ${table} (${col}, student_id, created_at) SELECT ?, id, ? FROM members WHERE username = ? COLLATE NOCASE`
    ).bind(adult.id, now, username),
  ]);
  const created = await env.DB.prepare('SELECT * FROM members WHERE username = ? COLLATE NOCASE').bind(username).first();
  if (!created) return err(500, 'The student account was not saved. Please try again.');
  return json({ student: publicStudent(created) });
}

async function updateStudent(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return err(400, 'Please pick a student.');
  const student = await env.DB.prepare("SELECT * FROM members WHERE id = ? AND role = 'student'").bind(id).first();
  if (!student) return err(404, 'Student not found.');
  if (!(await canManageStudent(env, adult, id))) return err(403, 'That student is not in your list.');

  const name = body.name !== undefined ? String(body.name).trim() : (student.name || '');
  const username = body.username !== undefined ? String(body.username).trim().toLowerCase() : (student.username || '');
  const program = body.program !== undefined ? cleanProgram(body.program) : cleanProgram(student.program);
  const pin = body.pin !== undefined ? String(body.pin ?? '').trim() : '';
  if (name.length < 1 || name.length > 40) return err(400, 'Please enter the child’s first name (up to 40 characters).');
  if (!USERNAME_RE.test(username)) return err(400, 'Use 3 to 20 lowercase letters and numbers for the username, starting with a letter.');
  if (body.pin !== undefined && pin !== '' && !PIN_RE.test(pin)) return err(400, 'The secret code must be 4 to 6 numbers.');
  if (username !== (student.username || '')) {
    const clash = await env.DB.prepare(
      'SELECT id FROM members WHERE id != ? AND (username = ? COLLATE NOCASE OR legacy_login = ? COLLATE NOCASE OR email = ? COLLATE NOCASE)'
    ).bind(id, username, username, studentEmail(username)).first();
    if (clash) return err(409, 'That username is taken. Please pick another one.');
  }
  const sets = ['name = ?', 'username = ?', 'email = ?', 'program = ?'];
  const binds = [name, username, studentEmail(username), program];
  if (pin) {
    sets.push('pass_hash = ?', "hash_scheme = 'pbkdf2'");
    binds.push(await hashPassword(pin));
  }
  binds.push(id);
  await env.DB.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  const updated = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(id).first();
  return json({ student: publicStudent(updated) });
}

// Deletes members and every row linked to them, in one D1 batch.
// keys = emails, usernames or legacy logins to clear from sign-in attempts.
// emails = adult emails to clear from the waitlist and pending parent invites.
async function purgeMembers(env, ids, { keys = [], emails = [] } = {}) {
  const list = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const stmts = [];
  for (const id of list) {
    stmts.push(env.DB.prepare('DELETE FROM invites WHERE student_id = ? OR invited_by = ?').bind(id, id));
    stmts.push(env.DB.prepare('DELETE FROM family_links WHERE parent_id = ? OR student_id = ?').bind(id, id));
    stmts.push(env.DB.prepare('DELETE FROM classroom_students WHERE teacher_id = ? OR student_id = ?').bind(id, id));
    stmts.push(env.DB.prepare('DELETE FROM classes WHERE teacher_id = ?').bind(id));
    stmts.push(env.DB.prepare('DELETE FROM password_resets WHERE member_id = ?').bind(id));
    stmts.push(env.DB.prepare('DELETE FROM sessions WHERE member_id = ?').bind(id));
    stmts.push(env.DB.prepare('DELETE FROM members WHERE id = ?').bind(id));
  }
  for (const key of new Set((keys || []).map((k) => String(k || '').trim().toLowerCase()).filter(Boolean))) {
    stmts.push(env.DB.prepare('DELETE FROM login_attempts WHERE login_key = ?').bind(key));
  }
  for (const email of new Set((emails || []).map((e) => String(e || '').trim()).filter(Boolean))) {
    stmts.push(env.DB.prepare('DELETE FROM invites WHERE email = ? COLLATE NOCASE').bind(email));
    stmts.push(env.DB.prepare('DELETE FROM waitlist WHERE email = ? COLLATE NOCASE').bind(email));
  }
  if (stmts.length) await env.DB.batch(stmts);
}

async function removeStudent(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return err(400, 'Please pick a student.');
  if (!(await canManageStudent(env, adult, id))) return err(403, 'That student is not in your list.');
  const student = await env.DB.prepare('SELECT id, username, legacy_login FROM members WHERE id = ?').bind(id).first();
  const { table, col } = linkTableFor(adult);
  await env.DB.prepare(`DELETE FROM ${table} WHERE ${col} = ? AND student_id = ?`).bind(adult.id, id).run();
  const still = await env.DB.prepare(
    'SELECT 1 AS ok FROM classroom_students WHERE student_id = ? UNION ALL SELECT 1 AS ok FROM family_links WHERE student_id = ? LIMIT 1'
  ).bind(id, id).first();
  let deleted = false;
  if (!still) {
    await purgeMembers(env, [id], { keys: [student && student.username, student && student.legacy_login] });
    deleted = true;
  }
  return json({ ok: true, deleted });
}

const INVITE_DAYS = 7;

async function inviteParent(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  if (!isTeacherRole(adult)) return err(403, 'Only teachers can invite parents. Ask your child’s teacher to share progress.');
  if (await overLimit(context, 'invite', 30, 60)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const studentId = Number(body.studentId);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!Number.isInteger(studentId) || studentId < 1) return err(400, 'Please pick a student.');
  if (!validEmail(email)) return err(400, 'Please enter a valid email address.');
  const student = await env.DB.prepare("SELECT * FROM members WHERE id = ? AND role = 'student'").bind(studentId).first();
  if (!student) return err(404, 'Student not found.');
  if (!(await canManageStudent(env, adult, studentId))) return err(403, 'That student is not in your class.');
  const cfg = emailConfig(env);
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + INVITE_DAYS * 86400000);
  await env.DB.prepare('DELETE FROM invites WHERE student_id = ? AND email = ? COLLATE NOCASE').bind(studentId, email).run();
  await env.DB.prepare('INSERT INTO invites (token_hash, student_id, email, invited_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(tokenHash, studentId, email, adult.id, now.toISOString(), expires.toISOString()).run();
  const link = `${cfg.site}/parent?invite=${encodeURIComponent(token)}`;
  const studentName = (student.name || 'your child').trim();
  const teacherName = (adult.name || 'The teacher').trim();
  let emailed = false;
  if (cfg.enabled) {
    const text = [
      'Hi,', '',
      `${teacherName} invited you to follow ${studentName}'s phonics progress on SenseAble.`,
      '', 'Open this link to sign in or make a free parent account with this email address:', link,
      '', `The link works for ${INVITE_DAYS} days.`, '', 'SenseAble Phonics', cfg.site,
    ].join('\n');
    const html = emailShell(`${teacherName} invited you to follow ${studentName}`, `
<p>Hi,</p>
<p><b>${esc(teacherName)}</b> invited you to follow <b>${esc(studentName)}</b>'s phonics progress on SenseAble.</p>
<p>Open this link and sign in (or make a free parent account) with this email address:</p>
<p>${emailButton(link, 'Follow ' + studentName + ' on SenseAble')}</p>
<p>The link works for ${INVITE_DAYS} days.</p>`, cfg.site);
    const sent = await sendEmail(env, { to: email, subject: `${teacherName} invited you to follow ${studentName} on SenseAble Phonics`, text, html });
    emailed = Boolean(sent.ok);
  }
  return json({
    ok: true,
    emailed,
    link: emailed ? undefined : link,
    message: emailed ? `Invitation sent to ${email}.` : (cfg.enabled ? 'We could not send the email just now. Copy this link and send it to the parent.' : 'Email is not set up yet. Copy this link and send it to the parent.'),
  });
}

async function acceptInvite(context) {
  const { request, env } = context;
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in or make a free parent account first.');
  if (!isParentRole(row)) return err(403, 'Sign in with a parent account to accept this invitation.');
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token) return err(400, 'This invitation link is not complete.');
  const hash = await sha256Hex(token);
  const inv = await env.DB.prepare('SELECT * FROM invites WHERE token_hash = ?').bind(hash).first();
  if (!inv) return err(400, 'This invitation is old or has been used. Ask the teacher to send a new one.');
  if (!(inv.expires_at > new Date().toISOString())) {
    await env.DB.prepare('DELETE FROM invites WHERE token_hash = ?').bind(hash).run();
    return err(400, 'This invitation is old or has been used. Ask the teacher to send a new one.');
  }
  if (String(inv.email).toLowerCase() !== String(row.email).toLowerCase()) {
    return err(403, 'Sign in with the email address that received the invitation. Ask the teacher to send it again if you need a different email.');
  }
  const existing = await env.DB.prepare('SELECT 1 AS ok FROM family_links WHERE parent_id = ? AND student_id = ?').bind(row.id, inv.student_id).first();
  if (!existing) {
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM family_links WHERE parent_id = ?').bind(row.id).first();
    if ((Number(countRow && countRow.n) || 0) >= MAX_CHILDREN) return err(400, `One parent account can hold up to ${MAX_CHILDREN} children.`);
    await env.DB.prepare('INSERT OR IGNORE INTO family_links (parent_id, student_id, created_at) VALUES (?, ?, ?)').bind(row.id, inv.student_id, new Date().toISOString()).run();
  }
  await env.DB.prepare('DELETE FROM invites WHERE token_hash = ?').bind(hash).run();
  const student = await env.DB.prepare("SELECT * FROM members WHERE id = ? AND role = 'student'").bind(inv.student_id).first();
  if (!student) return err(404, 'That student account no longer exists.');
  return json({ ok: true, student: publicStudent(student) });
}

async function emailReport(context) {
  const { request, env } = context;
  const { row: adult, error } = await getAdult(context);
  if (error) return error;
  if (await overLimit(context, 'report', 10, 60)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  const cfg = emailConfig(env);
  if (!cfg.enabled) return err(503, 'Email sending is not ready yet. Email info@senseable.com and we will send your report.');
  let students;
  const wanted = body && body.studentId !== undefined && body.studentId !== null && body.studentId !== '' ? Number(body.studentId) : null;
  if (wanted !== null) {
    if (!Number.isInteger(wanted) || wanted < 1) return err(400, 'Please pick a student.');
    if (!(await canManageStudent(env, adult, wanted))) return err(403, 'That student is not in your list.');
    const one = await env.DB.prepare("SELECT * FROM members WHERE id = ? AND role = 'student'").bind(wanted).first();
    if (!one) return err(404, 'Student not found.');
    students = [one];
  } else {
    students = await listStudentsFor(env, adult);
  }
  if (!students.length) return err(400, isTeacherRole(adult) ? 'Add a student to your class first, then ask for a report.' : 'Add a child first, then ask for a report.');
  const lessonsRes = await env.DB.prepare('SELECT id, title, sort, section FROM lessons ORDER BY sort ASC, id ASC').all();
  const lessons = (lessonsRes.results || []).filter((l) => !JUNK_LESSON.test((l.title || '').trim()));
  const dateText = new Date().toISOString().slice(0, 10);
  const first = (adult.name || 'there').trim().split(/\s+/)[0] || 'there';
  const lines = [`Hi ${first},`, '', `Here is your SenseAble progress report (${dateText}).`, ''];
  const htmlBits = [`<p>Hi ${esc(first)},</p>`, `<p>Here is your SenseAble progress report (${dateText}).</p>`];
  for (const s of students) {
    const prog = cleanProgram(s.program);
    const p = parseProgress(s.progress);
    const progLessons = lessons.filter((l) => programForLesson(l) === prog);
    const next = progLessons.find((l) => !p.lessons.includes(l.id));
    const doneCount = progLessons.filter((l) => p.lessons.includes(l.id)).length;
    const stars = quizStars(p);
    const games = gameBests(p);
    const gameText = games.length ? games.map((g) => `${g.name} ${g.best}${g.max ? ' of ' + g.max : ''}`).join(' · ') : 'none yet';
    lines.push(`${s.name || 'Student'} (@${s.username || 'student'}) — ${PROGRAM_NAMES[prog]}`);
    lines.push(`  Letters: ${p.letters.length} of 26 · Lessons: ${doneCount} of ${progLessons.length} · Check stars: ${stars} of 18`);
    lines.push(`  Best game scores: ${gameText}`);
    lines.push(`  Next step: ${next ? next.title : 'All program lessons done. Review and celebrate!'}`);
    lines.push('');
    htmlBits.push(`<div style="border-top:2px dashed #DDE7F5;padding-top:12px;margin-top:12px">
<p style="margin:0 0 4px"><b>${esc(s.name || 'Student')}</b> (@${esc(s.username || 'student')}) — ${esc(PROGRAM_NAMES[prog])}</p>
<p style="margin:0">Letters: <b>${p.letters.length} of 26</b> · Lessons: <b>${doneCount} of ${progLessons.length}</b> · Check stars: <b>${stars} of 18</b></p>
<p style="margin:4px 0 0">Best game scores: <b>${esc(gameText)}</b></p>
<p style="margin:4px 0 0">Next step: <b>${esc(next ? next.title : 'All program lessons done. Review and celebrate!')}</b></p>
</div>`);
  }
  lines.push(`Open your dashboard: ${cfg.site}/member`);
  if (isTeacherRole(adult)) lines.push(`Teacher manual: ${cfg.site}/manual#teacher-basic`);
  lines.push('', 'SenseAble Phonics', cfg.site);
  htmlBits.push(`<p style="margin-top:18px">${emailButton(cfg.site + '/member', 'Open my dashboard')}</p>`);
  if (isTeacherRole(adult)) htmlBits.push(`<p><a href="${cfg.site}/manual#teacher-basic" style="color:#0B6EA8">Open the SenseAble Manual</a></p>`);
  const names = students.map((s) => s.name || 'Student').join(', ');
  const subject = `SenseAble progress report — ${names}`.slice(0, 180);
  const sent = await sendEmail(env, {
    to: adult.email,
    subject,
    text: lines.join('\n'),
    html: emailShell(isTeacherRole(adult) ? 'Your class progress report' : 'Your child’s progress report', htmlBits.join('\n'), cfg.site),
  });
  if (!sent.ok) return err(502, 'We could not send the email just now. Please try again in a minute.');
  return json({ ok: true, to: adult.email, count: students.length });
}

// ---------- Billing + waitlist ----------

const WAITLIST_PLANS = new Set(['monthly', 'annual', 'either']);

async function billing(context) {
  const cfg = billingConfig(context.env);
  return json({ payments: cfg.enabled, waitlist: true });
}

async function waitlist(context) {
  const { request, env } = context;
  if (await overLimit(context, 'waitlist', 15, 60)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const plan = WAITLIST_PLANS.has(body.plan) ? body.plan : 'either';
  if (name.length > 60) return err(400, 'Please keep your name under 60 characters.');
  if (email.length > 254 || !EMAIL_RE.test(email)) return err(400, 'Please enter a valid email address.');
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO waitlist (name, email, plan, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET name = excluded.name, plan = excluded.plan, updated_at = excluded.updated_at`
  ).bind(name, email, plan, now, now).run();
  return json({ ok: true });
}

async function checkout(context) {
  const { request, env } = context;
  const cfg = billingConfig(env);
  if (!cfg.enabled) return err(503, 'Paid plans are not open yet. Please join the waitlist.');
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in first.');
  const body = await readJson(request);
  const plan = body && (body.plan === 'annual' || body.plan === 'monthly') ? body.plan : null;
  if (!plan) return err(400, 'Please pick a plan.');
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    const session = await stripePost(cfg.secret, 'checkout/sessions', {
      mode: 'subscription',
      'line_items[0][price]': cfg.prices[plan],
      'line_items[0][quantity]': '1',
      customer_email: row.email,
      client_reference_id: String(row.id),
      'metadata[member_id]': String(row.id),
      'metadata[plan]': plan,
      'subscription_data[metadata][member_id]': String(row.id),
      'subscription_data[metadata][plan]': plan,
      allow_promotion_codes: 'true',
      success_url: `${site}/member?billing=success`,
      cancel_url: `${site}/join?plan=${plan}&billing=cancel`,
    });
    if (!session || !session.url) return err(502, 'The payment page did not open. Please try again.');
    return json({ url: session.url });
  } catch (e) {
    console.error('checkout error:', e && e.message ? e.message : e);
    return err(502, 'The payment page is not ready right now. Please try again in a minute.');
  }
}

// Opens the Stripe billing portal so a member can update their card or cancel.
async function portal(context) {
  const { request, env } = context;
  const cfg = billingConfig(env);
  if (!cfg.enabled) return err(503, 'Paid plans are not open yet.');
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in first.');
  if (!row.stripe_customer_id) return err(400, 'You do not have a paid plan to manage yet.');
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    const session = await stripePost(cfg.secret, 'billing_portal/sessions', {
      customer: row.stripe_customer_id,
      return_url: `${site}/member#account`,
    });
    if (!session || !session.url) return err(502, 'The billing page did not open. Please try again.');
    return json({ url: session.url });
  } catch (e) {
    console.error('portal error:', e && e.message ? e.message : e);
    return err(502, 'The billing page is not ready right now. Please email info@senseable.com and we will help.');
  }
}

async function stripeWebhook(context) {
  const { request, env } = context;
  const cfg = billingConfig(env);
  if (!cfg.enabled || !cfg.webhookSecret) return err(503, 'Billing is not set up.');
  const raw = await request.text();
  const ok = await verifyStripeSignature(raw, request.headers.get('Stripe-Signature') || '', cfg.webhookSecret);
  if (!ok) return err(400, 'Bad signature.');
  let event;
  try { event = JSON.parse(raw); } catch (e) { return err(400, 'Bad body.'); }
  const type = String((event && event.type) || '');
  const obj = (event && event.data && event.data.object) || {};
  const meta = obj.metadata || {};
  const now = new Date().toISOString();
  try {
    if (type === 'checkout.session.completed' && obj.mode === 'subscription') {
      const memberId = Number(obj.client_reference_id || meta.member_id || 0);
      const plan = meta.plan === 'annual' ? 'annual' : 'monthly';
      if (memberId) {
        await env.DB.prepare(
          `UPDATE members SET plan = ?, plan_status = 'active', plan_started_at = ?,
             stripe_customer_id = COALESCE(?, stripe_customer_id),
             stripe_subscription_id = COALESCE(?, stripe_subscription_id) WHERE id = ?`
        ).bind(plan, now, obj.customer || null, obj.subscription || null, memberId).run();
      }
    } else if (type.startsWith('customer.subscription.')) {
      const subId = obj.id || null;
      const memberId = Number(meta.member_id || 0);
      const status = String(obj.status || '');
      let planStatus = null;
      if (type === 'customer.subscription.deleted' || status === 'canceled') planStatus = 'cancelled';
      else if (status === 'active' || status === 'trialing') planStatus = 'active';
      else if (status === 'past_due' || status === 'unpaid' || status === 'paused' || status === 'incomplete_expired') planStatus = 'past';
      if (planStatus && subId) {
        const plan = meta.plan === 'annual' ? 'annual' : meta.plan === 'monthly' ? 'monthly' : null;
        const setPlan = plan && planStatus === 'active' ? ', plan = ?' : '';
        const sql = `UPDATE members SET plan_status = ?${setPlan} WHERE stripe_subscription_id = ?`;
        const binds = plan && planStatus === 'active' ? [planStatus, plan, subId] : [planStatus, subId];
        const info = await env.DB.prepare(sql).bind(...binds).run();
        if ((!info.meta || !info.meta.changes) && memberId) {
          const sql2 = `UPDATE members SET plan_status = ?${setPlan}, stripe_subscription_id = ? WHERE id = ?`;
          const binds2 = plan && planStatus === 'active' ? [planStatus, plan, subId, memberId] : [planStatus, subId, memberId];
          await env.DB.prepare(sql2).bind(...binds2).run();
        }
      }
    }
  } catch (e) {
    console.error('stripe webhook error:', type, e && e.message ? e.message : e);
    return err(500, 'Webhook update failed.');
  }
  return json({ received: true });
}

// One-time printable packs. The price is set here, not in the browser.
const PACK_PRICES = {
  'short-vowels': { name: 'Short Vowels Pack', amount: 499 },
  'digraphs': { name: 'Digraphs Pack', amount: 499 },
  'sight-words': { name: 'Sight Words Pack', amount: 399 },
  'handwriting': { name: 'Handwriting Pack', amount: 599 },
};

// Opens a Stripe Checkout page for one printable pack (one-time payment).
async function packCheckout(context) {
  const { request, env } = context;
  const secret = env.STRIPE_SECRET_KEY || '';
  if (!secret) return err(503, 'Payments are not open yet. Please try again soon.');
  const body = await readJson(request);
  const id = body && typeof body.pack === 'string' ? body.pack : '';
  const pack = PACK_PRICES[id];
  if (!pack) return err(400, 'Please pick a pack.');
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    const session = await stripePost(secret, 'checkout/sessions', {
      mode: 'payment',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][product_data][name]': `SenseAble Phonics - ${pack.name} (printable)`,
      'line_items[0][price_data][unit_amount]': String(pack.amount),
      'line_items[0][quantity]': '1',
      'metadata[pack]': id,
      allow_promotion_codes: 'true',
      success_url: `${site}/packs?thanks=1&pack=${id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/packs?cancel=1#packs`,
    });
    if (!session || !session.url) return err(502, 'The payment page did not open. Please try again.');
    return json({ url: session.url });
  } catch (e) {
    console.error('pack checkout error:', e && e.message ? e.message : e);
    return err(502, 'The payment page is not ready right now. Please try again in a minute.');
  }
}

// Checks a pack payment after Stripe sends the buyer back to /packs.
async function packSession(context) {
  const { request, env } = context;
  const secret = env.STRIPE_SECRET_KEY || '';
  if (!secret) return err(503, 'Payments are not open yet.');
  const sid = new URL(request.url).searchParams.get('session_id') || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return err(400, 'Bad payment reference.');
  try {
    const session = await stripeGet(secret, 'checkout/sessions/' + encodeURIComponent(sid));
    const pack = (session && session.metadata && session.metadata.pack) || null;
    return json({ paid: Boolean(session && session.payment_status === 'paid' && pack), pack });
  } catch (e) {
    console.error('pack session error:', e && e.message ? e.message : e);
    return err(502, 'We could not check the payment right now.');
  }
}

// Deletes the signed-in adult account and its data. An adult account also
// deletes every child login it made. A paid Stripe plan is cancelled first.
async function deleteAccount(context) {
  const { request, env } = context;
  const row = await getSessionMember(context);
  if (!row) return err(401, 'Please sign in.');
  if (row.role === 'student') return err(403, 'Student logins are removed by a parent or teacher. Ask them to remove it in My children or My class.');
  if (row.role === 'admin') return err(400, 'Admin accounts cannot be deleted here. Please email info@senseable.com.');
  if (await overLimit(context, 'delete', 10, 15)) return err(429, MSG_TOO_MANY);
  const body = await readJson(request);
  if (!body || body.confirm !== true) return err(400, 'Please confirm that you want to delete your account.');
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) return err(400, 'Please type your password to confirm.');
  if (password.length > 200) return err(400, 'That password is too long.');
  let passOk = false;
  if (row.hash_scheme === 'phpass') passOk = phpassVerify(password, row.pass_hash || '');
  else if (row.hash_scheme === 'pbkdf2') passOk = await verifyPassword(password, row.pass_hash || '');
  else return err(400, 'Please email info@senseable.com and we will delete this old account for you.');
  if (!passOk) return err(403, 'That password is not right.');

  if (row.stripe_subscription_id) {
    const secret = env.STRIPE_SECRET_KEY || '';
    if (!secret) return err(503, 'Your paid plan must be cancelled first. Please email info@senseable.com and we will cancel it and delete your account.');
    try {
      await stripeCancel(secret, row.stripe_subscription_id);
    } catch (e) {
      const msg = String(e && e.message ? e.message : '');
      if (!/no such subscription|already cancel|has been canceled|has already been cancelled|not active/i.test(msg)) {
        console.error('account delete cancel error:', msg);
        return err(502, 'We could not cancel your paid plan automatically. Please email info@senseable.com and we will cancel it and delete your account.');
      }
    }
  }

  // Children made by this account are deleted with it.
  const kids = await env.DB.prepare('SELECT id, email, username, legacy_login FROM members WHERE added_by = ? AND id != ?').bind(row.id, row.id).all();
  const kidRows = kids.results || [];
  const ids = [row.id, ...kidRows.map((k) => Number(k.id))];
  const keys = [row.email, row.username, row.legacy_login, ...kidRows.flatMap((k) => [k.email, k.username, k.legacy_login])];
  const emails = [row.email];
  await purgeMembers(env, ids, { keys, emails });
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

// Light check: 200 with signedIn true/false, so a signed-out page logs no 401.
async function check(context) {
  const m = await getSessionMember(context);
  return json({ signedIn: !!m });
}

// ---------- Router ----------
const ROUTES = {
  'GET health': () => json({ ok: true }),
  'GET check': check,
  'POST signup': signup,
  'POST login': login,
  'POST logout': logout,
  'DELETE account': deleteAccount,
  'GET me': me,
  'GET progress': getProgress,
  'PUT progress': putProgress,
  'GET lessons': lessons,
  'GET students': getStudents,
  'GET class': getClass,
  'POST class': createClass,
  'PATCH class': updateClass,
  'POST class/join': joinClass,
  'POST students': createStudent,
  'PATCH students': updateStudent,
  'DELETE students': removeStudent,
  'POST invite': inviteParent,
  'POST invite/accept': acceptInvite,
  'POST report': emailReport,
  'GET members': members,
  'GET billing': billing,
  'POST waitlist': waitlist,
  'POST checkout': checkout,
  'POST pack-checkout': packCheckout,
  'GET pack-session': packSession,
  'POST portal': portal,
  'POST stripe-webhook': stripeWebhook,
  'POST forgot': forgot,
  'POST reset': reset,
};

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '').toLowerCase();
  const method = (request.method || 'GET').toUpperCase();
  const handler = ROUTES[`${method} ${action}`];
  if (!handler) {
    if (Object.keys(ROUTES).some((k) => k.endsWith(' ' + action))) return err(405, 'Method not allowed.');
    return err(404, 'Not found.');
  }
  if (!env.DB) return err(500, 'Member database is not available.');
  try {
    return await handler(context);
  } catch (e) {
    console.error('member api error:', action, e && e.stack ? e.stack : e);
    return err(500, 'Something went wrong. Please try again.');
  }
}
