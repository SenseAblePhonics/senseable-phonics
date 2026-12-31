// SenseAble Phonics member API — Cloudflare Pages Functions (route: /api/*).
// Data lives in D1 (env.DB). See db/schema.sql and functions/_lib/*.
import { json, err, getCookie, sessionCookie, clearSessionCookie, SESSION_COOKIE, SESSION_DAYS, randomToken, sha256Hex } from '../_lib/http.js';
import { hashPassword, verifyPassword } from '../_lib/auth.js';
import { phpassVerify } from '../_lib/phpass.js';
import { billingConfig, stripePost, verifyStripeSignature } from '../_lib/billing.js';
import { emailConfig, sendEmail } from '../_lib/email.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY_PROGRESS = { letters: [], lessons: [], games: {} };
const MSG_BAD_LOGIN = 'That email or password is not right.';
const MSG_NEEDS_RESET = 'This account needs a new password. Contact support and we will set you up.';

function publicUser(m, legacyOverride) {
  return {
    id: m.id,
    wpId: m.wp_id ?? null,
    name: m.name || '',
    email: m.email,
    role: m.role,
    plan: m.plan,
    planStatus: m.plan_status,
    planStartedAt: m.plan_started_at || null,
    joined: m.created_at,
    legacy: legacyOverride !== undefined ? legacyOverride : m.hash_scheme === 'phpass',
  };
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
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (name.length < 1 || name.length > 60) return err(400, 'Please enter your name (up to 60 characters).');
  if (email.length > 254 || !EMAIL_RE.test(email)) return err(400, 'Please enter a valid email address.');
  if (password.length < 8) return err(400, 'Your password needs at least 8 characters.');
  if (password.length > 200) return err(400, 'That password is too long.');

  const existing = await env.DB.prepare('SELECT id FROM members WHERE email = ? COLLATE NOCASE').bind(email).first();
  if (existing) return err(409, 'An account already exists for this email. Sign in instead.');

  const hash = await hashPassword(password);
  const now = new Date().toISOString();
  const info = await env.DB.prepare(
    `INSERT INTO members (email, name, pass_hash, hash_scheme, role, plan, plan_status, progress, created_at)
     VALUES (?, ?, ?, 'pbkdf2', 'member', 'free', 'free', ?, ?)`
  ).bind(email, name, hash, JSON.stringify(EMPTY_PROGRESS), now).run();
  const id = info.meta && info.meta.last_row_id;
  const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(id).first();
  const token = await createSession(env, row.id);
  return json({ user: publicUser(row) }, 200, { 'Set-Cookie': sessionCookie(token) });
}

async function login(context) {
  const { request, env } = context;
  const body = await readJson(request);
  if (!body) return err(400, 'Bad request body.');
  const identifier = String(body.email ?? '').trim();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!identifier || !password) return err(400, 'Enter your email and password.');

  const row = await env.DB.prepare(
    'SELECT * FROM members WHERE email = ? COLLATE NOCASE OR legacy_login = ? COLLATE NOCASE LIMIT 1'
  ).bind(identifier, identifier).first();
  if (!row) return err(401, MSG_BAD_LOGIN);

  const scheme = row.hash_scheme;
  let ok = false;
  if (scheme === 'phpass') {
    ok = phpassVerify(password, row.pass_hash || '');
  } else if (scheme === 'pbkdf2') {
    ok = await verifyPassword(password, row.pass_hash || '');
  } else {
    return err(401, MSG_NEEDS_RESET);
  }
  if (!ok) return err(401, MSG_BAD_LOGIN);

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
    'https://senseable.com',
  ].join('\n');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1F2A57;max-width:520px">
<p>Hi ${first.replace(/[<>&]/g, '')},</p>
<p>Someone asked to reset the password for your <b>SenseAble Phonics</b> account.</p>
<p><a href="${link}" style="display:inline-block;background:#FF6B4A;color:#ffffff;font-weight:bold;text-decoration:none;padding:14px 26px;border-radius:999px">Make a new password</a></p>
<p>Or copy this link into your browser:<br><a href="${link}">${link}</a></p>
<p>The link works for ${RESET_MINUTES} minutes and only once. If you did not ask for this, you can ignore this email. Your password will not change.</p>
<p>SenseAble Phonics<br><a href="https://senseable.com">senseable.com</a></p>
</div>`;

  const sent = await sendEmail(env, { to: row.email, subject: 'Make a new SenseAble password', text, html });
  if (!sent.ok) return err(502, 'We could not send the email just now. Please try again in a minute, or email info@senseable.com.');
  return json({ ok: true, message: MSG_RESET_SENT });
}

async function reset(context) {
  const { request, env } = context;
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

// ---------- Billing + waitlist ----------

const WAITLIST_PLANS = new Set(['monthly', 'annual', 'either']);

async function billing(context) {
  const cfg = billingConfig(context.env);
  return json({ payments: cfg.enabled, waitlist: true });
}

async function waitlist(context) {
  const { request, env } = context;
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
  'GET me': me,
  'GET progress': getProgress,
  'PUT progress': putProgress,
  'GET lessons': lessons,
  'GET members': members,
  'GET billing': billing,
  'POST waitlist': waitlist,
  'POST checkout': checkout,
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
