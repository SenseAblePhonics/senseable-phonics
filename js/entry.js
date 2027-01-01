// SenseAble Phonics — focused sign-in panels for /student, /parent and /teacher.
// One shared module so all three doors use the same safe API calls.
import { h } from './kit.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLE_LABEL = { student: 'Student', parent: 'Parent', teacher: 'Teacher' };

const META = {
  parent: {
    signinTitle: 'Parent sign in',
    signupTitle: 'Create a free parent account',
    blurb: 'Add your child, pick a Basic, Mid-Level or Advanced program, and see every star.',
  },
  teacher: {
    signinTitle: 'Teacher sign in',
    signupTitle: 'Create a free teacher account',
    blurb: 'Open your class, add students, set their program and use the SenseAble Manual.',
  },
};

async function api(path, opts = {}) {
  try {
    const res = await fetch('/api/' + path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty */ }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: 'Could not reach the server. Check your connection and try again.' } };
  }
}

function nextUrl() {
  const invite = new URLSearchParams(location.search).get('invite');
  return '/member' + (invite ? '?invite=' + encodeURIComponent(invite) : '');
}

function statusBoxes() {
  const err = h('div', { class: 'mb-error', role: 'alert' });
  const ok = h('div', { class: 'mb-ok', role: 'status' });
  return {
    err, ok,
    error(msg) { ok.classList.remove('show'); err.textContent = msg; err.classList.add('show'); },
    good(msg) { err.classList.remove('show'); ok.textContent = msg; ok.classList.add('show'); },
    clear() { err.classList.remove('show'); ok.classList.remove('show'); },
  };
}

function field(id, label, input, hint) {
  return h('div', { class: 'field' },
    h('label', { for: id }, label),
    input,
    hint ? h('span', { class: 'hint' }, hint) : null
  );
}

function input(id, attrs = {}) {
  return h('input', { id, name: id, ...attrs });
}

// ---------- Student sign in (class code + name, or login card) ----------
function mountStudent(host) {
  const box = statusBoxes();
  const params = new URLSearchParams(location.search);
  const codeFromUrl = String(params.get('class') || params.get('code') || '').trim().toUpperCase().replace(/[\s-]+/g, '');

  const tabClass = h('button', { type: 'button', role: 'tab', id: 'stTabClass', 'aria-controls': 'stClassForm', 'aria-selected': 'true' }, 'Class code');
  const tabCard = h('button', { type: 'button', role: 'tab', id: 'stTabCard', 'aria-controls': 'stLoginForm', 'aria-selected': 'false' }, 'Login card');
  const tabs = h('div', { class: 'auth-tabs student-tabs', role: 'tablist', 'aria-label': 'Choose how to sign in' }, tabClass, tabCard);

  // Join a teacher's class with one code and a name.
  const classCode = input('stClassCode', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '12', placeholder: 'K7M2QP', required: true });
  const className = input('stClassName', { type: 'text', autocomplete: 'off', autocapitalize: 'words', maxlength: '40', placeholder: 'Maya', required: true });
  const classBtn = h('button', { class: 'btn btn--coral btn--block btn--lg', type: 'submit' }, '▶ Let’s play!');
  const classForm = h('form', { id: 'stClassForm', class: 'student-form', role: 'tabpanel', 'aria-labelledby': 'stTabClass', novalidate: true },
    h('div', { class: 'student-form-row' },
      field('stClassCode', 'Class code', classCode, 'The 6 letters and numbers from your teacher.'),
      field('stClassName', 'Your name', className, 'The name your teacher knows.')
    ),
    classBtn,
    h('p', { class: 'auth-help' }, 'Ask your teacher if you do not know the class code. Have a login card? Tap Login card.')
  );

  // Sign in with a printed login card (login name + secret code).
  const user = input('stUser', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '20', placeholder: 'maya', required: true });
  const pin = input('stPin', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'current-password', maxlength: '6', placeholder: '4 numbers', required: true });
  const btn = h('button', { class: 'btn btn--coral btn--block btn--lg', type: 'submit', id: 'stLoginBtn' }, '▶ Let’s play!');
  const cardForm = h('form', { id: 'stLoginForm', class: 'student-form', role: 'tabpanel', 'aria-labelledby': 'stTabCard', hidden: true, novalidate: true },
    h('div', { class: 'student-form-row' },
      field('stUser', 'Your name', user, 'The name on your login card.'),
      field('stPin', 'Secret code', pin, 'Your 4 numbers.')
    ),
    btn,
    h('p', { class: 'auth-help' }, 'Tip: you can tap the eye in your browser to check your code. Ask a grown-up if it does not work.')
  );

  let tab = 'class';
  function renderTabs() {
    const isClass = tab === 'class';
    tabClass.setAttribute('aria-selected', String(isClass));
    tabCard.setAttribute('aria-selected', String(!isClass));
    classForm.hidden = !isClass;
    cardForm.hidden = isClass;
    box.clear();
  }
  tabClass.addEventListener('click', () => { tab = 'class'; renderTabs(); });
  tabCard.addEventListener('click', () => { tab = 'card'; renderTabs(); });

  classForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    box.clear();
    const code = classCode.value.trim().toUpperCase().replace(/[\s-]+/g, '');
    const name = className.value.trim().replace(/\s+/g, ' ');
    if (!/^[A-Z2-9]{6}$/.test(code)) return box.error('Type the class code from your teacher. It has 6 letters and numbers, like K7M2QP.');
    if (!name) return box.error('Type your name.');
    classBtn.disabled = true; classBtn.textContent = 'Joining…';
    const res = await api('class/join', { method: 'POST', body: { code, name } });
    classBtn.disabled = false; classBtn.textContent = '▶ Let’s play!';
    if (!res.ok) {
      box.error(res.status === 404 ? 'That class code is not right. Check it with your teacher and try again.' : (res.data.error || 'Something went wrong. Please try again.'));
      return;
    }
    location.href = '/member';
  });

  cardForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    box.clear();
    const name = user.value.trim().toLowerCase();
    const code = pin.value.trim();
    if (!/^[a-z][a-z0-9]{2,19}$/.test(name)) return box.error('Type the name from your login card. It has letters and numbers, like maya.');
    if (!/^\d{4,6}$/.test(code)) return box.error('Type your secret code. It has 4 numbers.');
    btn.disabled = true; btn.textContent = 'Opening…';
    const res = await api('login', { method: 'POST', body: { email: name, password: code } });
    btn.disabled = false; btn.textContent = '▶ Let’s play!';
    if (!res.ok) {
      box.error(res.status === 401 ? 'Oops! Check your name and secret code, then try again.' : (res.data.error || 'Something went wrong. Please try again.'));
      return;
    }
    location.href = '/member';
  });

  host.replaceChildren(tabs, box.err, box.ok, classForm, cardForm);
  showSignedInBanner(host);
  const first = params.get('user');
  if (first) { user.value = first; tab = 'card'; }
  if (codeFromUrl) classCode.value = codeFromUrl;
  renderTabs();
}

// ---------- Parent and teacher sign in / create account ----------
function mountAdult(host, role) {
  const meta = META[role];
  const box = statusBoxes();
  let tab = location.hash === '#signup' ? 'signup' : 'signin';

  const tabSignin = h('button', { type: 'button', role: 'tab', id: `tab-${role}-signin`, 'aria-controls': `form-${role}-signin` }, 'Sign in');
  const tabSignup = h('button', { type: 'button', role: 'tab', id: `tab-${role}-signup`, 'aria-controls': `form-${role}-signup` }, 'Create account');
  const tabs = h('div', { class: 'auth-tabs', role: 'tablist', 'aria-label': 'Sign in or create account' }, tabSignin, tabSignup);

  // Sign in
  const siEmail = input(`si-${role}-email`, { type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', required: true });
  const siPass = input(`si-${role}-pass`, { type: 'password', autocomplete: 'current-password', required: true });
  const siBtn = h('button', { class: 'btn btn--coral btn--block', type: 'submit' }, 'Sign in');
  const signinForm = h('form', { id: `form-${role}-signin`, role: 'tabpanel', 'aria-labelledby': tabSignin.id, novalidate: true },
    field(`si-${role}-email`, 'Email', siEmail),
    field(`si-${role}-pass`, 'Password', siPass),
    siBtn,
    h('p', { class: 'auth-help' }, 'Forgot your password? ', h('a', { href: '/member?forgot=1' }, 'Reset it by email'), '.')
  );

  // Create account
  const suName = input(`su-${role}-name`, { type: 'text', autocomplete: 'name', maxlength: '60', required: true });
  const suEmail = input(`su-${role}-email`, { type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', required: true });
  const suPass = input(`su-${role}-pass`, { type: 'password', autocomplete: 'new-password', minlength: '8', required: true });
  const suBtn = h('button', { class: 'btn btn--coral btn--block', type: 'submit' }, 'Create free account');
  const signupForm = h('form', { id: `form-${role}-signup`, role: 'tabpanel', 'aria-labelledby': tabSignup.id, hidden: true, novalidate: true },
    field(`su-${role}-name`, 'Your name', suName),
    field(`su-${role}-email`, 'Email', suEmail),
    field(`su-${role}-pass`, 'Password', suPass, 'At least 8 characters.'),
    suBtn,
    h('p', { class: 'auth-help' },
      role === 'teacher'
        ? 'Free teacher accounts include your class list, printable student login cards and the full SenseAble Manual.'
        : 'Free parent accounts include up to 8 children, printable login cards and progress reports by email.'
    )
  );

  function render() {
    const isSignin = tab === 'signin';
    tabSignin.setAttribute('aria-selected', String(isSignin));
    tabSignup.setAttribute('aria-selected', String(!isSignin));
    signinForm.hidden = !isSignin;
    signupForm.hidden = isSignin;
    box.clear();
  }
  tabSignin.addEventListener('click', () => { tab = 'signin'; render(); });
  tabSignup.addEventListener('click', () => { tab = 'signup'; render(); });

  signinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    box.clear();
    const email = siEmail.value.trim().toLowerCase();
    const password = siPass.value;
    if (!EMAIL_RE.test(email)) return box.error('Please enter a valid email address.');
    if (!password) return box.error('Please enter your password.');
    siBtn.disabled = true; siBtn.textContent = 'Signing in…';
    const res = await api('login', { method: 'POST', body: { email, password } });
    siBtn.disabled = false; siBtn.textContent = 'Sign in';
    if (!res.ok) return box.error(res.data.error || 'Sign in failed. Please try again.');
    location.href = nextUrl();
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    box.clear();
    const name = suName.value.trim();
    const email = suEmail.value.trim().toLowerCase();
    const password = suPass.value;
    if (!name) return box.error('Please enter your name.');
    if (!EMAIL_RE.test(email)) return box.error('Please enter a valid email address.');
    if (password.length < 8) return box.error('Your password needs at least 8 characters.');
    suBtn.disabled = true; suBtn.textContent = 'Creating your account…';
    const res = await api('signup', { method: 'POST', body: { name, email, password, role } });
    suBtn.disabled = false; suBtn.textContent = 'Create free account';
    if (!res.ok) return box.error(res.data.error || 'Could not create the account. Please try again.');
    location.href = nextUrl();
  });

  const other = role === 'teacher'
    ? h('p', { class: 'auth-help' }, 'Parent? ', h('a', { href: '/parent' }, 'Parent sign in'), ' · Student? ', h('a', { href: '/student' }, 'Student sign in'))
    : h('p', { class: 'auth-help' }, 'Teacher? ', h('a', { href: '/teacher#login' }, 'Teacher sign in'), ' · Student? ', h('a', { href: '/student' }, 'Student sign in'));

  const invite = new URLSearchParams(location.search).get('invite');
  const inviteNote = role === 'parent' && invite
    ? h('div', { class: 'role-auth-invite' }, h('b', null, 'You have an invitation. '), 'Sign in or create a free parent account with the email address that got the invitation. You will follow the child right after sign-in.')
    : null;
  const panel = h('div', { class: 'role-auth-inner' },
    h('h2', { class: 'role-auth-title' }, meta.signinTitle.replace(' sign in', ' login')),
    h('p', { class: 'role-auth-blurb' }, meta.blurb),
    inviteNote,
    tabs, box.err, box.ok, signinForm, signupForm, other
  );
  host.replaceChildren(panel);
  host.classList.add('role-auth');
  showSignedInBanner(host);
  render();
}

async function showSignedInBanner(host) {
  try {
    const c = await fetch('/api/check', { credentials: 'same-origin', cache: 'no-store' });
    if (!c.ok) return;
    const s = await c.json();
    if (!s || !s.signedIn) return;
    const meRes = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!meRes.ok) return;
    const me = await meRes.json();
    const u = me && me.user;
    if (!u) return;
    const banner = h('div', { class: 'role-auth-me', role: 'status' },
      h('span', null, 'You are signed in as ', h('b', null, u.name || u.username || 'Member'), ` (${ROLE_LABEL[u.role] || 'Member'}).`),
      h('a', { class: 'btn btn--teal btn--sm', href: nextUrl() }, 'Open my dashboard')
    );
    host.prepend(banner);
  } catch (e) { /* signed out */ }
}

document.querySelectorAll('[data-role-auth]').forEach((host) => {
  if (META[host.dataset.roleAuth] || host.dataset.roleAuth === 'student') {
    host.dataset.mounted = '1';
    if (host.dataset.roleAuth === 'student') mountStudent(host);
    else mountAdult(host, host.dataset.roleAuth);
  }
});
