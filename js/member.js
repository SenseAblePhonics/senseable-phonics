// SenseAble Phonics — member area controller.
// Talks to /api/me, /api/login, /api/signup, /api/logout, /api/progress, /api/lessons.
import { $, $$, h, LETTERS, confetti } from './kit.js';
import { LEARN_SECTIONS, sectionForLesson } from './learn-data.js';
import { speak, sfx, stopSpeech, unlockAudio } from './audio.js';
import { trickyLetters } from './learning.js';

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
];

// Letter groups: finish a group to win its badge.
const LETTER_GROUPS = [
  { id: 'ae', name: 'Apple Badge', emoji: '🍎', letters: ['A', 'B', 'C', 'D', 'E'], color: '#FFE9E2', ink: '#C2411F' },
  { id: 'fj', name: 'Fish Badge', emoji: '🐟', letters: ['F', 'G', 'H', 'I', 'J'], color: '#DFF6FF', ink: '#0E6A9A' },
  { id: 'ko', name: 'Octopus Badge', emoji: '🐙', letters: ['K', 'L', 'M', 'N', 'O'], color: '#ECE7FF', ink: '#5B3FD1' },
  { id: 'pt', name: 'Queen Badge', emoji: '👑', letters: ['P', 'Q', 'R', 'S', 'T'], color: '#FFF3D6', ink: '#9A6B00' },
  { id: 'uz', name: 'Zebra Badge', emoji: '🦓', letters: ['U', 'V', 'W', 'X', 'Y', 'Z'], color: '#DFF8EC', ink: '#0E7A4C' },
];
const VIEWS = ['overview', 'rewards', 'learn', 'lessons', 'games', 'account'];

const state = {
  user: null,
  progress: { letters: [], lessons: [], games: {} },
  lessons: [],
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

function planLabel(user) {
  if (user.planStatus === 'active') return user.plan === 'annual' ? 'Annual plan · active' : 'Monthly plan · active';
  if (user.planStatus === 'past') return 'Past member';
  if (user.planStatus === 'cancelled') return 'Plan cancelled';
  return 'Free account';
}
function planClass(user) {
  return user.planStatus === 'active' ? 'mb-plan-pill is-active' : 'mb-plan-pill';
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

async function loadLessons() {
  if (state.lessons.length) return;
  const res = await api('lessons');
  state.lessons = Array.isArray(res.data.lessons) ? res.data.lessons : [];
}

async function enterApp() {
  try {
    await syncLocalLetters();
    await loadLessons();
  } catch (e) { /* dashboard still renders with whatever we have */ }
  bootView.hidden = true;
  authView.hidden = true;
  appView.hidden = false;
  $('#whoName').textContent = state.user.name || 'Member';
  $('#whoEmail').textContent = state.user.email || '';
  const pill = $('#whoPlan');
  pill.textContent = planLabel(state.user);
  pill.className = planClass(state.user);
  const wanted = (location.hash || '').replace('#', '');
  setView(VIEWS.includes(wanted) ? wanted : 'overview');
}

async function refreshFromServer() {
  const chk = await api('check');
  if (!chk.ok || !chk.data.signedIn) {
    showAuth(location.hash === '#signup' ? 'signup' : 'signin');
    return;
  }
  const res = await api('me');
  if (res.ok && res.data.user) {
    state.user = res.data.user;
    state.progress = { letters: [], lessons: [], games: {}, ...(res.data.progress || {}) };
    await enterApp();
  } else {
    showAuth(location.hash === '#signup' ? 'signup' : 'signin');
  }
}

// ---------- views ----------
function goHome(hash) {
  location.href = '/#' + hash;
}

function viewOverview() {
  const letters = state.progress.letters || [];
  const doneLessons = (state.progress.lessons || []).length;
  const total = state.lessons.length || 59;
  const pct = Math.round((letters.length / 26) * 100);
  const lessonPct = Math.round((doneLessons / total) * 100);
  const nextLesson = state.lessons.find((l) => !(state.progress.lessons || []).includes(l.id));
  const nextLessonNum = nextLesson ? state.lessons.indexOf(nextLesson) + 1 : 0;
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
          letters.includes(item.l) ? item.cue : item.l)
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
        h('span', null, nextL ? nextL.cue : '🏆')
      ),
      h('div', { class: 'mb-next-copy' },
        h('span', { class: 'mb-next-kicker' }, nextL ? 'Your next step' : 'All 26 letters done!'),
        h('h2', null, nextL ? `Play letter ${nextL.l} — ${nextL.word} ${nextL.cue}` : 'Wow! You played every letter.'),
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
            h('button', { class: 'btn btn--teal btn--sm', type: 'button', onclick: () => openNextLesson(nextLesson.id) }, 'Open lesson'),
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
    h('div', { class: 'mb-stat', style: '--tint:#FFF3D6' }, h('b', null, '12'), h('span', null, 'games to play')),
    h('div', { class: 'mb-stat', style: '--tint:#ECE7FF' }, h('b', null, planLabel(state.user).split(' · ')[0].replace(' plan', '')), h('span', null, 'your plan'))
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
      h('a', { class: 'btn btn--white btn--sm', href: '/#parents' }, 'Open the parent guide'),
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
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('games') }, 'All 12 games')
    )
  );

  const nodes = [cheer, greet, nextStep, stats, rewardsCard, letterCard, tip, quick].filter(Boolean);
  mbMain.replaceChildren(...nodes);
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
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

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
                h('span', { class: 'mb-sticker-emoji', 'aria-hidden': 'true' }, item.cue),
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
            h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: () => window.print() }, '🖨️ Print my certificate')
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

function openNextLesson(id) {
  setView('lessons');
  const input = document.getElementById(`ls-${id}`);
  const row = input && input.closest('.mb-lesson');
  if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (input) input.focus({ preventScroll: true });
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

// Build a quiz with the answer choices in a new random order each time.
function makeQuiz(section) {
  const qs = section.quiz.map((q) => {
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
    const id = sectionForLesson(l);
    if (bySection[id]) bySection[id].push(l);
  });
  const totalStars = LEARN_SECTIONS.reduce((n, s) => n + quizBest(s.id).stars, 0);
  const totalStarsMax = LEARN_SECTIONS.length * 3;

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

  const nodes = [head];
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
            h('span', null, it ? `${it.cue} ${it.word}` : l)
          );
        })
      ),
      h('div', { class: 'mb-actions' },
        h('a', { class: 'btn btn--coral btn--sm', href: `/?game=pals&letter=${tricky[0]}#arcade` }, `▶ Practise letter ${tricky[0]}`)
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

    const card = h('section', { class: 'mb-card mb-learn-sec', style: `--tint:${s.tint};--ink-c:${s.ink}`, 'aria-labelledby': `learn-${s.id}` },
      h('div', { class: 'mb-learn-sec-head' },
        h('span', { class: 'mb-learn-emoji', 'aria-hidden': 'true' }, s.emoji),
        h('div', { class: 'mb-learn-sec-title' },
          h('h2', { id: `learn-${s.id}` }, s.title),
          h('p', { class: 'mb-sub' }, s.blurb)
        ),
        h('div', { class: 'mb-learn-best' },
          starRow(best.stars),
          h('small', null, best.best ? `best: ${best.best} of ${s.quiz.length}` : 'no check yet')
        )
      ),
      h('div', { class: 'mb-learn-chips' }, ...s.focus.map((f) => h('span', null, f))),
      h('h3', { class: 'mb-learn-sub' }, '🎮 Play the games'),
      h('div', { class: 'mb-quick mb-quick--learn' }, ...gameLinks),
      lessons.length
        ? [
            h('h3', { class: 'mb-learn-sub' }, `📚 Program lessons (${lessonsDone} of ${lessons.length} done)`),
            h('div', { class: 'mb-lessons' },
              ...lessons.map((lesson) => {
                const checked = done.has(lesson.id);
                const cbId = `learn-ls-${lesson.id}`;
                return h('label', { class: 'mb-lesson' + (checked ? ' is-done' : ''), for: cbId },
                  h('input', { type: 'checkbox', id: cbId, checked, onchange: (e) => markLesson(lesson.id, e.target.checked) }),
                  h('span', { class: 'mb-lesson-num' }, String(state.lessons.indexOf(lesson) + 1)),
                  h('span', null, lesson.title)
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
            unlockAudio(); sfx('click'); speak(s.quiz[0].say || s.quiz[0].prompt);
            viewLearn();
            document.querySelector('.mb-quiz')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          },
        }, best.stars ? '⭐ Play the fun check again' : '✅ Take the fun check'),
        h('span', { class: 'mb-learn-quiz-meta' }, `${s.quiz.length} fun questions · pictures · ${best.stars ? `${best.stars} of 3 stars` : 'win 3 stars'}`)
      )
    );
    nodes.push(card);
  });

  const foot = h('div', { class: 'mb-card mb-tip' },
    h('h2', null, 'For grown-ups'),
    h('p', null, 'Each section matches the SenseAble program. Use the same clue words the games use: “A is an apple. B is a bat. P is a penguin.” Five happy minutes a day is plenty. Stop while it still feels like play.'),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/#parents' }, 'Parent guide'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, 'Print the alphabet chart'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => setView('lessons') }, 'Check off all 59 lessons')
    )
  );
  nodes.push(foot);

  mbMain.replaceChildren(...nodes);
}

function viewLessons() {
  const done = new Set(state.progress.lessons || []);
  const total = state.lessons.length;
  const doneCount = state.lessons.filter((l) => done.has(l.id)).length;

  const head = h('div', { class: 'mb-card' },
    h('h2', null, 'Program lessons'),
    h('p', { class: 'mb-sub' }, `${doneCount} of ${total} lessons done. Tick a lesson when you finish it — it saves to your account.`),
    h('div', { class: 'mb-bar' }, h('span', { style: `width:${total ? Math.round((doneCount / total) * 100) : 0}%` }))
  );

  if (!total) {
    mbMain.replaceChildren(head, h('div', { class: 'mb-card' }, h('p', { class: 'mb-sub' }, 'Lessons are loading…')));
    loadLessons().then(() => { if (state.view === 'lessons') viewLessons(); });
    return;
  }

  const items = [];
  let lastSection = null;
  const nextId = (state.lessons.find((l) => !done.has(l.id)) || {}).id;
  state.lessons.forEach((lesson, i) => {
    const sec = lesson.section || 'More lessons';
    if (sec !== lastSection) {
      items.push(h('h3', { class: 'mb-section-title' }, sec));
      lastSection = sec;
    }
    const checked = done.has(lesson.id);
    const cbId = `ls-${lesson.id}`;
    items.push(
      h('label', { class: 'mb-lesson' + (checked ? ' is-done' : '') + (lesson.id === nextId ? ' is-next' : ''), for: cbId },
        h('input', { type: 'checkbox', id: cbId, checked, onchange: (e) => markLesson(lesson.id, e.target.checked) }),
        h('span', { class: 'mb-lesson-num' }, String(i + 1)),
        h('span', null, lesson.title)
      )
    );
  });

  mbMain.replaceChildren(head, h('div', { class: 'mb-card' }, ...items));
}

function viewGames() {
  const head = h('div', { class: 'mb-card' },
    h('h2', null, 'All 12 games'),
    h('p', { class: 'mb-sub' }, 'Every game opens in the arcade on the home page. No download needed.')
  );
  const grid = h('div', { class: 'mb-card' },
    h('div', { class: 'mb-quick' },
      ...GAMES.map((g) =>
        h('a', { href: `/?game=${g.id}#arcade` },
          h('em', { 'aria-hidden': 'true' }, g.emoji),
          h('span', null, g.title),
          h('small', null, `${g.type} · ${g.skill}`)
        )
      )
    )
  );
  mbMain.replaceChildren(head, grid);
}

function viewAccount() {
  const u = state.user;
  const joined = u.joined ? new Date(u.joined) : null;
  const joinedText = joined && !isNaN(joined) ? joined.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
  const planText = u.planStatus === 'active'
    ? `${u.plan === 'annual' ? 'Annual' : 'Monthly'} plan — active`
    : u.planStatus === 'past'
      ? 'Free account (past member)'
      : u.planStatus === 'cancelled' ? 'Plan cancelled' : 'Free account';

  const card = h('div', { class: 'mb-card' },
    h('h2', null, 'Account'),
    h('p', { class: 'mb-sub' }, 'Your details on SenseAble Phonics.'),
    h('dl', { class: 'mb-kv' },
      h('dt', null, 'Name'), h('dd', null, u.name || '—'),
      h('dt', null, 'Email'), h('dd', null, u.email || '—'),
      h('dt', null, 'Plan'), h('dd', null, planText),
      h('dt', null, 'Member since'), h('dd', null, joinedText)
    ),
    h('div', { class: 'mb-actions' },
      h('a', { class: 'btn btn--white btn--sm', href: '/#plans' }, 'See plans'),
      h('button', { class: 'btn btn--white btn--sm', type: 'button', id: 'signOutBtn2' }, 'Sign out')
    )
  );

  const notes = h('div', { class: 'mb-card' },
    h('h2', null, 'Plans and billing'),
    h('p', { class: 'mb-sub' }, 'How to change or cancel your plan.'),
    h('p', { class: 'mb-note' },
      'To change or cancel your plan, or to update your payment details, email us at ',
      h('a', { href: 'mailto:info@senseable.com', style: 'color:var(--sky-deep)' }, 'info@senseable.com'),
      ' or use the ',
      h('a', { href: '/contact', style: 'color:var(--sky-deep)' }, 'contact page'),
      '. We will take care of it.'
    )
  );

  mbMain.replaceChildren(card, notes);
  $('#signOutBtn2')?.addEventListener('click', signOut);
}

function setView(view) {
  state.view = view;
  $$('.mb-nav button').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  if (view !== 'learn' && state.quiz && !state.quiz.done) { state.quiz = null; stopSpeech(); }
  const render = { overview: viewOverview, rewards: viewRewards, learn: viewLearn, lessons: viewLessons, games: viewGames, account: viewAccount }[view] || viewOverview;
  render();
}

async function markLesson(id, on) {
  const set = new Set(state.progress.lessons || []);
  if (on) set.add(id); else set.delete(id);
  const lessons = [...set];
  await saveProgress({ lessons });
  if (state.view === 'lessons') viewLessons();
  else if (state.view === 'learn') viewLearn();
  else if (state.view === 'overview') viewOverview();
}

async function signOut() {
  try { await api('logout', { method: 'POST' }); } catch (e) {}
  state.user = null;
  state.progress = { letters: [], lessons: [], games: {} };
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
  if (!email || !password) return showError('Enter your email (or old username) and your password.');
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
  const res = await api('signup', { method: 'POST', body: { name, email, password } });
  btn.disabled = false; btn.textContent = 'Create free account';
  if (!res.ok) return showError(res.data.error || 'Could not create the account. Please try again.');
  state.user = res.data.user;
  state.progress = { letters: [], lessons: [], games: {} };
  $('#suPass').value = '';
  await enterApp();
});

$('#signOutBtn').addEventListener('click', signOut);
$$('.mb-nav button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
window.addEventListener('hashchange', () => {
  if (!appView.hidden) {
    const v = location.hash.replace('#', '');
    if (VIEWS.includes(v) && v !== state.view) setView(v);
  }
});

// ---------- boot ----------
const resetToken = new URLSearchParams(location.search).get('reset') || '';
if (resetToken) showAuth('reset');
else refreshFromServer();
