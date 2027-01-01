// SenseAble Phonics — site controller.
// Builds the letter grid, the game filters and the game launcher.
import { $, $$, h, LETTERS, PHONICS_MARKS, store } from './kit.js';
import { sfx, stopSpeech, unlockAudio } from './audio.js';
import { resetMastery } from './learning.js';

const LOADERS = {
  asteroids: () => import('./games/asteroids.js'),
  pals: () => import('./games/pals.js'),
  catcher: () => import('./games/catcher.js'),
  memory: () => import('./games/memory.js'),
  builders: () => import('./games/builders.js'),
  bubbles: () => import('./games/bubbles.js'),
  blend: () => import('./games/blend.js'),
  trace: () => import('./games/trace.js'),
  rhyme: () => import('./games/rhyme.js'),
  safari: () => import('./games/safari.js'),
  breaker: () => import('./games/breaker.js'),
  sightwords: () => import('./games/sightwords.js'),
  missing: () => import('./games/missing.js'),
  syllables: () => import('./games/syllables.js'),
};

const TITLES = {
  asteroids: 'Star Letters',
  pals: 'Sound Pals',
  catcher: 'Letter Catcher',
  memory: 'Memory Match',
  builders: 'Block Builders',
  bubbles: 'Bubble Pop',
  blend: 'Blend It',
  trace: 'Trace & Race',
  rhyme: 'Rhyme Time',
  safari: 'Sound Safari',
  breaker: 'Letter Breaker',
  sightwords: 'Sight Word Flyer',
  missing: 'Missing Letter',
  syllables: 'Syllable Clap',
};

const modal = $('#gameModal');
const stage = $('#gameStage');
const titleEl = $('#gameTitle');
const typeEl = $('#gameType');
const closeBtn = $('#gameClose');

// ---------- Header scroll state ----------
const head = $('#siteHead');
const onScroll = () => head.classList.toggle('is-scrolled', window.scrollY > 24);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

// Unlock audio on the first tap anywhere (browsers need a gesture).
let audioUnlocked = false;
const unlock = () => {
  if (audioUnlocked) return;
  audioUnlocked = true;
  unlockAudio();
  sfx('click');
};
window.addEventListener('pointerdown', unlock, { once: true, passive: true });

// ---------- Filters ----------
const filterBar = $('#gameFilters');
if (filterBar) {
  filterBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    const filter = btn.dataset.filter;
    $$('[data-filter]', filterBar).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    $$('#gameGrid .game-card').forEach((card) => {
      card.hidden = !(filter === 'all' || card.dataset.type === filter);
    });
    sfx('click');
  });
}

// ---------- Game launcher ----------
let cleanup = null;
let openToken = 0;
let opener = null;

function closeGame() {
  if (modal.hidden) return;
  openToken++;
  stopSpeech();
  if (cleanup) {
    try { cleanup(); } catch (e) {}
    cleanup = null;
  }
  stage.innerHTML = '';
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  if (opener && document.contains(opener)) {
    try { opener.focus({ preventScroll: true }); } catch (e) {}
  }
  opener = null;
}

async function openGame(id, opts = {}) {
  const loader = LOADERS[id];
  if (!loader) return;
  opener = document.activeElement;
  const token = ++openToken;
  stage.innerHTML = '<div class="game-loading">Loading the fun…</div>';
  titleEl.textContent = opts.letter ? `Letter ${opts.letter.l} · ${TITLES[id]}` : (TITLES[id] || 'Game');
  const card = document.querySelector(`[data-game="${id}"]`);
  typeEl.textContent = card ? card.dataset.type : '2D';
  modal.hidden = false;
  document.body.classList.add('modal-open');
  stopSpeech();
  unlockAudio();
  try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
  try {
    const mod = (await loader()).default;
    if (token !== openToken) return;
    titleEl.textContent = opts.letter ? `Letter ${opts.letter.l} · ${mod.title}` : mod.title;
    typeEl.textContent = mod.type;
    stage.innerHTML = '';
    cleanup = mod.mount(stage, { opts: { ...opts, recordScore: (score, max) => saveGameScore(id, score, max) }, exit: closeGame }) || null;
  } catch (err) {
    if (token !== openToken) return;
    console.error('Game failed to load:', id, err);
    stage.innerHTML = '';
    const panel = h('div', { class: 'g-wrap' },
      h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '📡'),
        h('h3', { class: 'g-title' }, 'This game needs the internet'),
        h('p', { class: 'g-text' }, 'The 3D engine comes from a free public library. Check your connection, then try again.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: () => openGame(id, opts) }, 'Try again')
      )
    );
    stage.append(panel);
  }
}

closeBtn.addEventListener('click', closeGame);
modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeGame(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeGame(); });

// ---------- Arcade cards ----------
$('#gameGrid')?.addEventListener('click', (e) => {
  const card = e.target.closest('[data-game]');
  if (!card) return;
  openGame(card.dataset.game);
});

// Deep link from the member area: /?game=breaker&letter=M#arcade opens that game with that letter.
(function openFromQuery() {
  const q = new URLSearchParams(location.search);
  const qGame = q.get('game');
  const qLetter = (q.get('letter') || '').toUpperCase();
  if (!qGame || !LOADERS[qGame]) return;
  const letterItem = LETTERS.find((x) => x.l === qLetter) || null;
  history.replaceState(null, '', location.pathname + location.hash);
  setTimeout(() => {
    if (letterItem) markExplored(letterItem.l);
    openGame(qGame, letterItem ? { letter: letterItem } : {});
  }, 60);
})();

// ---------- Letter lab ----------
const STORE_KEY = 'sa_letters_v1';
const GAMES_KEY = 'sa_games_v1';
const explored = new Set(Array.isArray(store.get(STORE_KEY, [])) ? store.get(STORE_KEY, []) : []);
const letterGrid = $('#letterGrid');
const labCount = $('#labCount');
const labBar = $('#labBar');
const labReset = $('#labReset');

function updateLabProgress() {
  const n = explored.size;
  if (labCount) labCount.textContent = `${n} of ${LETTERS.length}`;
  if (labBar) {
    labBar.setAttribute('aria-valuenow', String(n));
    const fill = labBar.firstElementChild;
    if (fill) fill.style.width = `${Math.round((n / LETTERS.length) * 100)}%`;
  }
  if (labReset) labReset.hidden = n === 0;
}

function markExplored(letter) {
  if (explored.has(letter)) return;
  explored.add(letter);
  store.set(STORE_KEY, [...explored]);
  syncLettersSoon();
  const tile = letterGrid?.querySelector(`[data-letter="${letter}"]`);
  if (tile && !tile.classList.contains('is-done')) {
    tile.classList.add('is-done');
    tile.append(h('span', { class: 'lt-done', 'aria-hidden': 'true' }, '✓'));
  }
  updateLabProgress();
}

function renderLetters() {
  if (!letterGrid) return;
  letterGrid.innerHTML = '';
  LETTERS.forEach((item) => {
    const done = explored.has(item.l);
    const tile = h('button', {
      class: 'letter-tile' + (done ? ' is-done' : ''),
      type: 'button',
      dataset: { letter: item.l },
      'aria-label': `${item.l} ${item.cue} ${item.word} /${item.sound}/${done ? ' ✓' : ''}. Opens Sound Pals.`,
      style: { '--lc': item.color },
      onclick: () => {
        sfx('click');
        markExplored(item.l);
        openGame('pals', { letter: item });
      },
    },
      h('span', { class: 'lt-char' }, item.l),
      h('span', { class: 'lt-cue', 'aria-hidden': 'true' }, item.cue),
      h('span', { class: 'lt-word' }, item.word),
      h('span', { class: 'lt-sound' }, `/${item.sound}/`),
      done ? h('span', { class: 'lt-done', 'aria-hidden': 'true' }, '✓') : null
    );
    letterGrid.append(tile);
  });
  updateLabProgress();
}

// SenseAble sound symbols: short and long vowels, soft c and soft g.
function renderSoundBoard() {
  const host = $('#soundBoard');
  if (!host) return;
  host.innerHTML = '';
  PHONICS_MARKS.forEach((group) => {
    if (group.board) {
      host.append(
        h('div', { class: 'sound-card sound-card--board', style: { '--tint': group.title === 'Short vowels' ? '#DFF8EC' : '#FFF3D6' } },
          h('div', { class: 'sound-board-title' }, group.title),
          h('div', { class: 'sound-board-grid' },
            ...group.items.map((it) =>
              h('span', { class: 'sound-mark', title: it.word },
                h('b', null, it.mark),
                h('small', null, it.word)
              )
            )
          )
        )
      );
    } else {
      host.append(
        h('div', { class: 'sound-card sound-card--soft', style: { '--tint': group.title === 'Soft c' ? '#EAF5FF' : '#FFE8F2' } },
          h('span', { class: 'sound-soft-cue', 'aria-hidden': 'true' }, group.cue),
          h('div', null,
            h('small', { class: 'sound-soft-label' }, group.title),
            h('b', { class: 'sound-soft-mark' }, group.mark),
            h('span', { class: 'sound-soft-word' }, `like ${group.word}`)
          )
        )
      );
    }
  });
}

renderSoundBoard();

if (labReset) {
  labReset.addEventListener('click', () => {
    explored.clear();
    store.set(STORE_KEY, []);
    resetMastery();
    renderLetters();
    sfx('click');
  });
}

renderLetters();

// ---------- Member sync (best-effort, only when signed in) ----------
let syncTimer = null;
// Ask /api/check first, so a signed-out visit logs no failed request.
async function getMeIfSignedIn() {
  try {
    const c = await fetch('/api/check', { credentials: 'same-origin', cache: 'no-store' });
    if (!c.ok) return null;
    const s = await c.json();
    if (!s || !s.signedIn) return null;
    const me = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!me.ok) return null;
    return await me.json();
  } catch (e) {
    return null;
  }
}
async function syncLetters() {
  try {
    const data = await getMeIfSignedIn();
    if (!data) return;
    const prog = data.progress || {};
    const remote = Array.isArray(prog.letters) ? prog.letters : [];
    const merged = [...new Set([...remote, ...explored])].filter((l) => LETTERS.some((x) => x.l === l));
    if (merged.length === remote.length) return;
    await fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ progress: { letters: [], lessons: [], games: {}, ...prog, letters: merged } }),
    });
  } catch (e) { /* offline or signed out: local progress still works */ }
}
function syncLettersSoon() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncLetters, 600);
}

(async function pullFromAccount() {
  try {
    const data = await getMeIfSignedIn();
    if (!data) return;
    const remote = Array.isArray(data.progress && data.progress.letters) ? data.progress.letters : [];
    let changed = false;
    remote.forEach((l) => {
      if (LETTERS.some((x) => x.l === l) && !explored.has(l)) { explored.add(l); changed = true; }
    });
    if (changed) {
      store.set(STORE_KEY, [...explored]);
      renderLetters();
    }
    // Bring this device's best game scores into the account too.
    const localGames = store.get(GAMES_KEY, {});
    if (localGames && typeof localGames === 'object') {
      const remoteGames = (data.progress && data.progress.games) || {};
      const merged = { ...remoteGames };
      let gamesChanged = false;
      for (const [id, row] of Object.entries(localGames)) {
        const lb = Number(row && row.best) || 0;
        const lp = Number(row && row.plays) || 0;
        if (lb <= 0) continue;
        const old = merged[id] || {};
        const next = { ...old, best: Math.max(Number(old.best) || 0, lb), plays: Math.max(Number(old.plays) || 0, lp) };
        if (next.best !== old.best || next.plays !== old.plays) { merged[id] = next; gamesChanged = true; }
      }
      if (gamesChanged) {
        await fetch('/api/progress', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ progress: { letters: [], lessons: [], games: {}, ...(data.progress || {}), games: merged } }),
        });
      }
    }
    syncLetters();
  } catch (e) { /* signed out */ }
})();

// ---------- Plan buttons note (payments on vs. waitlist) ----------
(async function planNote() {
  const el = $('#planWait');
  if (!el) return;
  try {
    const res = await fetch('/api/billing', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.payments) {
      el.textContent = 'Secure card payment by Stripe. Cancel any time. 30-day money-back promise.';
      el.style.background = '#DFF8EC';
      el.style.color = '#0E7A4C';
    }
  } catch (e) { /* keep the waitlist note */ }
})();

// ---------- Game scores: saved on this device, and to the member account when signed in ----------
async function saveGameScore(id, score, max) {
  const s = Math.round(Number(score));
  if (!id || !Number.isFinite(s) || s < 0) return;
  const local = store.get(GAMES_KEY, {});
  const mine = (local && typeof local === 'object' && local[id]) || {};
  local[id] = { best: Math.max(Number(mine.best) || 0, s), plays: (Number(mine.plays) || 0) + 1 };
  store.set(GAMES_KEY, local);
  try {
    const data = await getMeIfSignedIn();
    if (!data) return;
    const prog = data.progress || {};
    const games = { ...(prog.games || {}) };
    const old = games[id] || {};
    const entry = { ...old, best: Math.max(Number(old.best) || 0, s), plays: (Number(old.plays) || 0) + 1 };
    if (Number(max) > 0) entry.max = Number(max);
    games[id] = entry;
    await fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ progress: { letters: [], lessons: [], games: {}, ...prog, games } }),
    });
  } catch (e) { /* offline or signed out: the local best still counts */ }
}

// Expose for quick testing in the console.
window.__senseable = { openGame, closeGame };
