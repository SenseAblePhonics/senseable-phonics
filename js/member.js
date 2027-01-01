// SenseAble Phonics — member area controller.
// Talks to /api/me, /api/login, /api/signup, /api/logout, /api/progress, /api/lessons.
import { $, $$, h, LETTERS, confetti } from './kit.js';
import { LEARN_SECTIONS, sectionForLesson, QUIZ_ROUND } from './learn-data.js';
import { SIGHT_LEVELS, sightLessonsForLevel } from './sight-data.js';
import { speak, sfx, stopSpeech, unlockAudio } from './audio.js';
import { trickyLetters } from './learning.js';
import { PROGRAMS, PROGRAM_LESSONS, programById, programForLesson, lessonsForProgram, unitsWithLessons, LEARN_TO_PROGRAM, LESSON_ROUTINE, placementGuide } from './manual-data.js';

const LETTERS_KEY = 'sa_letters_v1';
const GAMES = [
  { id: 'asteroids', title: 'Star Letters', emoji: '🚀', type: '3D', skill: 'Letter sounds' },
  { id: 'pals', title: 'Sound Pals', emoji: '🧸', type: '3D', skill: 'SenseAble clues' },
  { id: 'catcher', title: 'Letter Catcher', emoji: '🧺', type: '3D', skill: 'Letter sounds' },
  { id: 'memory', title: 'Memory Match', emoji: '🧠', type: '2D', skill: 'Letter clues' },
  { id: 'builders', title: 'Block Builders', emoji: '🧱', type: '3D', skill: 'Blending' },
  { id: 'bubbles', title: 'Bubble Pop', emoji: '🫧', type: '2D', skill: 'Letter sounds' },
  { id: 'blend', title: 'Blend It', emoji: '🧩', type: '2D', skill: 'Blending' },
  { id: 'trace', title: 'Trace & Race', emoji: '✍️', type: '2D', skill: 'Handwriting' },
  { id: 'rhyme', title: 'Rhyme Time', emoji: '🎵', type: '2D', skill: 'Rhyme' },
  { id: 'safari', title: 'Sound Safari', emoji: '🦁', type: '2D', skill: 'First sounds' },
  { id: 'breaker', title: 'Letter Breaker', emoji: '⛏️', type: '2D', skill: 'Letters' },
  { id: 'sightwords', title: 'Sight Word Flyer', emoji: '🪁', type: '2D', skill: 'Sight words' },
  { id: 'missing', title: 'Missing Letter', emoji: '🔤', type: '2D', skill: 'Word building' },
  { id: 'syllables', title: 'Syllable Clap', emoji: '👏', type: '2D', skill: 'Syllables' },
];

// Letter groups: finish a group to win its badge.
const LETTER_GROUPS = [
  { id: 'ae', name: 'Apple Badge', emoji: '🍎', letters: ['A', 'B', 'C', 'D', 'E'], color: '#FFE9E2', ink: '#C2411F' },
  { id: 'fj', name: 'Fish Badge', emoji: '🐟', letters: ['F', 'G', 'H', 'I', 'J'], color: '#DFF6FF', ink: '#0E6A9A' },
  { id: 'ko', name: 'Octopus Badge', emoji: '🐙', letters: ['K', 'L', 'M', 'N', 'O'], color: '#ECE7FF', ink: '#5B3FD1' },
  { id: 'pt', name: 'Queen Badge', emoji: '👑', letters: ['P', 'Q', 'R', 'S', 'T'], color: '#FFF3D6', ink: '#9A6B00' },
  { id: 'uz', name: 'Zebra Badge', emoji: '🦓', letters: ['U', 'V', 'W', 'X', 'Y', 'Z'], color: '#DFF8EC', ink: '#0E7A4C' },
];
const ROLE_VIEWS = {
  student: ['overview', 'rewards', 'learn', 'lessons', 'games', 'account'],
  parent: ['children', 'guide', 'games', 'account'],
  teacher: ['class', 'manual', 'games', 'account'],
};
const DEFAULT_VIEW = { student: 'overview', parent: 'children', teacher: 'class' };
const NAV = {
  student: [['overview', '🏠 Overview'], ['rewards', '🏆 Rewards'], ['learn', '🌈 Learn'], ['lessons', '📚 Lessons'], ['games', '🎮 Games'], ['account', '⚙️ Account']],
  parent: [['children', '👧 My children'], ['guide', '🗺️ Programs & guide'], ['games', '🎮 Games'], ['account', '⚙️ Account']],
  teacher: [['class', '🏫 My class'], ['manual', '📘 SenseAble Manual'], ['games', '🎮 Games'], ['account', '⚙️ Account']],
};
const QUIZ_SECTIONS = ['alphabet', 'vowels', 'blends', 'digraphs', 'endings', 'review'];

const state = {
  user: null,
  progress: { letters: [], lessons: [], games: {} },
  lessons: [],
  students: [],
  studentsLoaded: false,
  studentsLimit: 8,
  classInfo: null,
  classLoaded: false,
  pins: {},
  inviteLinks: {},
  editId: null,
  inviteOpenId: null,
  view: 'overview',
  saving: false,
  quiz: null,
};

// ---------- small helpers ----------
const bootView = $('#bootView');
const authView = $('#authView');
const appView = $('#appView');
const authError = $('#authError');
const authOk = $('#authOk');
const mbMain = $('#mbMain');

function readLocalLetters() {
  try {
    const raw = JSON.parse(localStorage.getItem(LETTERS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch (e) { return []; }
}
function writeLocalLetters(list) {
  try { localStorage.setItem(LETTERS_KEY, JSON.stringify(list)); } catch (e) {}
}

async function api(path, opts = {}) {
  const res = await fetch('/api/' + path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  return { ok: res.ok, status: res.status, data: data || {} };
}

function showAuth(tab) {
  bootView.hidden = true;
  appView.hidden = true;
  authView.hidden = false;
  authError.classList.remove('show');
  authOk.classList.remove('show');
  setTab(tab || 'signin');
}

function setTab(tab) {
  const panel = ['signin', 'signup', 'forgot', 'reset'].includes(tab) ? tab : 'signin';
  $('#tabSignin').setAttribute('aria-selected', String(panel === 'signin'));
  $('#tabSignup').setAttribute('aria-selected', String(panel === 'signup'));
  $('#signinForm').hidden = panel !== 'signin';
  $('#signupForm').hidden = panel !== 'signup';
  $('#forgotForm').hidden = panel !== 'forgot';
  $('#resetForm').hidden = panel !== 'reset';
  authError.classList.remove('show');
  authOk.classList.remove('show');
}

function showError(msg) {
  authError.textContent = msg;
  authError.classList.add('show');
  authOk.classList.remove('show');
}

function earnedBadgeIds(letters) {
  const set = new Set(letters || []);
  return LETTER_GROUPS.filter((g) => g.letters.every((l) => set.has(l))).map((g) => g.id);
}

function hasCertificate(letters) {
  return (letters || []).length >= 26;
}

// What the child has already been told about, saved with progress (games.rewards).
function rewardSeen() {
  const r = (state.progress.games && state.progress.games.rewards) || {};
  const badgeIds = typeof r.badgeIds === 'string' ? r.badgeIds.split(',').filter(Boolean) : [];
  return { badgeIds, cert: Number(r.cert) || 0 };
}

function roleKey() {
  const r = state.user && state.user.role;
  if (r === 'student') return 'student';
  if (r === 'teacher' || r === 'admin') return 'teacher';
  return 'parent';
}
function programOf(user) { return programById((user && user.program) || 'basic'); }

function planLabel(user) {
  const role = roleKey();
  if (role === 'student') return programOf(user).name;
  if (role === 'teacher') return user.role === 'admin' ? 'Admin account' : 'Teacher account';
  if (user.planStatus === 'active') return user.plan === 'annual' ? 'Annual plan · active' : 'Monthly plan · active';
  if (user.planStatus === 'past') return 'Past member';
  if (user.planStatus === 'cancelled') return 'Plan cancelled';
  return 'Free account';
}
function planClass(user) {
  return roleKey() !== 'student' && user.planStatus === 'active' ? 'mb-plan-pill is-active' : 'mb-plan-pill';
}

let flashTimer = null;
function flash(type, msg) {
  const el = document.getElementById('mbFlash');
  if (!el) return;
  el.textContent = msg;
  el.className = 'mb-' + (type === 'ok' ? 'ok' : 'error') + ' show mb-flash';
  el.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { el.classList.remove('show'); }, 8000);
  try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
}

// ---------- data sync ----------
async function saveProgress(patch) {
  const next = {
    letters: patch.letters ?? state.progress.letters,
    lessons: patch.lessons ?? state.progress.lessons,
    games: patch.games ?? state.progress.games,
  };
  state.progress = next;
  const res = await api('progress', { method: 'PUT', body: { progress: next } });
  if (res.ok && res.data.progress) state.progress = res.data.progress;
  return res.ok;
}

// Merge this device's Letter Lab progress into the account, so play on
// the home page before signing in is never lost.
async function syncLocalLetters() {
  const local = readLocalLetters();
  const merged = [...new Set([...(state.progress.letters || []), ...local])].filter((l) => /^[A-Z]$/.test(l));
  writeLocalLetters(merged);
  if (merged.length !== (state.progress.letters || []).length) await saveProgress({ letters: merged });
  else state.progress.letters = merged;
}

async function loadClass(force = false) {
  if (roleKey() !== 'teacher') { state.classInfo = null; return; }
  if (state.classLoaded && !force) return;
  const res = await api('class');
  if (res.ok) {
    state.classInfo = res.data.class || null;
    state.classLoaded = true;
  }
}

async function loadLessons() {
  if (state.lessons.length) return;
  const res = await api('lessons');
  state.lessons = Array.isArray(res.data.lessons) ? res.data.lessons : [];
}

async function loadStudents(force = false) {
  if (roleKey() === 'student') { state.students = []; return; }
  if (state.studentsLoaded && !force) return;
  const res = await api('students');
  if (res.ok && Array.isArray(res.data.students)) {
    state.students = res.data.students;
    state.studentsLimit = res.data.limit || (roleKey() === 'teacher' ? 60 : 8);
    state.studentsLoaded = true;
  }
}

function renderNav() {
  const nav = document.querySelector('.mb-nav');
  if (!nav) return;
  const role = roleKey();
  const items = NAV[role] || NAV.student;
  nav.replaceChildren(...items.map(([view, label]) => h('button', {
    type: 'button', dataset: { view }, onclick: () => setView(view),
  }, label)));
  nav.setAttribute('aria-label', role === 'teacher' ? 'Teacher area' : role === 'parent' ? 'Parent area' : 'Member area');
}

function authTabFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get('forgot')) return 'forgot';
  if (location.hash === '#signup' || params.get('signup')) return 'signup';
  return 'signin';
}

async function enterApp() {
  const role = roleKey();
  try {
    if (role === 'student') await syncLocalLetters();
    await loadLessons();
    if (role !== 'student') await loadStudents(true);
    if (role === 'teacher') await loadClass(true);
  } catch (e) { /* dashboard still renders with whatever we have */ }
  bootView.hidden = true;
  authView.hidden = true;
  appView.hidden = false;
  $('#whoName').textContent = state.user.name || 'Member';
  $('#whoEmail').textContent = role === 'student' ? '@' + (state.user.username || 'student') : (state.user.email || '');
  const pill = $('#whoPlan');
  pill.textContent = planLabel(state.user);
  pill.className = planClass(state.user);
  pill.style.background = role === 'student' ? programOf(state.user).tint : '';
  pill.style.color = role === 'student' ? programOf(state.user).ink : '';
  renderNav();

  // A parent who opens a teacher invitation link accepts it after sign-in.
  const invite = new URLSearchParams(location.search).get('invite');
  if (invite) {
    if (role === 'parent') {
      const res = await api('invite/accept', { method: 'POST', body: { token: invite } });
      if (res.ok) {
        flash('ok', `You now follow ${res.data.student.name} (@${res.data.student.username}).`);
        await loadStudents(true);
        history.replaceState(null, '', location.pathname + '#children');
      } else {
        flash('error', res.data.error || 'Could not accept the invitation.');
        history.replaceState(null, '', location.pathname + location.hash);
      }
    } else {
      flash('error', 'Sign in with the parent account that got the invitation email to accept it.');
      history.replaceState(null, '', location.pathname + location.hash);
    }
  }
  const views = ROLE_VIEWS[role] || ROLE_VIEWS.student;
  const wanted = (location.hash || '').replace('#', '');
  setView(views.includes(wanted) ? wanted : DEFAULT_VIEW[role]);

  // Back from Stripe Checkout: the webhook can take a few seconds to turn the
  // plan on, so show the account page, wait, then refresh the plan by itself.
  const paidBack = new URLSearchParams(location.search).get('billing') === 'success';
  if (paidBack && role !== 'student') {
    state.billingNotice = true;
    history.replaceState(null, '', location.pathname + '#account');
    setView('account');
    (async () => {
      for (let i = 0; i < 10 && state.user.planStatus !== 'active'; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const res = await api('me');
        if (res.ok && res.data.user) state.user = res.data.user;
      }
      const pill = $('#whoPlan');
      if (pill) { pill.textContent = planLabel(state.user); pill.className = planClass(state.user); }
      if (state.view === 'account') setView('account');
    })();
  }
}

async function refreshFromServer() {
  const chk = await api('check');
  if (!chk.ok || !chk.data.signedIn) {
    showAuth(authTabFromUrl());
    return;
  }
  const res = await api('me');
  if (res.ok && res.data.user) {
    state.user = res.data.user;
    state.progress = { letters: [], lessons: [], games: {}, ...(res.data.progress || {}) };
    await enterApp();
  } else {
    showAuth(authTabFromUrl());
  }
}

// ---------- views ----------
function goHome(hash) {
  location.href = '/#' + hash;
}

function viewOverview() {
  const letters = state.progress.letters || [];
  const prog = programOf(state.user);
  const doneSet = new Set(state.progress.lessons || []);
  const progLessons = lessonsForProgram(state.lessons, prog.id);
  const total = progLessons.length;
  const doneLessons = progLessons.filter((l) => doneSet.has(l.id)).length;
  const pct = Math.round((letters.length / 26) * 100);
  const lessonPct = total ? Math.round((doneLessons / total) * 100) : 0;
  const nextLesson = progLessons.find((l) => !doneSet.has(l.id)) || null;
  const nextLessonNum = nextLesson ? progLessons.indexOf(nextLesson) + 1 : 0;
  const nextL = LETTERS.find((x) => !letters.includes(x.l)) || null;

  const greet = h('div', { class: 'mb-card' },
    h('div', { class: 'mb-greet' },
      h('img', { src: 'assets/img/owl-mascot-192.webp', width: 192, height: 192, alt: '' }),
      h('div', null,
        h('h1', null, `Hi, ${state.user.name || 'friend'}! ⭐`),
        h('p', null, letters.length === 0
          ? 'Let’s play the first letter today. Tap a letter in the Letter Lab or open a game. 🍎'
          : letters.length >= 26
            ? 'Wow! All 26 letters played. Try the lessons below to keep going.'
            : `You have played ${letters.length} of 26 letters. Keep going — you are doing great!`)
      )
    )
  );

  // New badges or a ready certificate: cheer once, then remember we told them.
  const badgeIds = earnedBadgeIds(letters);
  const hasCert = hasCertificate(letters);
  const seen = rewardSeen();
  const newBadges = badgeIds.filter((id) => !seen.badgeIds.includes(id));
  const newCert = hasCert && !seen.cert;
  let cheer = null;
  if (newBadges.length || newCert) {
    const parts = newBadges.map((id) => {
      const g = LETTER_GROUPS.find((x) => x.id === id);
      return `${g.emoji} ${g.name}`;
    });
    if (newCert) parts.push('🏆 Your certificate is ready');
    cheer = h('div', { class: 'mb-cheer', role: 'status' },
      h('b', null, '🎉 New reward!'),
      h('span', null, parts.join(' · ')),
      h('button', { class: 'btn btn--sun btn--sm', type: 'button', onclick: () => setView('rewards') }, 'See it')
    );
    const nextGames = { ...state.progress.games, rewards: { badgeIds: badgeIds.join(','), cert: hasCert ? 1 : 0 } };
    state.progress.games = nextGames;
    saveProgress({ games: nextGames }).catch(() => {});
    setTimeout(() => confetti(document.body, 70), 250);
  }

  const rewardsCard = h('div', { class: 'mb-card mb-rewards-home' },
    h('h2', null, 'My rewards'),
    h('p', { class: 'mb-sub' }, `${letters.length} of 26 stickers · ${badgeIds.length} of ${LETTER_GROUPS.length} badges${hasCert ? ' · certificate ready!' : ''}`),
    h('div', { class: 'mb-sticker-strip', 'aria-hidden': 'true' },
      ...LETTERS.map((item) =>
        h('span', { class: 'mb-mini-sticker' + (letters.includes(item.l) ? ' is-got' : ''), style: `--lc:${item.color}` },
          letters.includes(item.l) ? h('img', { class: 'mb-mini-sym', src: item.symbol, alt: '' }) : item.l)
      )
    ),
    h('div', { class: 'mb-actions' },
      h('button', { class: 'btn btn--sun btn--sm', type: 'button', onclick: () => setView('rewards') }, hasCert ? '🏆 See rewards and certificate' : '🏆 See my sticker book')
    )
  );

  const nextStep = h('div', { class: 'mb-card mb-next', style: `--lc:${nextL ? nextL.color : '#1FC77F'}` },
    h('div', { class: 'mb-next-main' },
      h('div', { class: 'mb-next-badge', 'aria-hidden': 'true' },
        h('b', null, nextL ? nextL.l : '★'),
        h('span', null, nextL ? h('img', { class: 'mb-next-sym', src: nextL.symbol, alt: '' }) : '🏆')
      ),
      h('div', { class: 'mb-next-copy' },
        h('span', { class: 'mb-next-kicker' }, nextL ? `${prog.emoji} ${prog.name} · Your next step` : 'All 26 letters done! 🎉'),
        h('h2', null, nextL ? `Play letter ${nextL.l} — ${nextL.word}` : 'Wow! You played every letter.'),
        h('p', { class: 'mb-sub' }, nextL
          ? `Tap Play, hear /${nextL.sound}/, and say “${nextL.l} is for ${nextL.word}.”`
          : 'Now move on to the next lesson, or replay any letter for fun.'),
        h('a', { class: 'btn btn--coral btn--lg mb-next-play', href: nextL ? `/?game=pals&letter=${nextL.l}#arcade` : '/#letters' },
          nextL ? `▶ Play letter ${nextL.l}` : '▶ Open Letter Lab')
      )
    ),
    nextLesson
      ? h('div', { class: 'mb-next-lesson' },
          h('span', { class: 'mb-next-tag' }, `Lesson ${nextLessonNum} of ${total}`),
          h('h3', null, nextLesson.title),
          nextLesson.section ? h('p', { class: 'mb-next-sec' }, nextLesson.section) : null,
          h('div', { class: 'mb-next-lesson-actions' },
            h('button', { class: 'btn btn--teal btn--sm', type: 'button', onclick: () => openLessonPage(nextLesson.id) }, 'Open lesson'),
            h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => markLesson(nextLesson.id, true) }, 'Mark done')
          )
        )
      : h('div', { class: 'mb-next-lesson is-done' },
          h('span', { class: 'mb-next-tag' }, 'All lessons done'),
          h('h3', null, `You finished all ${total} lessons! 🏆`),
          h('p', { class: 'mb-next-sec' }, 'Replay any game, or print the alphabet chart and read a story together.'),
          h('div', { class: 'mb-next-lesson-actions' },
            h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, 'Print the alphabet chart')
          )
        ),
    h('p', { class: 'mb-next-parent' },
      h('b', null, 'For grown-ups: '),
      nextL
        ? `Next is letter ${nextL.l} (/${nextL.sound}/, like ${nextL.word})${nextLesson ? `, then lesson ${nextLessonNum}, “${nextLesson.title}”` : ''}. `
        : `All 26 letters are played${nextLesson ? `; next is lesson ${nextLessonNum}, “${nextLesson.title}”` : ' and all lessons are done'}. `,
      `So far: ${letters.length} of 26 letters and ${doneLessons} of ${total} lessons.`
    )
  );

  const stats = h('div', { class: 'mb-stats' },
    h('div', { class: 'mb-stat', style: '--tint:#EAF5FF' }, h('b', null, `${letters.length}/26`), h('span', null, 'letters played')),
    h('div', { class: 'mb-stat', style: '--tint:#DFF8EC' }, h('b', null, `${doneLessons}`), h('span', null, `of ${total} lessons done`)),
    h('div', { class: 'mb-stat', style: '--tint:#FFF3D6' }, h('b', null, String(GAMES.length)), h('span', null, 'games to play')),
    h('div', { class: 'mb-stat', style: `--tint:${prog.tint}` }, h('b', { style: 'font-size:1.45rem;line-height:1.3' }, `${prog.emoji} ${prog.short}`), h('span', null, 'my program'))
  );

  const letterCard = h('div', { class: 'mb-card' },
    h('h2', null, 'Letter Lab progress'),
    h('p', { class: 'mb-sub' }, 'Every letter you play on the home page is saved here.'),
    h('div', { class: 'mb-bar-label' }, h('span', null, 'Letters played'), h('span', null, `${letters.length} of 26`)),
    h('div', { class: 'mb-bar' }, h('span', { style: `width:${pct}%` })),
    h('div', { class: 'mb-bar-label', style: 'margin-top:18px' }, h('span', null, 'Lessons done'), h('span', null, `${doneLessons} of ${total}`)),
    h('div', { class: 'mb-bar' }, h('span', { style: `width:${lessonPct}%` })),
    h('div', { class: 'mb-actions' },
      h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => goHome('letters') }, 'Open Letter Lab'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('lessons') }, nextLesson ? 'See lessons' : 'Review lessons')
    )
  );

  const tip = h('div', { class: 'mb-card mb-tip' },
    h('h2', null, 'Grown-up tip'),
    h('p', null, 'Try 5 happy minutes: tap a letter in the Letter Lab or open one game. Say the picture clue together — A is an apple, B is a bat, P is a penguin. Stop while it still feels like play.'),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/parent' }, 'Open the parent guide'),
      h('a', { class: 'btn btn--white btn--sm', href: `/manual#parent-${prog.id}` }, 'Open program manual'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, 'Print the alphabet chart')
    )
  );

  const quick = h('div', { class: 'mb-card' },
    h('h2', null, 'Jump back in'),
    h('p', { class: 'mb-sub' }, 'Pick a game and keep the streak going.'),
    h('div', { class: 'mb-quick' },
      ...GAMES.slice(0, 6).map((g) =>
        h('a', { href: `/?game=${g.id}#arcade` },
          h('em', { 'aria-hidden': 'true' }, g.emoji),
          h('span', null, g.title),
          h('small', null, `${g.type} · ${g.skill}`)
        )
      )
    ),
    h('div', { class: 'mb-actions' },
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('games') }, `All ${GAMES.length} games`)
    )
  );

  const nodes = [cheer, greet, nextStep, stats, rewardsCard, letterCard, tip, quick].filter(Boolean);
  mbMain.replaceChildren(...nodes);
}

function longDate() {
  return new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function certificateNode(name, date) {
  return h('div', { class: 'mb-cert', id: 'certificate' },
    h('div', { class: 'mb-cert-inner' },
      h('span', { class: 'mb-cert-kicker' }, 'SenseAble Phonics'),
      h('h2', { class: 'mb-cert-title' }, 'Certificate of Achievement'),
      h('p', { class: 'mb-cert-line' }, 'This certificate is proudly given to'),
      h('p', { class: 'mb-cert-name' }, name),
      h('p', { class: 'mb-cert-line' }, 'for playing all 26 letters and knowing their sounds.'),
      h('div', { class: 'mb-cert-medals', 'aria-hidden': 'true' }, ...LETTER_GROUPS.map((g) => h('span', null, g.emoji))),
      h('div', { class: 'mb-cert-foot' },
        h('span', null, date),
        h('img', { src: 'assets/img/owl-mascot-192.webp', width: 192, height: 192, alt: '' }),
        h('span', null, 'Olivia the SenseAble owl')
      )
    )
  );
}

function viewRewards() {
  const letters = state.progress.letters || [];
  const set = new Set(letters);
  const badgeIds = earnedBadgeIds(letters);
  const cert = hasCertificate(letters);
  const name = state.user.name || 'Reader';
  const today = longDate();

  const head = h('div', { class: 'mb-card' },
    h('h2', null, 'My rewards 🏆'),
    h('p', { class: 'mb-sub' }, 'Play a letter in the Letter Lab or in a game to earn its sticker. Finish a letter group to win its badge. Finish all 26 letters to get your certificate.'),
    h('div', { class: 'mb-reward-stats' },
      h('div', { class: 'mb-reward-stat', style: '--tint:#FFE9E2' }, h('b', null, `${letters.length}/26`), h('span', null, 'stickers')),
      h('div', { class: 'mb-reward-stat', style: '--tint:#ECE7FF' }, h('b', null, `${badgeIds.length}/${LETTER_GROUPS.length}`), h('span', null, 'badges')),
      h('div', { class: 'mb-reward-stat', style: '--tint:#FFF3D6' }, h('b', null, cert ? '🏆' : '🔒'), h('span', null, cert ? 'certificate ready' : 'certificate'))
    )
  );

  const stickerBook = h('div', { class: 'mb-card' },
    h('h2', null, 'Sticker book'),
    h('p', { class: 'mb-sub' }, `You have ${letters.length} of 26 stickers. Each letter you play gives you its picture sticker.`),
    h('div', { class: 'mb-sticker-book' },
      ...LETTERS.map((item) => {
        const got = set.has(item.l);
        return h('div', { class: 'mb-sticker' + (got ? ' is-got' : ''), style: `--lc:${item.color}` },
          got
            ? [
                h('img', { class: 'mb-sticker-sym', src: item.symbol, alt: '' }),
                h('b', null, item.l),
                h('small', null, item.word),
              ]
            : [
                h('span', { class: 'mb-sticker-q', 'aria-hidden': 'true' }, item.l),
                h('small', null, 'play me'),
              ]
        );
      })
    )
  );

  const badgeCard = h('div', { class: 'mb-card' },
    h('h2', null, 'Letter badges'),
    h('p', { class: 'mb-sub' }, 'Win a badge for each letter group you finish. Keep going — every badge counts!'),
    h('div', { class: 'mb-badge-grid' },
      ...LETTER_GROUPS.map((g) => {
        const got = badgeIds.includes(g.id);
        const done = g.letters.filter((l) => set.has(l)).length;
        return h('div', { class: 'mb-badge' + (got ? ' is-got' : ''), style: `--tint:${g.color};--ink-c:${g.ink}` },
          h('span', { class: 'mb-badge-emoji', 'aria-hidden': 'true' }, got ? g.emoji : '🔒'),
          h('b', null, g.name),
          h('span', { class: 'mb-badge-range' }, `${g.letters[0]}–${g.letters[g.letters.length - 1]}`),
          h('small', null, got ? 'Earned! 🎉' : `${done} of ${g.letters.length} letters`),
          h('div', { class: 'mb-badge-bar', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.round((done / g.letters.length) * 100)}%` }))
        );
      })
    )
  );

  const certCard = h('div', { class: 'mb-card' },
    h('h2', null, 'Your certificate 🏆'),
    cert
      ? [
          h('p', { class: 'mb-sub' }, `Amazing, ${name}! Here is your certificate. Print it and hang it up!`),
          certificateNode(name, today),
          h('div', { class: 'mb-actions' },
            h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => printNodes([certificateNode(name, today)]) }, '🖨️ Print my certificate')
          ),
          h('p', { class: 'auth-help' }, 'Tip: turn on “Background graphics” in the print box so the colors show.'),
        ]
      : [
          h('p', { class: 'mb-sub' }, `Play all 26 letters to unlock your printable certificate. You need ${26 - letters.length} more.`),
          h('div', { class: 'mb-bar' }, h('span', { style: `width:${Math.round((letters.length / 26) * 100)}%` })),
          h('div', { class: 'mb-actions' },
            h('a', { class: 'btn btn--coral btn--sm', href: '/#letters' }, '▶ Play letters in the Letter Lab')
          ),
        ]
  );

  mbMain.replaceChildren(head, stickerBook, badgeCard, certCard);
}

function openLessonPage(id) {
  const lesson = state.lessons.find((l) => l.id === id);
  const key = lesson && lesson.wpId != null ? lesson.wpId : id;
  location.href = `/lesson?l=${encodeURIComponent(key)}`;
}

// ---------- Learn: sections, games and fun checks ----------
function quizBest(id) {
  const g = (state.progress.games || {})['quiz-' + id];
  return g ? { best: Number(g.best) || 0, stars: Number(g.stars) || 0 } : { best: 0, stars: 0 };
}
function starsFor(score, total) {
  const r = total ? score / total : 0;
  return r >= 1 ? 3 : r >= 0.75 ? 2 : r >= 0.5 ? 1 : 0;
}
async function saveQuiz(id, score, total) {
  const stars = starsFor(score, total);
  const prev = quizBest(id);
  if (prev.stars >= stars && prev.best >= score) return;
  const games = { ...state.progress.games, ['quiz-' + id]: { best: Math.max(score, prev.best), stars: Math.max(stars, prev.stars) } };
  await saveProgress({ games });
}
function starRow(n, max = 3) {
  return h('span', { class: 'mb-stars', 'aria-label': `${n} of ${max} stars` },
    ...Array.from({ length: max }, (_, i) => h('i', { 'aria-hidden': 'true', class: i < n ? 'is-on' : '' }, i < n ? '⭐' : '☆'))
  );
}

// Build a quiz: pick QUIZ_ROUND questions from the section bank at random, then
// put the answer choices in a new random order too. A second try is a new mix.
function makeQuiz(section) {
  const bank = section.quiz.slice();
  for (let i = bank.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bank[i], bank[j]] = [bank[j], bank[i]];
  }
  const qs = bank.slice(0, Math.min(QUIZ_ROUND, bank.length)).map((q) => {
    const idx = q.options.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return { prompt: q.prompt, say: q.say, options: idx.map((i) => q.options[i]), answer: idx.indexOf(q.answer) };
  });
  return { secId: section.id, index: 0, score: 0, picked: null, done: false, qs, total: qs.length };
}

function quizNode(section) {
  const q = state.quiz;
  const qs = q.qs;
  const soundBtn = h('button', {
    class: 'mb-quiz-hear', type: 'button',
    onclick: () => { const cur = qs[q.index]; speak(cur.say || cur.prompt); },
  }, '🔊 Hear it again');
  const slowBtn = h('button', {
    class: 'mb-quiz-hear mb-quiz-slow', type: 'button',
    onclick: () => { const cur = qs[q.index]; speak(cur.say || cur.prompt, { slow: true }); },
  }, '🐢 Say it slowly');
  const hearRow = h('div', { class: 'mb-quiz-hears' }, soundBtn, slowBtn);

  if (q.done) {
    const stars = starsFor(q.score, qs.length);
    return h('div', { class: 'mb-quiz is-done', style: `--tint:${section.tint};--ink-c:${section.ink}` },
      h('span', { class: 'kicker kicker--sun' }, `${section.emoji} ${section.title}`),
      h('div', { class: 'mb-quiz-starline', 'aria-hidden': 'true' }, ...Array.from({ length: 3 }, (_, i) => h('span', { class: i < stars ? 'is-on' : '' }, i < stars ? '⭐' : '☆'))),
      h('h2', null, stars >= 3 ? 'Perfect! You are a star! 🌟' : stars >= 2 ? 'Great work! ⭐' : stars >= 1 ? 'Nice try! Keep going! 💪' : 'Good try! Play again! 💛'),
      h('p', { class: 'mb-quiz-result' }, `You got ${q.score} of ${qs.length} right and earned ${stars} of 3 stars.`),
      h('div', { class: 'mb-actions' },
        h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => { state.quiz = makeQuiz(section); sfx('click'); speak('Let us play again!'); viewLearn(); } }, '🔁 Play again'),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => { state.quiz = null; stopSpeech(); viewLearn(); } }, 'Back to my path')
      ),
      h('p', { class: 'auth-help' }, 'Tip: a grown-up can read the question with you, and you can press “Hear it again” as often as you like.')
    );
  }

  const cur = qs[q.index];
  const picked = q.picked;
  return h('div', { class: 'mb-quiz', style: `--tint:${section.tint};--ink-c:${section.ink}` },
    h('div', { class: 'mb-quiz-top' },
      h('span', { class: 'mb-quiz-tag' }, `${section.emoji} ${section.title}`),
      h('span', { class: 'mb-quiz-count' }, `Question ${q.index + 1} of ${qs.length}`)
    ),
    h('div', { class: 'mb-quiz-progress', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.round((q.index / qs.length) * 100)}%` })),
    h('h2', null, cur.prompt),
    hearRow,
    h('div', { class: 'mb-quiz-opts' },
      ...cur.options.map((opt, i) => {
        let cls = 'mb-quiz-opt';
        let tag = null;
        if (picked !== null) {
          if (i === cur.answer) { cls += ' is-right'; tag = '✓'; }
          else if (i === picked) { cls += ' is-wrong'; tag = '✗'; }
        }
        return h('button', {
          class: cls, type: 'button', disabled: picked !== null,
          onclick: () => {
            if (q.picked !== null) return;
            unlockAudio();
            q.picked = i;
            const ok = i === cur.answer;
            if (ok) { q.score += 1; sfx('correct'); speak(q.score === qs.length ? 'Wow! All correct!' : 'Yes! Great job!'); }
            else { sfx('wrong'); speak('Almost! Try the next one.'); }
            viewLearn();
          },
        }, tag ? h('span', { class: 'mb-quiz-mark', 'aria-hidden': 'true' }, tag) : null, opt);
      })
    ),
    picked !== null
      ? h('div', { class: 'mb-quiz-feedback', role: 'status' },
          h('p', null, picked === cur.answer ? '🎉 Yes! That is right!' : `💛 Almost! The answer is: ${cur.options[cur.answer]}`),
          h('button', {
            class: 'btn btn--coral btn--sm', type: 'button',
            onclick: () => {
              if (q.index + 1 >= qs.length) {
                q.done = true;
                const stars = starsFor(q.score, qs.length);
                sfx('win');
                if (stars >= 2) confetti(document.body, 70);
                speak(stars >= 3 ? 'Perfect! You are a star!' : stars >= 2 ? 'Great work!' : 'Nice try! Keep going!');
                saveQuiz(section.id, q.score, qs.length).catch(() => {});
              } else {
                q.index += 1; q.picked = null; sfx('click');
                const nxt = qs[q.index]; speak(nxt.say || nxt.prompt);
              }
              viewLearn();
            },
          }, q.index + 1 >= qs.length ? 'See my stars ⭐' : 'Next question ▶')
        )
      : null,
    h('button', { class: 'mb-quiz-quit', type: 'button', onclick: () => { state.quiz = null; stopSpeech(); viewLearn(); } }, 'Stop the check')
  );
}

function viewLearn() {
  const done = new Set(state.progress.lessons || []);
  const bySection = {};
  LEARN_SECTIONS.forEach((s) => { bySection[s.id] = []; });
  state.lessons.forEach((l) => {
    if (!programForLesson(l)) return;
    const id = sectionForLesson(l);
    if (bySection[id]) bySection[id].push(l);
  });
  const totalStars = LEARN_SECTIONS.reduce((n, s) => n + quizBest(s.id).stars, 0);
  const totalStarsMax = LEARN_SECTIONS.length * 3;
  const prog = programOf(state.user);

  const head = h('div', { class: 'mb-card mb-learn-head' },
    h('h2', null, 'Your learning path 🌈'),
    h('p', { class: 'mb-sub' }, 'Learn one section at a time. Read the clue, play the games, then take the fun check. Earn up to 3 stars on every check!'),
    h('div', { class: 'mb-learn-steps' },
      h('span', null, '1️⃣ Learn the clue'),
      h('span', null, '2️⃣ Play the games'),
      h('span', null, '3️⃣ Take the check'),
    ),
    h('div', { class: 'mb-bar-label' }, h('span', null, 'Check stars'), h('span', null, `${totalStars} of ${totalStarsMax} ⭐`)),
    h('div', { class: 'mb-bar' }, h('span', { style: `width:${Math.round((totalStars / totalStarsMax) * 100)}%` }))
  );

  const nodes = [head, h('div', { class: 'mb-card mb-program-bar', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('span', { class: 'mb-program-emoji', 'aria-hidden': 'true' }, prog.emoji),
    h('div', { class: 'mb-program-copy' },
      h('b', null, `My program: ${prog.name}`),
      h('p', null, `${prog.ages}. ${prog.tagline}`)
    ),
    h('a', { class: 'btn btn--white btn--sm', href: `/manual#student-${prog.id}` }, 'Program manual')
  )];
  const tricky = trickyLetters(3);
  if (tricky.length) {
    nodes.push(h('div', { class: 'mb-card mb-tricky' },
      h('h2', null, 'Practice tricky letters 💪'),
      h('p', { class: 'mb-sub' }, 'These letters need a little more love. Play them in Sound Pals, say the clue out loud and hear the sound.'),
      h('div', { class: 'mb-tricky-chips' },
        ...tricky.map((l) => {
          const it = LETTERS.find((x) => x.l === l);
          return h('a', { class: 'mb-tricky-chip', href: `/?game=pals&letter=${l}#arcade`, style: `--lc:${it ? it.color : '#FFC53D'}` },
            h('b', null, l),
            h('span', null, it ? h('img', { class: 'mb-tricky-sym', src: it.symbol, alt: '' }) : null, it ? it.word : l)
          );
        })
      ),
      h('div', { class: 'mb-actions' },
        h('a', { class: 'btn btn--coral btn--sm', href: `/?game=pals&letter=${tricky[0]}#arcade` }, `▶ Practice letter ${tricky[0]}`)
      )
    ));
  }
  if (state.quiz) {
    const sec = LEARN_SECTIONS.find((s) => s.id === state.quiz.secId);
    if (sec) nodes.push(quizNode(sec));
  }

  LEARN_SECTIONS.forEach((s) => {
    const lessons = bySection[s.id] || [];
    const lessonsDone = lessons.filter((l) => done.has(l.id)).length;
    const best = quizBest(s.id);
    const gameLinks = s.games.map((gid) => {
      const g = GAMES.find((x) => x.id === gid);
      if (!g) return null;
      return h('a', { href: `/?game=${g.id}#arcade` },
        h('em', { 'aria-hidden': 'true' }, g.emoji),
        h('span', null, g.title),
        h('small', null, g.skill)
      );
    }).filter(Boolean);

    const secProg = programById(LEARN_TO_PROGRAM[s.id] || 'basic');
    const card = h('section', { class: 'mb-card mb-learn-sec' + (secProg.id === prog.id ? ' is-my-program' : ''), style: `--tint:${s.tint};--ink-c:${s.ink}`, 'aria-labelledby': `learn-${s.id}` },
      h('div', { class: 'mb-learn-sec-head' },
        h('span', { class: 'mb-learn-emoji', 'aria-hidden': 'true' }, s.emoji),
        h('div', { class: 'mb-learn-sec-title' },
          h('h2', { id: `learn-${s.id}` }, s.title),
          h('p', { class: 'mb-sub' }, s.blurb)
        ),
        h('div', { class: 'mb-learn-best' },
          starRow(best.stars),
          h('small', null, best.best ? `best: ${best.best} of ${QUIZ_ROUND}` : 'no check yet')
        )
      ),
      h('div', { class: 'mb-learn-chips' },
        h('span', { class: 'mb-prog-chip', style: `--tint:${secProg.tint};--ink-c:${secProg.ink}` }, `${secProg.emoji} ${secProg.name}${secProg.id === prog.id ? ' · My program' : ''}`),
        ...s.focus.map((f) => h('span', null, f))
      ),
      h('h3', { class: 'mb-learn-sub' }, '🎮 Play the games'),
      h('div', { class: 'mb-quick mb-quick--learn' }, ...gameLinks),
      lessons.length
        ? [
            h('h3', { class: 'mb-learn-sub' }, `📚 Program lessons (${lessonsDone} of ${lessons.length} done)`),
            h('div', { class: 'mb-lessons' },
              ...lessons.map((lesson) => {
                const checked = done.has(lesson.id);
                const cbId = `learn-ls-${lesson.id}`;
                return h('div', { class: 'mb-lesson' + (checked ? ' is-done' : '') },
                  h('label', { class: 'mb-lesson-label', for: cbId },
                    h('input', { type: 'checkbox', id: cbId, checked, onchange: (e) => markLesson(lesson.id, e.target.checked) }),
                    h('span', { class: 'mb-lesson-num' }, String(state.lessons.indexOf(lesson) + 1)),
                    h('span', null, lesson.title)
                  ),
                  h('a', { class: 'mb-lesson-open', href: `/lesson?l=${encodeURIComponent(lesson.wpId ?? lesson.id)}` }, 'Open')
                );
              })
            ),
          ]
        : null,
      h('div', { class: 'mb-actions' },
        h('button', {
          class: 'btn btn--coral btn--sm', type: 'button',
          onclick: () => {
            state.quiz = makeQuiz(s);
            unlockAudio(); sfx('click'); speak(state.quiz.qs[0].say || state.quiz.qs[0].prompt);
            viewLearn();
            document.querySelector('.mb-quiz')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          },
        }, best.stars ? '⭐ Play the fun check again' : '✅ Take the fun check'),
        h('span', { class: 'mb-learn-quiz-meta' }, `${QUIZ_ROUND} fun questions from a bank of ${s.quiz.length} · pictures · ${best.stars ? `${best.stars} of 3 stars` : 'new mix every time'}`)
      )
    );
    nodes.push(card);
  });

  const foot = h('div', { class: 'mb-card mb-tip' },
    h('h2', null, 'For grown-ups'),
    h('p', null, 'Each section matches the SenseAble program. Use the same clue words the games use: “A is an apple. B is a bat. P is a penguin.” Five happy minutes a day is plenty. Stop while it still feels like play.'),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/parent' }, 'Parent guide'),
      h('a', { class: 'btn btn--white btn--sm', href: '/manual' }, 'SenseAble Manual'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, 'Print the alphabet chart'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('lessons') }, 'Check off program lessons')
    )
  );
  nodes.push(foot);

  
  nodes.push(h('section', { class: 'mb-card mb-learn-sec', id: 'sight-words', style: '--tint:#FFF4C2;--ink-c:#7A4A00' },
    h('div', { class: 'mb-learn-sec-head' },
      h('span', { class: 'mb-learn-emoji', 'aria-hidden': 'true' }, '🪁'),
      h('div', { class: 'mb-learn-sec-title' },
        h('h2', null, 'Sight Words by Level'),
        h('p', { class: 'mb-sub' }, 'Short lessons for 220 sight words, from Pre-Primer to Grade 3. Look, say, spell, then read the words in a sentence.')
      )
    ),
    ...SIGHT_LEVELS.map((lv) => {
      const ls = sightLessonsForLevel(lv.id);
      return h('div', { class: 'mb-sight-level' },
        h('h3', { class: 'mb-learn-sub' }, `${lv.emoji} ${lv.name} · ${lv.ages}`),
        h('div', { class: 'mb-actions' },
          ...ls.map((l) => h('a', { class: 'btn btn--white btn--sm', href: `/lesson?l=${l.id}` }, `${l.name.split('·').pop().trim()} · ${l.words.length} words`))
        )
      );
    }),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/?game=sightwords#arcade' }, '🪁 Play Sight Word Flyer'),
      h('a', { class: 'btn btn--white btn--sm', href: '/learn#sight-words' }, 'See sight words on the Learn page')
    )
  ));

mbMain.replaceChildren(...nodes);
}

function viewLessons() {
  const done = new Set(state.progress.lessons || []);
  const total = state.lessons.filter((l) => programForLesson(l)).length;
  const prog = programOf(state.user);
  const myLessons = lessonsForProgram(state.lessons, prog.id);
  const myDone = myLessons.filter((l) => done.has(l.id)).length;

  const head = h('div', { class: 'mb-card' },
    h('h2', null, 'Program lessons'),
    h('p', { class: 'mb-sub' }, `${myDone} of ${myLessons.length} ${prog.name} lessons done. Tick a lesson when you finish it — it saves to your account.`),
    h('div', { class: 'mb-bar' }, h('span', { style: `width:${myLessons.length ? Math.round((myDone / myLessons.length) * 100) : 0}%` }))
  );

  if (!total) {
    mbMain.replaceChildren(head, h('div', { class: 'mb-card' }, h('p', { class: 'mb-sub' }, 'Lessons are loading…')));
    loadLessons().then(() => { if (state.view === 'lessons') viewLessons(); });
    return;
  }

  const nodes = [head];

  // The student's own program first, with a clear bar and the next lesson highlighted.
  nodes.push(h('div', { class: 'mb-card mb-program-bar', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('span', { class: 'mb-program-emoji', 'aria-hidden': 'true' }, prog.emoji),
    h('div', { class: 'mb-program-copy' },
      h('b', null, `My program: ${prog.name}`),
      h('p', null, `${prog.ages}. ${prog.tagline} ${PROGRAM_LESSONS[prog.id]}.`)
    ),
    h('a', { class: 'btn btn--white btn--sm', href: `/manual#student-${prog.id}` }, 'Program manual')
  ));

  const nextId = (myLessons.find((l) => !done.has(l.id)) || {}).id;
  const groups = {};
  PROGRAMS.forEach((p) => { groups[p.id] = []; });
  state.lessons.forEach((lesson) => {
    const pid = programForLesson(lesson);
    if (!pid) return;
    groups[pid].push({ lesson });
  });

  PROGRAMS.forEach((p) => {
    const list = groups[p.id] || [];
    if (!list.length) return;
    const groupDone = list.filter((x) => done.has(x.lesson.id)).length;
    const title = `${p.emoji} ${p.name} · ${groupDone} of ${list.length} done`;
    nodes.push(h('details', { class: 'mb-card mb-lesson-group' + (p.id === prog.id ? ' is-my-program' : ''), style: `--tint:${p.tint};--ink-c:${p.ink}`, open: p.id === prog.id },
      h('summary', null, title),
      h('p', { class: 'mb-sub' }, `${p.ages}. ${p.tagline}`),
      h('div', { class: 'mb-lessons' },
        ...list.map(({ lesson }, idx) => {
          const num = idx + 1;
          const checked = done.has(lesson.id);
          const cbId = `ls-${lesson.id}`;
          return h('div', { class: 'mb-lesson' + (checked ? ' is-done' : '') + (lesson.id === nextId ? ' is-next' : '') },
            h('label', { class: 'mb-lesson-label', for: cbId },
              h('input', { type: 'checkbox', id: cbId, checked, onchange: (e) => markLesson(lesson.id, e.target.checked) }),
              h('span', { class: 'mb-lesson-num' }, String(num)),
              h('span', null, lesson.title)
            ),
            h('a', { class: 'mb-lesson-open', href: `/lesson?l=${encodeURIComponent(lesson.wpId ?? lesson.id)}` }, 'Open')
          );
        })
      )
    ));
  });

  mbMain.replaceChildren(...nodes);
}

function viewGames() {
  const head = h('div', { class: 'mb-card' },
    h('h2', null, `All ${GAMES.length} games`),
    h('p', { class: 'mb-sub' }, 'Every game opens in the arcade on the home page. No download needed. Your best score shows under each game you have played while signed in.')
  );
  const games = state.progress.games || {};
  const grid = h('div', { class: 'mb-card' },
    h('div', { class: 'mb-quick' },
      ...GAMES.map((g) => {
        const row = games[g.id];
        const best = row && Number.isFinite(Number(row.best)) && Number(row.best) > 0
          ? (Number(row.max) > 0 ? ` · best ${Number(row.best)} of ${Number(row.max)}` : ` · best ${Number(row.best)}`)
          : '';
        return h('a', { href: `/?game=${g.id}#arcade` },
          h('em', { 'aria-hidden': 'true' }, g.emoji),
          h('span', null, g.title),
          h('small', null, `${g.type} · ${g.skill}${best}`)
        );
      })
    )
  );
  mbMain.replaceChildren(head, grid);
}

function viewAccount() {
  const u = state.user;
  const role = roleKey();
  const joined = u.joined ? new Date(u.joined) : null;
  const joinedText = joined && !isNaN(joined) ? joined.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
  const prog = programOf(u);
  const planText = u.planStatus === 'active'
    ? `${u.plan === 'annual' ? 'Annual' : 'Monthly'} plan — active`
    : u.planStatus === 'past'
      ? 'Free account (past member)'
      : u.planStatus === 'cancelled' ? 'Plan cancelled' : 'Free account';
  const rows = [h('dt', null, 'Name'), h('dd', null, u.name || '—')];
  if (role === 'student') {
    rows.push(h('dt', null, 'Login name'), h('dd', null, '@' + (u.username || '—')));
    rows.push(h('dt', null, 'Program'), h('dd', null, `${prog.emoji} ${prog.name}`));
  } else {
    rows.push(h('dt', null, 'Email'), h('dd', null, u.email || '—'));
    rows.push(h('dt', null, 'Account type'), h('dd', null, u.role === 'admin' ? 'Admin' : u.role === 'teacher' ? 'Teacher' : 'Parent'));
    rows.push(h('dt', null, 'Plan'), h('dd', null, planText));
  }
  rows.push(h('dt', null, 'Account since'), h('dd', null, joinedText));

  const card = h('div', { class: 'mb-card' },
    h('h2', null, 'Account'),
    h('p', { class: 'mb-sub' }, role === 'student' ? 'Your details for SenseAble Phonics.' : 'Your details on SenseAble Phonics.'),
    h('dl', { class: 'mb-kv' }, ...rows),
    h('div', { class: 'mb-actions' },
      role === 'student' ? h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('learn') }, 'Open my learning path') : null,
      role === 'parent' ? h('a', { class: 'btn btn--white btn--sm', href: '/#plans' }, 'See plans') : null,
      role === 'teacher' ? h('a', { class: 'btn btn--white btn--sm', href: '/manual#teacher-basic' }, 'Open the SenseAble Manual') : null,
      role !== 'student' && u.billing ? h('button', {
        class: 'btn btn--white btn--sm', type: 'button',
        onclick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          const res = await api('portal', { method: 'POST' });
          if (res.ok && res.data.url) { location.href = res.data.url; return; }
          btn.disabled = false;
          flash('error', res.data.error || 'The billing page did not open. Please email info@senseable.com.');
        },
      }, 'Manage or cancel my plan') : null,
      h('button', { class: 'btn btn--white btn--sm', type: 'button', id: 'signOutBtn2' }, 'Sign out')
    )
  );

  const noteText = role === 'student'
    ? 'Your teacher or parent looks after your account. Use your class code and name to sign in again. Ask your teacher or parent if you need help or a new secret code. To remove this login, ask your parent or teacher; they can delete it in My children or My class.'
    : role === 'teacher'
      ? 'Teacher accounts are free during our launch. Need a whole-school plan or more students? Email info@senseable.com and we will help you set up. To update your name or email, use the contact page.'
      : 'Use Manage or cancel my plan to change or cancel a paid plan, or email info@senseable.com. To update your name or email, use the contact page.';
  const notes = h('div', { class: 'mb-card' },
    h('h2', null, role === 'student' ? 'Need help?' : 'Plans, billing and help'),
    h('p', { class: 'mb-sub' }, role === 'student' ? 'A grown-up can help you.' : 'How to change your plan or get help.'),
    h('p', { class: 'mb-note' },
      noteText, ' ',
      h('a', { href: 'mailto:info@senseable.com', style: 'color:var(--sky-deep)' }, 'info@senseable.com'),
      ' · ',
      h('a', { href: '/contact', style: 'color:var(--sky-deep)' }, 'contact page'),
      ' · ',
      h('a', { href: '/privacy', style: 'color:var(--sky-deep)' }, 'privacy policy')
    )
  );

  let paid = null;
  if (state.billingNotice && role !== 'student') {
    const active = u.planStatus === 'active';
    paid = h('div', { class: 'mb-cheer', role: 'status' },
      h('b', null, active ? '🎉 Thank you! Your plan is active.' : '⏳ Payment received — turning on your plan…'),
      h('span', null, active ? 'Your receipt comes from Stripe by email.' : 'This can take a few seconds. The page updates by itself.'),
      active ? null : h('button', {
        class: 'btn btn--sun btn--sm', type: 'button',
        onclick: async () => {
          const res = await api('me');
          if (res.ok && res.data.user) state.user = res.data.user;
          setView('account');
        },
      }, 'Refresh now')
    );
  }
  // Delete my account (adults only; children ask a parent or teacher).
  let danger = null;
  if (role !== 'student' && u.role !== 'admin') {
    const errLine = h('p', { class: 'mb-danger-err', role: 'alert', hidden: true });
    const passIn = h('input', { id: 'deletePassword', type: 'password', autocomplete: 'current-password', maxlength: '200', required: true });
    const showDeleteErr = (msg) => { errLine.textContent = msg; errLine.hidden = false; passIn.focus(); };
    const deleteBtn = h('button', {
      class: 'btn btn--danger btn--sm', type: 'button', id: 'deleteAccountBtn',
      onclick: () => { deleteBtn.hidden = true; confirmBox.hidden = false; errLine.hidden = true; passIn.value = ''; setTimeout(() => passIn.focus(), 40); },
    }, 'Delete my account');
    const confirmBox = h('div', { class: 'mb-danger-confirm', hidden: true },
      h('p', null, h('b', null, 'Are you sure? This cannot be undone.')),
      h('p', null, role === 'teacher'
        ? 'This deletes your teacher account, your play data and every student login you made.'
        : 'This deletes your parent account, your play data and every child login you made.'),
      (u.planStatus === 'active' || u.billing) ? h('p', null, 'Your paid plan is cancelled first, so you are not billed again.') : null,
      h('p', null, 'Printable packs you bought stay on this device. Saved comfort settings and progress on this device are cleared.'),
      h('div', { class: 'field' },
        h('label', { for: 'deletePassword' }, 'Type your password to confirm'),
        passIn
      ),
      errLine,
      h('div', { class: 'mb-actions' },
        h('button', {
          class: 'btn btn--danger btn--sm', type: 'button', id: 'confirmDeleteBtn',
          onclick: async (e) => {
            const b = e.currentTarget;
            if (b.disabled) return;
            if (!passIn.value) return showDeleteErr('Type your password to confirm.');
            b.disabled = true;
            b.textContent = 'Deleting…';
            errLine.hidden = true;
            let res;
            try {
              res = await api('account', { method: 'DELETE', body: { confirm: true, password: passIn.value } });
            } catch (err) {
              res = { ok: false, data: { error: 'Could not reach the server. Check your connection and try again.' } };
            }
            if (!res.ok) {
              b.disabled = false;
              b.textContent = 'Yes, delete everything';
              passIn.value = '';
              showDeleteErr(res.data.error || 'We could not delete the account. Please try again, or email info@senseable.com.');
              return;
            }
            passIn.value = '';
            try {
              // Clear saved settings on this device, but keep packs the family paid for.
              Object.keys(localStorage).filter((k) => k.startsWith('sa_') && k !== 'sa_packs_v1').forEach((k) => localStorage.removeItem(k));
            } catch (err) {}
            resetSessionState();
            history.replaceState(null, '', '/member');
            showAuth('signin');
            authOk.textContent = 'Your account and data were deleted. We are sorry to see you go.';
            authOk.classList.add('show');
          },
        }, 'Yes, delete everything'),
        h('button', {
          class: 'btn btn--white btn--sm', type: 'button',
          onclick: () => { confirmBox.hidden = true; deleteBtn.hidden = false; errLine.hidden = true; passIn.value = ''; setTimeout(() => deleteBtn.focus(), 40); },
        }, 'No, keep my account')
      )
    );
    passIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmBox.querySelector('#confirmDeleteBtn')?.click(); }
    });
    danger = h('div', { class: 'mb-card mb-danger-zone' },
      h('h2', null, 'Delete my account'),
      h('p', { class: 'mb-sub' }, role === 'teacher'
        ? 'Delete your account, your data and the student logins you made.'
        : 'Delete your account, your data and the child logins you made.'),
      h('p', null, 'This removes your name, email, password, play data and every child login you made. If another parent or teacher follows one of those children, their link is removed too. This happens at once and you cannot get it back. Read ', h('a', { href: '/privacy#delete-account', style: 'color:var(--sky-deep)' }, 'how deletion works'), ' and the ', h('a', { href: '/privacy#children', style: 'color:var(--sky-deep)' }, 'child privacy section'), ' first.'),
      deleteBtn,
      confirmBox
    );
  }

  mbMain.replaceChildren(...(paid ? [paid] : []), card, notes, ...(danger ? [danger] : []));
  $('#signOutBtn2')?.addEventListener('click', signOut);
}

// ---------- Print sheets (login cards, certificates and program plans) ----------
function printNodes(nodes) {
  let sheet = document.getElementById('printSheet');
  if (!sheet) {
    sheet = h('div', { id: 'printSheet', class: 'print-sheet', 'aria-hidden': 'true' });
    document.body.append(sheet);
  }
  sheet.replaceChildren(...nodes);
  document.body.classList.add('sheet-printing');
  const cleanup = () => {
    document.body.classList.remove('sheet-printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => { window.print(); }, 80);
  setTimeout(cleanup, 60000);
}

function loginCardNode(student) {
  const prog = programById(student.program || 'basic');
  const pin = state.pins[student.id];
  const cls = state.classInfo;
  const useClassCode = !!(cls && student.codeOnly);
  const rows = useClassCode
    ? [
        h('p', { class: 'pl-card-tip' }, 'Tap Class code. Then type:'),
        h('dl', { class: 'pl-card-rows' },
          h('dt', null, 'Class code'), h('dd', null, cls.joinCode),
          h('dt', null, 'Your name'), h('dd', null, student.name || '—')
        ),
        h('p', { class: 'pl-card-foot' }, 'Type the class code, then your name. Ask your teacher for help.')
      ]
    : [
        h('dl', { class: 'pl-card-rows' },
          h('dt', null, 'Your name'), h('dd', null, student.username || '—'),
          h('dt', null, 'Secret code'), h('dd', null, pin || '________')
        ),
        h('p', { class: 'pl-card-foot' }, 'Keep this card safe. Ask your teacher or parent for help.')
      ];
  return h('article', { class: 'pl-card', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('div', { class: 'pl-card-flag' }, 'SenseAble Phonics · Login card'),
    h('div', { class: 'pl-card-head' },
      h('img', { src: '/assets/img/owl-mascot-192.webp', width: 192, height: 192, alt: '' }),
      h('div', null,
        h('h2', null, student.name || 'Reader'),
        h('span', { class: 'pl-card-prog' }, `${prog.emoji} ${prog.name}`)
      )
    ),
    h('p', { class: 'pl-card-site' }, 'Go to ', h('b', null, 'senseable.com/student')),
    ...rows
  );
}

function printOneCard(student) {
  const usesClassCode = !!(state.classInfo && student.codeOnly);
  if (!state.pins[student.id] && !usesClassCode) flash('ok', 'Tip: use Edit → New secret code to print the code on the card. You can also write it in by hand.');
  printNodes([h('div', { class: 'pl-sheet pl-sheet--one' }, loginCardNode(student))]);
}

function printAllCards() {
  if (!state.students.length) return;
  const missing = state.students.filter((s) => !state.pins[s.id] && !(state.classInfo && s.codeOnly)).length;
  if (missing) flash('ok', `${missing} card(s) show a blank line for the code. Use Edit → New secret code to print the code, or write it in by hand.`);
  printNodes([h('div', { class: 'pl-sheet' }, ...state.students.map(loginCardNode))]);
}

function printClassCard() {
  const c = state.classInfo;
  if (!c) return;
  const prog = programById(c.program || 'basic');
  printNodes([h('div', { class: 'pl-sheet pl-sheet--one' },
    h('article', { class: 'pl-card pl-card--class', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
      h('div', { class: 'pl-card-flag' }, 'SenseAble Phonics · Class join code'),
      h('div', { class: 'pl-card-head' },
        h('img', { src: '/assets/img/owl-mascot-192.webp', width: 192, height: 192, alt: '' }),
        h('div', null,
          h('h2', null, c.name || 'My class'),
          h('span', { class: 'pl-card-prog' }, `${prog.emoji} ${prog.name}`)
        )
      ),
      h('p', { class: 'pl-card-site' }, 'Go to ', h('b', null, 'senseable.com/student')),
      h('p', { class: 'pl-card-tip' }, 'Tap Class code. Then type:'),
      h('div', { class: 'pl-join-code' }, c.joinCode),
      h('dl', { class: 'pl-card-rows' },
        h('dt', null, 'Step 1'), h('dd', null, 'Type this class code.'),
        h('dt', null, 'Step 2'), h('dd', null, 'Type your name.'),
        h('dt', null, 'Step 3'), h('dd', null, 'Tap Let’s play!')
      ),
      h('p', { class: 'pl-card-foot' }, 'Share this code only with your class. Ask your teacher for help.')
    )
  )]);
}

async function copyClassText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    flash('ok', okMsg);
  } catch (e) {
    flash('ok', 'Select the text and copy it.');
  }
}

// ---------- Parent and teacher tools ----------
function fld(id, label, inputEl, hint) {
  return h('div', { class: 'field' },
    h('label', { for: id }, label),
    inputEl,
    hint ? h('span', { class: 'hint' }, hint) : null
  );
}

// Best arcade score for each game the child has played, from progress.games.
function arcadeBest(games) {
  const g = games || {};
  return GAMES.map((x) => {
    const row = g[x.id];
    const best = Number(row && row.best);
    if (!Number.isFinite(best) || best <= 0) return null;
    const max = Number(row && row.max);
    return { ...x, best, max: Number.isFinite(max) && max > 0 ? max : 0 };
  }).filter(Boolean);
}

function studentStats(student) {
  const p = student.progress || { letters: [], lessons: [], games: {} };
  const prog = programById(student.program || 'basic');
  const progLessons = lessonsForProgram(state.lessons, prog.id);
  const done = new Set(p.lessons || []);
  const doneCount = progLessons.filter((l) => done.has(l.id)).length;
  const next = progLessons.find((l) => !done.has(l.id)) || null;
  const stars = QUIZ_SECTIONS.reduce((n, id) => {
    const row = (p.games || {})['quiz-' + id];
    return n + Math.min(3, Math.max(0, Number(row && row.stars) || 0));
  }, 0);
  return { letters: (p.letters || []).length, lessonsTotal: progLessons.length, lessonsDone: doneCount, stars, next, prog, gameBests: arcadeBest(p.games) };
}

async function emailReport(studentId) {
  const res = await api('report', { method: 'POST', body: studentId ? { studentId } : {} });
  if (res.ok) flash('ok', `Progress report sent to ${res.data.to}.`);
  else flash('error', res.data.error || 'Could not send the report. Please try again.');
}

function editStudentForm(student) {
  const sid = student.id;
  const nameIn = h('input', { id: `ed-name-${sid}`, type: 'text', value: student.name || '', maxlength: '40', autocomplete: 'off', required: true });
  const userIn = h('input', { id: `ed-user-${sid}`, type: 'text', value: student.username || '', maxlength: '20', autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', required: true });
  const pinIn = h('input', { id: `ed-pin-${sid}`, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', placeholder: 'Leave blank to keep', autocomplete: 'off' });
  const progSel = h('select', { id: `ed-prog-${sid}` }, ...PROGRAMS.map((p) => h('option', { value: p.id, selected: p.id === (student.program || 'basic') }, `${p.emoji} ${p.name}`)));
  return h('form', { class: 'mb-edit-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const payload = { id: sid, name: nameIn.value.trim(), username: userIn.value.trim().toLowerCase(), program: progSel.value };
    const pin = pinIn.value.trim();
    if (pin) payload.pin = pin;
    if (!payload.name) return flash('error', 'Please enter the child’s first name.');
    if (!/^[a-z][a-z0-9]{2,19}$/.test(payload.username)) return flash('error', 'Use 3 to 20 lowercase letters and numbers for the login name, starting with a letter.');
    if (pin && !/^\d{4,6}$/.test(pin)) return flash('error', 'The secret code must be 4 to 6 numbers.');
    const res = await api('students', { method: 'PATCH', body: payload });
    if (!res.ok) return flash('error', res.data.error || 'Could not save the changes.');
    const idx = state.students.findIndex((s) => s.id === sid);
    if (idx >= 0) state.students[idx] = res.data.student;
    if (pin) state.pins[sid] = pin;
    state.editId = null;
    flash('ok', `${res.data.student.name} is saved.`);
    renderView();
  } },
    h('div', { class: 'mb-form-grid' },
      fld(`ed-name-${sid}`, 'Name', nameIn),
      fld(`ed-user-${sid}`, 'Login name', userIn, 'Lowercase letters and numbers, 3–20.'),
      fld(`ed-pin-${sid}`, 'New secret code', pinIn, '4 to 6 numbers. Leave blank to keep the old code.'),
      fld(`ed-prog-${sid}`, 'Program', progSel)
    ),
    h('div', { class: 'mb-actions' },
      h('button', { class: 'btn btn--coral btn--sm', type: 'submit' }, 'Save changes'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => { state.editId = null; renderView(); } }, 'Cancel')
    )
  );
}

function inviteParentForm(student) {
  const sid = student.id;
  const emailIn = h('input', { id: `inv-email-${sid}`, type: 'email', autocomplete: 'off', placeholder: 'parent@example.com', required: true });
  const link = state.inviteLinks[sid];
  return h('form', { class: 'mb-edit-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const email = emailIn.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return flash('error', 'Please enter a valid email address.');
    const res = await api('invite', { method: 'POST', body: { studentId: sid, email } });
    if (!res.ok) return flash('error', res.data.error || 'Could not send the invitation.');
    if (res.data.link) state.inviteLinks[sid] = res.data.link;
    flash('ok', res.data.message || `Invitation sent to ${email}.`);
    renderView();
  } },
    h('p', { class: 'mb-sub', style: 'margin-bottom:12px' }, `Invite a parent to follow ${student.name}’s progress. They sign in or make a free parent account with this email address.`),
    h('div', { class: 'mb-invite-row' },
      fld(`inv-email-${sid}`, 'Parent email', emailIn),
      h('button', { class: 'btn btn--teal btn--sm', type: 'submit' }, 'Send invite')
    ),
    link ? h('div', { class: 'mb-invite-link' },
      h('label', { for: `inv-link-${sid}` }, 'Or send this private link to the parent:'),
      h('div', { class: 'mb-copy-row' },
        h('input', { id: `inv-link-${sid}`, type: 'text', readonly: true, value: link }),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(link); flash('ok', 'Link copied.'); } catch (err) { flash('ok', 'Select the link and copy it.'); }
        } }, 'Copy link')
      )
    ) : null
  );
}

async function removeStudentConfirm(student, isTeacher) {
  const name = student.name || (isTeacher ? 'this student' : 'this child');
  if (!window.confirm(`Remove ${name} from your list? If no other parent or teacher is linked, this deletes ${name}'s login, name and play data at once. You cannot undo this.`)) return;
  try {
    const res = await fetch('/api/students', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: student.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not remove that student.');
    state.students = state.students.filter((s) => s.id !== student.id);
    delete state.pins[student.id];
    if (state.editId === student.id) state.editId = null;
    if (state.inviteOpenId === student.id) state.inviteOpenId = null;
    flash('ok', data.deleted ? `${name} was removed and their login was deleted.` : `${name} was removed from your list. Their login still works for the other adult.`);
    renderView();
  } catch (e) {
    flash('error', (e && e.message) || 'Could not remove that student.');
  }
}

function studentCard(student, mode) {
  const st = studentStats(student);
  const prog = st.prog;
  const pctL = Math.round((st.letters / 26) * 100);
  const pctLessons = st.lessonsTotal ? Math.round((st.lessonsDone / st.lessonsTotal) * 100) : 0;
  const isTeacher = mode === 'teacher';
  const editing = state.editId === student.id;
  const inviteOpen = state.inviteOpenId === student.id;
  const initial = (student.name || 'S').trim().charAt(0).toUpperCase();

  return h('article', { class: 'mb-card mb-student', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('div', { class: 'mb-student-head' },
      h('span', { class: 'mb-student-avatar', 'aria-hidden': 'true' }, initial),
      h('div', { class: 'mb-student-id' },
        h('h3', null, student.name || 'Student'),
        h('span', { class: 'mb-student-user' }, '@' + (student.username || 'student')),
        h('span', { class: 'mb-prog-pill', style: `--tint:${prog.tint};--ink-c:${prog.ink}` }, `${prog.emoji} ${prog.name}`)
      ),
      h('div', { class: 'mb-student-stats' },
        h('div', { class: 'mb-mini-stat', style: '--tint:#EAF6FF' }, h('b', null, `${st.letters}/26`), h('span', null, 'letters')),
        h('div', { class: 'mb-mini-stat', style: '--tint:#DFF8EC' }, h('b', null, `${st.lessonsDone}/${st.lessonsTotal}`), h('span', null, 'program lessons')),
        h('div', { class: 'mb-mini-stat', style: '--tint:#FFF3D6' }, h('b', null, `${st.stars}/18`), h('span', null, 'check stars'))
      )
    ),
    h('div', { class: 'mb-student-bars' },
      h('div', null,
        h('div', { class: 'mb-bar-label' }, h('span', null, 'Letters played'), h('span', null, `${st.letters} of 26`)),
        h('div', { class: 'mb-bar' }, h('span', { style: `width:${pctL}%` }))
      ),
      h('div', null,
        h('div', { class: 'mb-bar-label' }, h('span', null, `${prog.short} lessons`), h('span', null, `${st.lessonsDone} of ${st.lessonsTotal}`)),
        h('div', { class: 'mb-bar' }, h('span', { style: `width:${pctLessons}%` }))
      )
    ),
    h('p', { class: 'mb-student-next' },
      h('b', null, 'Next step: '),
      st.next ? st.next.title : 'All program lessons done — review and celebrate! 🎉'
    ),
    st.gameBests.length ? h('p', { class: 'mb-student-next' },
      h('b', null, '🎮 Best game scores: '),
      st.gameBests.map((g) => `${g.title} ${g.best}${g.max ? ' of ' + g.max : ''}`).join(' · ')
    ) : null,
    h('div', { class: 'mb-actions' },
      h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => printOneCard(student) }, '🖨️ Print login card'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => emailReport(student.id) }, '✉️ Email report'),
      st.letters >= 26 ? h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => printNodes([certificateNode(student.name || 'Reader', longDate())]) }, '🏆 Print certificate') : null,
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => { state.editId = editing ? null : student.id; state.inviteOpenId = null; renderView(); } }, editing ? 'Close edit' : '✏️ Edit'),
      isTeacher ? h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => { state.inviteOpenId = inviteOpen ? null : student.id; state.editId = null; renderView(); } }, inviteOpen ? 'Close invite' : '💌 Invite parent') : null,
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => removeStudentConfirm(student, isTeacher) }, `🗑️ Remove ${isTeacher ? 'student' : 'child'}`)
    ),
    editing ? editStudentForm(student) : null,
    inviteOpen ? inviteParentForm(student) : null
  );
}

function createClassForm() {
  const nameIn = h('input', { id: 'classNewName', type: 'text', maxlength: '60', autocomplete: 'off', placeholder: 'Room 12 or Year 1 Sunflowers', required: true });
  const progSel = h('select', { id: 'classNewProgram' }, ...PROGRAMS.map((p) => h('option', { value: p.id }, `${p.emoji} ${p.name}`)));
  return h('div', { class: 'mb-card mb-class-setup' },
    h('h2', null, 'Make your class'),
    h('p', { class: 'mb-sub' }, 'Give your class a name and get one join code to share. Children go to senseable.com/student, tap Class code, and type the code and their name. No email is needed for children.'),
    h('form', { class: 'mb-add-form', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const name = nameIn.value.trim();
      if (!name) return flash('error', 'Please enter a class name.');
      if (name.length > 60) return flash('error', 'Please keep the class name under 60 characters.');
      let res;
      try {
        res = await api('class', { method: 'POST', body: { name, program: progSel.value } });
      } catch (err) {
        return flash('error', 'Could not reach the server. Check your connection and try again.');
      }
      if (!res.ok) return flash('error', res.data.error || 'Could not make the class. Please try again.');
      state.classInfo = res.data.class;
      state.classLoaded = true;
      flash('ok', `${res.data.class.name} is ready. Class code: ${res.data.class.joinCode}.`);
      renderView();
    } },
      h('div', { class: 'mb-form-grid' },
        fld('classNewName', 'Class name', nameIn),
        fld('classNewProgram', 'Program for new children', progSel, 'Each child can be changed later with Edit.')
      ),
      h('div', { class: 'mb-actions' },
        h('button', { class: 'btn btn--coral', type: 'submit' }, 'Make my class')
      )
    )
  );
}

function classSettings(c) {
  const nameIn = h('input', { id: 'classEditName', type: 'text', maxlength: '60', value: c.name || '', autocomplete: 'off', required: true });
  const progSel = h('select', { id: 'classEditProgram' }, ...PROGRAMS.map((p) => h('option', { value: p.id, selected: p.id === (c.program || 'basic') }, `${p.emoji} ${p.name}`)));
  return h('details', { class: 'mb-class-settings' },
    h('summary', null, 'Class settings'),
    h('form', { class: 'mb-edit-form', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const name = nameIn.value.trim();
      if (!name) return flash('error', 'Please enter a class name.');
      if (name.length > 60) return flash('error', 'Please keep the class name under 60 characters.');
      let res;
      try {
        res = await api('class', { method: 'PATCH', body: { name, program: progSel.value } });
      } catch (err) {
        return flash('error', 'Could not reach the server. Check your connection and try again.');
      }
      if (!res.ok) return flash('error', res.data.error || 'Could not save the class details.');
      state.classInfo = res.data.class;
      flash('ok', 'Class details saved.');
      renderView();
    } },
      h('div', { class: 'mb-form-grid' },
        fld('classEditName', 'Class name', nameIn),
        fld('classEditProgram', 'Program for new children', progSel, 'Children already in your class keep their own program. You can change it with Edit.')
      ),
      h('div', { class: 'mb-actions' },
        h('button', { class: 'btn btn--coral btn--sm', type: 'submit' }, 'Save class details')
      )
    ),
    h('div', { class: 'mb-class-toggle' },
      h('p', { class: 'mb-sub' }, c.joining === false
        ? 'Joining is off. Children already in your class can still sign in with the class code and their name.'
        : 'Joining is on. Children with the code can join your class with their name.'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        const next = c.joining === false;
        if (!next && !window.confirm('Stop new children joining? Children already in your class can still sign in with the code and their name.')) return;
        btn.disabled = true;
        let res;
        try {
          res = await api('class', { method: 'PATCH', body: { joining: next } });
        } catch (err) {
          btn.disabled = false;
          return flash('error', 'Could not reach the server. Check your connection and try again.');
        }
        btn.disabled = false;
        if (!res.ok) return flash('error', res.data.error || 'Could not change joining.');
        state.classInfo = res.data.class;
        flash('ok', next ? 'Joining is on. New children can join with the code and their name.' : 'Joining is off. Children already in your class can still sign in.');
        renderView();
      } }, c.joining === false ? 'Allow new children to join' : 'Stop new children joining')
    ),
    h('div', { class: 'mb-class-rotate' },
      h('p', { class: 'mb-sub' }, 'Make a new code if the old code was shared too widely. The old code stops working at once. Children already in your class stay in the list.'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        if (!window.confirm('Make a new class code? The old code stops working at once. Children already in your class stay in the list.')) return;
        btn.disabled = true;
        let res;
        try {
          res = await api('class', { method: 'PATCH', body: { newCode: true } });
        } catch (err) {
          btn.disabled = false;
          return flash('error', 'Could not reach the server. Check your connection and try again.');
        }
        btn.disabled = false;
        if (!res.ok) return flash('error', res.data.error || 'Could not make a new code.');
        state.classInfo = res.data.class;
        flash('ok', `New class code: ${res.data.class.joinCode}. Share it with your class.`);
        renderView();
      } }, 'Make a new code')
    )
  );
}

function classJoinCard(c) {
  const code = c.joinCode;
  const link = `${location.origin}/student?class=${encodeURIComponent(code)}`;
  const prog = programById(c.program || 'basic');
  const closed = c.joining === false;
  return h('section', { class: 'mb-card mb-class-card', id: 'classJoinCard', 'aria-labelledby': 'classCardTitle' },
    h('div', { class: 'mb-class-top' },
      h('div', null,
        h('span', { class: 'mb-class-kicker' }, closed ? '🏫 Class join code · joining paused' : '🏫 Class join code'),
        h('h2', { id: 'classCardTitle' }, c.name),
        h('p', { class: 'mb-sub' }, closed
          ? 'New children cannot join right now. Children already in your class can still sign in with this code and their name. Open joining again in Class settings.'
          : `One code for your whole class. Children go to senseable.com/student, tap Class code, and type this code and their name. New children start in ${prog.emoji} ${prog.name}.`)
      ),
      h('div', { class: 'mb-class-code-box' + (closed ? ' is-paused' : '') },
        h('span', { class: 'mb-class-code-label' }, closed ? 'Class code · joining paused' : 'Class code'),
        h('b', { class: 'mb-join-code', id: 'classJoinCode' }, code)
      )
    ),
    h('div', { class: 'mb-actions mb-class-actions' },
      h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => copyClassText(code, 'Class code copied.') }, '📋 Copy code'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => copyClassText(link, 'Join link copied.') }, '🔗 Copy join link'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => printClassCard() }, '🖨️ Print class code'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = 'Refreshing…';
        try {
          await Promise.all([loadStudents(true), loadClass(true)]);
          flash('ok', 'Class list updated.');
          renderView();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '🔄 Refresh class';
          flash('error', 'Could not reach the server. Check your connection and try again.');
        }
      } }, '🔄 Refresh class')
    ),
    h('p', { class: 'mb-class-note' }, h('b', null, closed ? 'Joining is off. ' : 'Share the code only with your class. '), closed
      ? 'Children already in your class can still sign in with this code and their name. Open joining again or make a new code in Class settings.'
      : 'Anyone with the code can sign in as a child in your class or join with a new name. You can stop new children joining or make a new code at any time. If two children have the same name, add a last initial with Edit so each can sign in.'),
    classSettings(c)
  );
}

function addStudentCard(mode) {
  const isTeacher = mode === 'teacher';
  const prefix = isTeacher ? 't' : 'p';
  const full = state.students.length >= state.studentsLimit;
  const nameIn = h('input', { id: `add-name-${prefix}`, type: 'text', maxlength: '40', autocomplete: 'off', placeholder: 'Maya', required: true });
  const userIn = h('input', { id: `add-user-${prefix}`, type: 'text', maxlength: '20', autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', placeholder: 'maya', required: true });
  const pinIn = h('input', { id: `add-pin-${prefix}`, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'off', placeholder: '4 numbers', required: true });
  const progSel = h('select', { id: `add-prog-${prefix}` }, ...PROGRAMS.map((p) => h('option', { value: p.id }, `${p.emoji} ${p.name} — ${p.tagline}`)));
  nameIn.addEventListener('input', () => {
    if (userIn.dataset.touched === '1') return;
    let auto = nameIn.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (auto && !/^[a-z]/.test(auto)) auto = 'k' + auto;
    userIn.value = auto.slice(0, 20);
  });
  userIn.addEventListener('input', () => { userIn.dataset.touched = '1'; });
  return h('div', { class: 'mb-card mb-add-card' },
    h('form', { class: 'mb-add-form', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (state.students.length >= state.studentsLimit) return flash('error', `You reached the limit of ${state.studentsLimit} for this account.`);
      const name = nameIn.value.trim();
      const username = userIn.value.trim().toLowerCase();
      const pin = pinIn.value.trim();
      if (!name) return flash('error', 'Please type the child’s first name.');
      if (!/^[a-z][a-z0-9]{2,19}$/.test(username)) return flash('error', 'Use 3 to 20 lowercase letters and numbers for the login name, starting with a letter.');
      if (!/^\d{4,6}$/.test(pin)) return flash('error', 'The secret code must be 4 to 6 numbers.');
      const res = await api('students', { method: 'POST', body: { name, username, pin, program: progSel.value } });
      if (!res.ok) return flash('error', res.data.error || 'Could not add the child. Please try again.');
      state.students.push(res.data.student);
      state.pins[res.data.student.id] = pin;
      flash('ok', `${res.data.student.name} is added. Login name: ${res.data.student.username} · secret code: ${pin}. Print the login card below.`);
      renderView();
    } },
      h('h2', null, isTeacher ? (state.classInfo ? 'Add a student with a login card' : 'Add a student') : 'Add a child'),
      h('p', { class: 'mb-sub' }, isTeacher
        ? (state.classInfo
          ? 'Want one login card for a child? Make a login name and a 4-digit secret code. Children sign in at senseable.com/student with their card. Children with the class code do not need this step.'
          : 'Make a login name and a 4-digit secret code. Children sign in at senseable.com/student — no email needed for kids.')
        : 'Make a login name and a 4-digit secret code your child can remember. Children sign in at senseable.com/student — no email needed for kids.'),
      full ? h('p', { class: 'mb-note' }, `You reached the limit of ${state.studentsLimit} ${isTeacher ? 'students' : 'children'} for this account.`) : [
        h('div', { class: 'mb-form-grid' },
          fld(`add-name-${prefix}`, 'First name', nameIn),
          fld(`add-user-${prefix}`, 'Login name', userIn, 'Lowercase letters and numbers, 3–20. This is what they type.'),
          fld(`add-pin-${prefix}`, 'Secret code', pinIn, '4 numbers. They type this to sign in.'),
          fld(`add-prog-${prefix}`, 'Program', progSel)
        ),
        h('div', { class: 'mb-actions' },
          h('button', { class: 'btn btn--coral', type: 'submit' }, isTeacher ? '+ Add student' : '+ Add child')
        )
      ]
    )
  );
}

function adultRoster(mode) {
  const isTeacher = mode === 'teacher';
  const list = state.students;
  const totalStars = list.reduce((n, s) => n + studentStats(s).stars, 0);
  const totalLessons = list.reduce((n, s) => n + studentStats(s).lessonsDone, 0);
  const classCard = isTeacher ? (state.classInfo ? classJoinCard(state.classInfo) : createClassForm()) : null;
  const head = h('div', { class: 'mb-card mb-adult-head' },
    h('div', { class: 'mb-adult-head-top' },
      h('div', null,
        h('h1', null, isTeacher ? 'My class 🏫' : 'My children 👧'),
        h('p', { class: 'mb-sub', style: 'margin-bottom:8px' }, isTeacher
          ? `${list.length} of ${state.studentsLimit} students${state.classInfo ? ` in ${state.classInfo.name}` : ''}. ${state.classInfo ? 'Share one code, pick programs, print cards and watch progress.' : 'Make your class for one join code, or add students one by one.'}`
          : `${list.length} of ${state.studentsLimit} children. Add a child, pick a program and print their login card.`)
      ),
      list.length ? h('div', { class: 'mb-actions', style: 'margin-top:0' },
        h('button', { class: 'btn btn--teal btn--sm', type: 'button', onclick: () => emailReport(null) }, `✉️ Email ${isTeacher ? 'class report' : 'progress report'}`),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => printAllCards() }, '🖨️ Print login cards')
      ) : null
    ),
    list.length ? h('div', { class: 'mb-stats mb-stats--3' },
      h('div', { class: 'mb-stat', style: '--tint:#FFE9E2' }, h('b', null, String(list.length)), h('span', null, isTeacher ? 'students in class' : 'children')),
      h('div', { class: 'mb-stat', style: '--tint:#DFF8EC' }, h('b', null, String(totalLessons)), h('span', null, 'program lessons done')),
      h('div', { class: 'mb-stat', style: '--tint:#FFF3D6' }, h('b', null, String(totalStars)), h('span', null, 'check stars earned'))
    ) : null
  );
  const empty = !list.length ? (isTeacher
    ? (state.classInfo ? h('div', { class: 'mb-card mb-empty' },
        h('span', { class: 'mb-empty-emoji', 'aria-hidden': 'true' }, '🧒'),
        h('h2', null, 'Waiting for children to join'),
        h('p', { class: 'mb-sub', style: 'margin-bottom:0' }, 'Share the class code above. Children who join with the code and their name show up here. Tap Refresh class to see them.')
      ) : null)
    : h('div', { class: 'mb-card mb-empty' },
        h('span', { class: 'mb-empty-emoji', 'aria-hidden': 'true' }, '👧'),
        h('h2', null, 'Add your first child'),
        h('p', { class: 'mb-sub', style: 'margin-bottom:0' }, 'Make a login name and a 4-digit secret code for your child. They sign in at senseable.com/student — no email needed for kids.')
      )) : null;
  mbMain.replaceChildren(...[head, classCard, empty, ...list.map((s) => studentCard(s, mode)), addStudentCard(mode)].filter(Boolean));
}

function viewChildren() { adultRoster('parent'); }
function viewClass() { adultRoster('teacher'); }

function viewGuide() {
  const intro = h('div', { class: 'mb-card mb-learn-head' },
    h('h1', null, 'Programs & parent guide 🗺️'),
    h('p', { class: 'mb-sub' }, 'SenseAble has three programs in one path: Basic, Mid-Level and Advanced. Your child moves through them in order. Use the same clue words the games use: “A is an apple. B is a bat. P is a penguin.”'),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/manual#parent-basic' }, 'Read the SenseAble Manual'),
      h('a', { class: 'btn btn--white btn--sm', href: '/parent' }, 'Parent page'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, '🖨️ Print the alphabet chart')
    )
  );
  const progs = PROGRAMS.map((p) => h('article', { class: 'mb-card mb-prog', style: `--tint:${p.tint};--ink-c:${p.ink}` },
    h('div', { class: 'mb-prog-head' },
      h('span', { class: 'mb-prog-emoji', 'aria-hidden': 'true' }, p.emoji),
      h('div', null,
        h('span', { class: 'mb-prog-step' }, `${p.step} · ${p.ages} · ${p.weeks}`),
        h('h2', null, p.name),
        h('p', { class: 'mb-prog-tag' }, p.tagline)
      )
    ),
    h('p', { class: 'mb-sub' }, p.summary),
    h('h3', { class: 'mb-learn-sub' }, 'What your child will learn'),
    h('ul', { class: 'mb-plain-list' }, ...p.outcomes.map((o) => h('li', null, o))),
    h('h3', { class: 'mb-learn-sub' }, 'Home practice'),
    h('p', { class: 'mb-note' }, p.home),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: `/manual#parent-${p.id}` }, 'Read the full program manual')
    )
  ));
  const routine = h('div', { class: 'mb-card' },
    h('h2', null, 'Five happy minutes at home'),
    h('ol', { class: 'mb-steps' },
      h('li', null, h('b', null, 'Pick one thing. '), 'One letter, one game or one lesson. Stop while it still feels like play.'),
      h('li', null, h('b', null, 'Say the clue. '), 'Point to the picture and say: “A is an apple. A says /ă/.”'),
      h('li', null, h('b', null, 'Play together. '), 'Let your child tap and hear the sounds. Cheer for every try.'),
      h('li', null, h('b', null, 'Check the stars. '), 'Open My children to see letters, lessons, stars and the next step.')
    ),
    h('p', { class: 'mb-note' }, 'Need reading help for dyslexia? Read the guide at senseable.com/dyslexia. SenseAble supports practice at home. It is not a diagnosis.')
  );
  mbMain.replaceChildren(intro, ...progs, routine);
}

function programPlanNode(p) {
  const lessons = lessonsForProgram(state.lessons, p.id);
  const units = unitsWithLessons(p, lessons);
  return h('article', { class: 'pl-plan', style: `--tint:${p.tint};--ink-c:${p.ink}` },
    h('span', { class: 'pl-plan-kicker' }, `SenseAble Manual · ${p.step}`),
    h('h1', null, `${p.emoji} ${p.name}`),
    h('p', { class: 'pl-plan-meta' }, `${p.ages} · ${p.weeks} · ${p.tagline}`),
    h('p', null, p.summary),
    h('h2', null, 'Scope and sequence'),
    ...units.map((u) => h('div', { class: 'pl-plan-unit' },
      h('h3', null, u.name),
      h('p', null, u.detail),
      h('p', { class: 'pl-plan-lessons' }, 'Lessons: ' + (u.lessons.length ? u.lessons.map((l) => l.title).join(' · ') : 'See the program checklist in your dashboard.'))
    )),
    h('h2', null, 'Lesson routine (20 minutes)'),
    h('ol', null, ...LESSON_ROUTINE.map((r) => h('li', null, h('b', null, `${r.step} (${r.time}): `), r.what))),
    h('h2', null, 'Teacher says'),
    h('ul', null, ...p.script.map((s) => h('li', null, `“${s.say}”`))),
    h('h2', null, 'Move on when the child can:'),
    h('ul', null, ...p.mastery.map((m) => h('li', null, m))),
    h('h2', null, 'Support for struggling readers'),
    h('ul', null, ...p.support.map((s) => h('li', null, s))),
    h('h2', null, 'Home practice'),
    h('p', null, p.home)
  );
}

function viewManual() {
  const head = h('div', { class: 'mb-card mb-learn-head' },
    h('h1', null, 'SenseAble Manual 📘'),
    h('p', { class: 'mb-sub' }, 'Three programs, one clear path. Use the same manual in class and at home. Each program has a scope and sequence, a 20-minute lesson routine, teacher scripts and mastery checks.'),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/manual#teacher-basic' }, '✨ Open the interactive manual'),
      h('a', { class: 'btn btn--white btn--sm', href: '/teacher#manual' }, 'Full teacher manual'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => printNodes(PROGRAMS.map((p) => programPlanNode(p))) }, '🖨️ Print all three programs')
    )
  );
  const placement = h('div', { class: 'mb-card' },
    h('h2', null, 'Where should a student start?'),
    h('p', { class: 'mb-sub' }, 'Answer these questions about one child. Then set their program with Edit in My class.'),
    h('div', { class: 'mb-placement' },
      ...placementGuide(state.lessons).map((row) => {
        const p = programById(row.place);
        return h('div', { class: 'mb-placement-row' },
          h('span', { class: 'mb-placement-q' }, row.test),
          h('span', { class: 'mb-prog-pill', style: `--tint:${p.tint};--ink-c:${p.ink}` }, `${p.emoji} ${p.short}`),
          h('span', { class: 'mb-placement-a' }, row.text)
        );
      })
    )
  );
  const routine = h('div', { class: 'mb-card' },
    h('h2', null, 'How to teach a SenseAble lesson'),
    h('p', { class: 'mb-sub' }, 'Twenty minutes for a small group, or 5 to 10 minutes one-to-one. Keep the same order every time.'),
    h('div', { class: 'mb-routine' },
      ...LESSON_ROUTINE.map((r) => h('div', { class: 'mb-routine-step' },
        h('span', { class: 'mb-routine-time' }, r.time),
        h('div', null, h('b', null, r.step), h('p', null, r.what))
      ))
    )
  );
  const cards = PROGRAMS.map((p) => {
    const lessons = lessonsForProgram(state.lessons, p.id);
    const units = unitsWithLessons(p, lessons);
    return h('section', { class: 'mb-card mb-manual-prog', style: `--tint:${p.tint};--ink-c:${p.ink}`, id: `manual-${p.id}` },
      h('div', { class: 'mb-prog-head' },
        h('span', { class: 'mb-prog-emoji', 'aria-hidden': 'true' }, p.emoji),
        h('div', null,
          h('span', { class: 'mb-prog-step' }, `${p.step} · ${p.ages} · ${p.weeks}`),
          h('h2', null, p.name),
          h('p', { class: 'mb-prog-tag' }, p.tagline)
        )
      ),
      h('p', { class: 'mb-sub' }, p.summary),
      h('div', { class: 'mb-manual-grid' },
        h('div', null,
          h('h3', { class: 'mb-learn-sub' }, 'Who it fits'),
          h('ul', { class: 'mb-plain-list' }, ...p.whoFor.map((w) => h('li', null, w))),
          h('h3', { class: 'mb-learn-sub' }, 'What students learn'),
          h('ul', { class: 'mb-plain-list' }, ...p.outcomes.map((w) => h('li', null, w)))
        ),
        h('div', null,
          h('h3', { class: 'mb-learn-sub' }, 'Move on when the child can'),
          h('ul', { class: 'mb-plain-list mb-plain-list--check' }, ...p.mastery.map((w) => h('li', null, w)))
        )
      ),
      h('h3', { class: 'mb-learn-sub' }, 'Scope and sequence'),
      h('div', { class: 'mb-units' },
        ...units.map((u) => h('div', { class: 'mb-unit' },
          h('b', null, u.name),
          h('p', null, u.detail),
          h('div', { class: 'mb-learn-chips' }, ...(u.lessons.length ? u.lessons.map((l) => h('span', null, l.title)) : [h('span', null, 'Lesson titles load with your class list.')]))
        ))
      ),
      h('div', { class: 'mb-manual-grid' },
        h('div', null,
          h('h3', { class: 'mb-learn-sub' }, 'Teacher says'),
          h('ul', { class: 'mb-plain-list mb-script-list' }, ...p.script.map((s) => h('li', null, h('span', null, `“${s.say}”`), h('small', null, s.tip))))
        ),
        h('div', null,
          h('h3', { class: 'mb-learn-sub' }, 'Support for struggling readers'),
          h('ul', { class: 'mb-plain-list' }, ...p.support.map((s) => h('li', null, s)))
        )
      ),
      h('h3', { class: 'mb-learn-sub' }, 'Games that practice it'),
      h('div', { class: 'mb-learn-chips' }, ...p.games.map((g) => {
        const meta = GAMES.find((x) => x.id === g.id);
        return h('a', { class: 'mb-game-chip', href: `/?game=${g.id}#arcade` }, `${meta ? meta.emoji : '🎮'} ${meta ? meta.title : g.id} · ${g.how}`);
      })),
      h('p', { class: 'mb-note' }, h('b', null, 'Home practice: '), p.home),
      h('div', { class: 'mb-actions' },
        h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => { setView('class'); flash('ok', `Change a student’s program to ${p.name} with Edit in My class.`); } }, `Assign ${p.short} in My class`),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => printNodes([programPlanNode(p)]) }, '🖨️ Print this program plan'),
        h('a', { class: 'btn btn--white btn--sm', href: `/manual#teacher-${p.id}` }, 'Open this guide')
      )
    );
  });
  mbMain.replaceChildren(head, placement, routine, ...cards);
}

const RENDERERS = {
  overview: viewOverview, rewards: viewRewards, learn: viewLearn, lessons: viewLessons, games: viewGames, account: viewAccount,
  children: viewChildren, class: viewClass, guide: viewGuide, manual: viewManual,
};
function renderView() { (RENDERERS[state.view] || viewOverview)(); }

function setView(view) {
  const role = roleKey();
  const views = ROLE_VIEWS[role] || ROLE_VIEWS.student;
  if (!views.includes(view)) view = DEFAULT_VIEW[role] || 'overview';
  state.view = view;
  $$('.mb-nav button').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  if (view !== 'learn' && state.quiz && !state.quiz.done) { state.quiz = null; stopSpeech(); }
  renderView();
}

async function markLesson(id, on) {
  const set = new Set(state.progress.lessons || []);
  if (on) set.add(id); else set.delete(id);
  const lessons = [...set];
  await saveProgress({ lessons });
  renderView();
}

function resetSessionState() {
  state.user = null;
  state.progress = { letters: [], lessons: [], games: {} };
  state.students = [];
  state.studentsLoaded = false;
  state.classInfo = null;
  state.classLoaded = false;
  state.pins = {};
  state.inviteLinks = {};
  state.editId = null;
  state.inviteOpenId = null;
}

async function signOut() {
  try { await api('logout', { method: 'POST' }); } catch (e) {}
  resetSessionState();
  history.replaceState(null, '', '/member');
  showAuth('signin');
  authOk.textContent = 'You are signed out. See you soon!';
  authOk.classList.add('show');
}

// ---------- auth form handlers ----------
$('#tabSignin').addEventListener('click', () => setTab('signin'));
$('#tabSignup').addEventListener('click', () => setTab('signup'));
$('#forgotLink').addEventListener('click', () => setTab('forgot'));
$('#backToSignin').addEventListener('click', () => setTab('signin'));
$('#askNewLink').addEventListener('click', () => setTab('forgot'));

$('#forgotForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#fpSubmit');
  const email = $('#fpEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Please enter a valid email address.');
  btn.disabled = true; btn.textContent = 'Sending…';
  const res = await api('forgot', { method: 'POST', body: { email } });
  btn.disabled = false; btn.textContent = 'Send reset link';
  if (!res.ok) return showError(res.data.error || 'Could not send the email. Please try again.');
  authError.classList.remove('show');
  authOk.textContent = res.data.message || 'Check your email for the reset link.';
  authOk.classList.add('show');
});

$('#resetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#rsSubmit');
  const p1 = $('#rsPass').value;
  const p2 = $('#rsPass2').value;
  if (p1.length < 8) return showError('Your password needs at least 8 characters.');
  if (p1 !== p2) return showError('The two passwords are not the same. Please type them again.');
  btn.disabled = true; btn.textContent = 'Saving…';
  const res = await api('reset', { method: 'POST', body: { token: resetToken, password: p1 } });
  btn.disabled = false; btn.textContent = 'Save my new password';
  if (!res.ok) return showError(res.data.error || 'Could not save the new password. Please ask for a new link.');
  state.user = res.data.user;
  history.replaceState(null, '', '/member');
  $('#rsPass').value = ''; $('#rsPass2').value = '';
  const me = await api('me');
  state.progress = { letters: [], lessons: [], games: {}, ...(me.data.progress || {}) };
  await enterApp();
});

$('#signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#siSubmit');
  const email = $('#siId').value.trim();
  const password = $('#siPass').value;
  if (!email || !password) return showError('Enter your email or username and your password.');
  btn.disabled = true; btn.textContent = 'Signing in…';
  const res = await api('login', { method: 'POST', body: { email, password } });
  btn.disabled = false; btn.textContent = 'Sign in';
  if (!res.ok) return showError(res.data.error || 'Sign in failed. Please try again.');
  state.user = res.data.user;
  $('#siPass').value = '';
  const me = await api('me');
  state.progress = { letters: [], lessons: [], games: {}, ...(me.data.progress || {}) };
  await enterApp();
});

$('#signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#suSubmit');
  const name = $('#suName').value.trim();
  const email = $('#suEmail').value.trim();
  const password = $('#suPass').value;
  if (!name) return showError('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Please enter a valid email address.');
  if (password.length < 8) return showError('Your password needs at least 8 characters.');
  btn.disabled = true; btn.textContent = 'Creating your account…';
  const roleSel = $('#suRole');
  const role = roleSel && roleSel.value === 'teacher' ? 'teacher' : 'parent';
  const res = await api('signup', { method: 'POST', body: { name, email, password, role } });
  btn.disabled = false; btn.textContent = role === 'teacher' ? 'Create free teacher account' : 'Create free parent account';
  if (!res.ok) return showError(res.data.error || 'Could not create the account. Please try again.');
  state.user = res.data.user;
  state.progress = { letters: [], lessons: [], games: {} };
  state.students = [];
  state.studentsLoaded = false;
  $('#suPass').value = '';
  await enterApp();
});

const suRole = $('#suRole');
if (suRole) {
  suRole.addEventListener('change', () => {
    const isTeacher = suRole.value === 'teacher';
    const btn = $('#suSubmit');
    if (btn) btn.textContent = isTeacher ? 'Create free teacher account' : 'Create free parent account';
  });
}

$('#signOutBtn').addEventListener('click', signOut);
window.addEventListener('hashchange', () => {
  if (!appView.hidden) {
    const v = location.hash.replace('#', '');
    const views = ROLE_VIEWS[roleKey()] || [];
    if (views.includes(v) && v !== state.view) setView(v);
  }
});

// ---------- boot ----------
const bootParams = new URLSearchParams(location.search);
const resetToken = bootParams.get('reset') || '';
if (resetToken) showAuth('reset');
else refreshFromServer();
