// SenseAble Manual — interactive guide for 3 programs × 3 roles.
// Builds the role/level tabs, the guide content, the 9-stamp passport,
// the "explore all" grid and the placement guide. No account is needed.
import { h, pick, confetti, store, LETTERS, SYMBOL_CARDS, symbolUrl } from './kit.js';
import { PROGRAMS, MANUAL_ROLES, programById, LESSON_ROUTINE, placementGuide, PLACEMENT_GUIDE_HINT } from './manual-data.js';
import { speak, stopSpeech, sfx, unlockAudio } from './audio.js';

const PASS_KEY = 'sa_manual_passport_v1';
const ROLES = Object.fromEntries(MANUAL_ROLES.map((r) => [r.id, r]));
const PROGRAMS_BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));
const ALL_IDS = MANUAL_ROLES.flatMap((r) => PROGRAMS.map((p) => `${r.id}-${p.id}`));

const GAME_META = {
  asteroids: ['🚀', 'Star Letters'],
  pals: ['🧸', 'Sound Pals'],
  catcher: ['🧺', 'Letter Catcher'],
  memory: ['🧠', 'Memory Match'],
  builders: ['🧱', 'Block Builders'],
  bubbles: ['🫧', 'Bubble Pop'],
  blend: ['🧩', 'Blend It'],
  trace: ['✍️', 'Trace & Race'],
  rhyme: ['🎵', 'Rhyme Time'],
  safari: ['🦁', 'Sound Safari'],
  breaker: ['⛏️', 'Letter Breaker'],
  sightwords: ['🪁', 'Sight Word Flyer'],
  missing: ['🔤', 'Missing Letter'],
  syllables: ['👏', 'Syllable Clap'],
};

// SenseAble symbols: the real picture clues from the alphabet chart.
const WORD_SYMBOL = Object.fromEntries(LETTERS.map((item) => [item.word, item]));

function readPassport() {
  const saved = store.get(PASS_KEY, []);
  if (!Array.isArray(saved)) return new Set();
  return new Set(saved.filter((id) => ALL_IDS.includes(id)));
}

function parseHash() {
  const m = /^#(student|teacher|parent)-(basic|mid|advanced)$/.exec(location.hash || '');
  return m ? { role: m[1], level: m[2] } : null;
}

let passport = readPassport();
let state = parseHash() || { role: 'student', level: 'basic' };
let idea = null;

const controls = document.getElementById('manControls');
const panelHost = document.getElementById('manualPanel');
const passportHost = document.getElementById('manPassport');
const exploreHost = document.getElementById('manExplore');
const placementHost = document.getElementById('placement');
const liveEl = document.getElementById('manLive');
if (!controls || !panelHost || !passportHost || !exploreHost || !placementHost) {
  throw new Error('Manual containers are missing');
}
let roleButtons = [];
let levelButtons = [];

function announce(text) {
  if (liveEl) liveEl.textContent = text;
}

function focusPanel() {
  const title = panelHost.querySelector('.man-panel h2');
  if (title) title.focus({ preventScroll: true });
}

const stampId = () => `${state.role}-${state.level}`;
const stamped = () => passport.has(stampId());

// Make any classroom notation safe for the read-aloud route.
// The route allows letters, numbers and basic punctuation only.
const SPOKEN_MARKS = { 'ă': 'aah', 'ĕ': 'eh', 'ĭ': 'ih', 'ŏ': 'awe', 'ŭ': 'uh', 'ā': 'ay', 'ē': 'ee', 'ī': 'eye', 'ō': 'oh', 'ū': 'you' };
function speakable(text) {
  return String(text)
    .replace(/[ăĕĭŏŭāēīōū]/g, (c) => SPOKEN_MARKS[c] || c)
    .replace(/→/g, ', ')
    .replace(/[—–]/g, ', ')
    .replace(/\//g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function say(text) {
  unlockAudio();
  speak(speakable(text));
}

function playClick() {
  unlockAudio();
  sfx('click');
}

function setGuide(role, level, opts = {}) {
  if (!ROLES[role] || !PROGRAMS_BY_ID[level]) return;
  const changed = state.role !== role || state.level !== level;
  state = { role, level };
  if (changed) {
    idea = null;
    stopSpeech();
  }
  if (!opts.fromHash) {
    const hash = `#${role}-${level}`;
    if (location.hash !== hash) {
      try { history.replaceState(null, '', hash); } catch (e) { location.hash = hash; }
    }
  }
  render();
  announce(`Now showing ${ROLES[role].name} guide for ${PROGRAMS_BY_ID[level].name}.`);
  if (opts.focusPanel) focusPanel();
  if (opts.scroll) {
    const target = document.getElementById('guides');
    if (target) target.scrollIntoView({ block: 'start' });
  }
}

// ---------- Controls ----------
// Built once so keyboard focus stays on the tab a user clicks or presses.
function buildControls() {
  roleButtons = MANUAL_ROLES.map((r) => h('button', {
    class: 'man-tab man-tab--role',
    type: 'button',
    'aria-pressed': String(state.role === r.id),
    onclick: () => { playClick(); setGuide(r.id, state.level); },
  }, `${r.emoji} ${r.name}`));
  levelButtons = PROGRAMS.map((p) => h('button', {
    class: 'man-tab man-tab--level',
    type: 'button',
    'aria-pressed': String(state.level === p.id),
    style: `--tint:${p.tint};--ink-c:${p.ink}`,
    onclick: () => { playClick(); setGuide(state.role, p.id); },
  }, `${p.emoji} ${p.short}`));
  controls.replaceChildren(h('div', { class: 'man-controls no-print' },
    h('div', { class: 'man-picker' },
      h('span', { class: 'man-picker-label' }, 'I am a…'),
      h('div', { class: 'man-tabs', id: 'roleTabs', role: 'group', 'aria-label': 'Choose your role' }, ...roleButtons)
    ),
    h('div', { class: 'man-picker' },
      h('span', { class: 'man-picker-label' }, 'My level is…'),
      h('div', { class: 'man-tabs', id: 'levelTabs', role: 'group', 'aria-label': 'Choose a program' }, ...levelButtons)
    )
  ));
}

function updateControls() {
  MANUAL_ROLES.forEach((r, i) => { if (roleButtons[i]) roleButtons[i].setAttribute('aria-pressed', String(state.role === r.id)); });
  PROGRAMS.forEach((p, i) => { if (levelButtons[i]) levelButtons[i].setAttribute('aria-pressed', String(state.level === p.id)); });
}

// ---------- Shared pieces ----------
function wordSymbol(word) {
  const item = WORD_SYMBOL[word];
  if (!item) return null;
  return h('img', {
    class: 'man-word-sym',
    src: item.symbol,
    alt: '', width: 38, height: 38, loading: 'lazy',
  });
}

function wordNote(who) {
  if (state.level === 'basic') {
    return who === 'parent'
      ? 'Tap a word to hear it. Ask your child to say it back and point to the SenseAble symbol.'
      : 'Tap each word to hear it. Each picture is a SenseAble symbol from the alphabet chart.';
  }
  return who === 'parent'
    ? 'Tap a word to hear it. Ask your child to say it back.'
    : 'Tap each word to hear it. Then say it with the voice.';
}

function wordChips(words) {
  return h('div', { class: 'man-words' },
    ...words.map((word) => {
      const sym = wordSymbol(word);
      return h('button', {
        class: 'man-word' + (sym ? '' : ' man-word--plain'),
        type: 'button',
        'aria-label': `Hear the word ${word}`,
        onclick: () => { playClick(); say(word); },
      },
        sym,
        h('span', null, word),
        h('span', { class: 'man-word-say', 'aria-hidden': 'true' }, '🔊')
      );
    })
  );
}

function gameLinks(games) {
  return h('div', { class: 'man-games' },
    ...games.map((g) => {
      const meta = GAME_META[g.id] || ['🎮', g.id];
      return h('a', { class: 'man-game', href: `/?game=${g.id}#arcade` },
        h('span', { class: 'man-game-emoji', 'aria-hidden': 'true' }, meta[0]),
        h('span', { class: 'man-game-copy' },
          h('b', null, meta[1]),
          h('small', null, g.how)
        ),
        h('span', { class: 'man-game-go', 'aria-hidden': 'true' }, '▶')
      );
    })
  );
}

function checkList(items) {
  return h('ul', { class: 'man-list man-list--check' }, ...items.map((m) => h('li', null, m)));
}

function bulletList(items) {
  return h('ul', { class: 'man-list' }, ...items.map((m) => h('li', null, m)));
}

function stepsList(steps) {
  return h('ol', { class: 'man-steps' }, ...steps.map((s) => h('li', null, s)));
}

function card(title, ...kids) {
  return h('section', { class: 'man-card' }, title ? h('h3', null, title) : null, ...kids);
}

function quickBar(program) {
  const roleIdeas = (program.quick && program.quick[state.role]) || [];
  const output = h('span', { class: 'man-idea', 'aria-live': 'polite' }, idea || 'Press the dice for a quick 5-minute idea.');
  const btn = h('button', {
    class: 'btn btn--sun btn--sm man-idea-btn',
    type: 'button',
    onclick: () => {
      if (!roleIdeas.length) return;
      playClick();
      let next = pick(roleIdeas);
      if (roleIdeas.length > 1 && next === idea) next = roleIdeas[(roleIdeas.indexOf(next) + 1) % roleIdeas.length];
      idea = next;
      output.textContent = idea;
      sfx('pop');
    },
  }, '🎲 Give me a 5-minute idea');
  return h('div', { class: 'man-quick no-print' }, btn, output);
}

function stampButton() {
  if (stamped()) {
    return h('span', { class: 'man-stamped' }, '⭐ Stamped in your passport');
  }
  return h('button', {
    class: 'btn btn--coral btn--sm',
    type: 'button',
    onclick: () => {
      const id = stampId();
      if (passport.has(id)) return;
      passport.add(id);
      store.set(PASS_KEY, Array.from(passport));
      unlockAudio();
      sfx('win');
      confetti(document.body, passport.size === 9 ? 150 : 80);
      const count = passport.size;
      render();
      announce(count === 9 ? 'Stamp added. You filled the whole passport!' : `Stamp added. ${count} of ${ALL_IDS.length} stamps.`);
      focusPanel();
    },
  }, '⭐ Stamp this guide');
}

function actions(...extra) {
  return h('div', { class: 'man-actions no-print' },
    ...extra,
    h('button', {
      class: 'btn btn--white btn--sm',
      type: 'button',
      onclick: () => { stopSpeech(); window.print(); },
    }, '🖨️ Print this guide'),
    stampButton()
  );
}

// ---------- Student view ----------
function studentBody(p) {
  const s = p.student;
  return [
    h('div', { class: 'man-grid' },
      h('section', { class: 'man-card man-mission' },
        h('h3', null, '🎯 Your mission'),
        h('p', { class: 'man-mission-text' }, s.mission)
      ),
      card('✅ Do this', stepsList(s.steps)),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🔊 Tap a word to hear it'),
        h('p', { class: 'man-note' }, wordNote('student')),
        wordChips(s.words)
      ),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🎮 Games to play'),
        gameLinks(p.games)
      ),
      h('section', { class: 'man-card man-cheer' },
        h('h3', null, '🌟 Cheer'),
        h('p', null, s.cheer)
      ),
      h('section', { class: 'man-card man-fact' },
        h('h3', null, '💡 Fun fact'),
        h('p', null, s.funFact)
      )
    ),
    actions(
      h('a', { class: 'btn btn--white btn--sm', href: '/learn' }, 'Open my learning path'),
      h('a', { class: 'btn btn--white btn--sm', href: '/#letters' }, 'Tap letters in the Letter Lab')
    ),
  ];
}

// ---------- Teacher view ----------
function teacherBody(p) {
  const scripts = h('ul', { class: 'man-scripts' },
    ...p.script.map((s) => h('li', { class: 'man-script' },
      h('div', { class: 'man-script-head' },
        h('span', null, `“${s.say}”`),
        h('button', {
          class: 'man-hear no-print',
          type: 'button',
          'aria-label': `Hear the line: ${s.say}`,
          onclick: () => { playClick(); say(s.sayText || s.say); },
        }, '🔊 Hear it')
      ),
      h('small', null, s.tip)
    ))
  );
  return [
    h('div', { class: 'man-grid' },
      card('👥 Who it fits', bulletList(p.whoFor)),
      card('🎯 What children learn', bulletList(p.outcomes)),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🗺️ Scope and sequence'),
        h('div', { class: 'man-units' },
          ...p.units.map((u) => h('div', { class: 'man-unit' },
            h('b', null, u.name),
            h('p', null, u.detail)
          ))
        ),
        h('p', { class: 'man-note' }, 'Lesson titles for every unit are in the ', h('a', { href: `/teacher#manual-${p.id}` }, 'full written plan'), '.')
      ),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🗣️ Teacher says'),
        h('p', { class: 'man-note' }, 'Tap “Hear it” to listen to the line in a clear voice.'),
        scripts
      ),
      h('section', { class: 'man-card' },
        h('h3', null, '🎮 Practice with these games'),
        gameLinks(p.games)
      ),
      card('⭐ Move on when the child can', checkList(p.mastery)),
      card('🤝 Support for struggling readers', bulletList(p.support)),
      h('section', { class: 'man-card' },
        h('h3', null, '🏡 Home practice'),
        h('p', { class: 'man-home' }, p.home)
      ),
      h('section', { class: 'man-card man-card--wide' },
        h('details', { class: 'man-routine no-print' },
          h('summary', null, '⏱️ See the 20-minute lesson routine'),
          h('div', { class: 'man-routine-list' },
            ...LESSON_ROUTINE.map((r) => h('div', { class: 'man-routine-step' },
              h('span', { class: 'man-routine-time' }, r.time),
              h('div', null, h('b', null, r.step), h('p', null, r.what))
            ))
          )
        ),
        h('p', { class: 'man-note man-routine-print' }, 'Use the 20-minute lesson routine: warm-up, teach, blend and build, practice with a game, check and praise, home link. Read the full routine on the teacher page.')
      )
    ),
    actions(
      h('a', { class: 'btn btn--white btn--sm', href: `/teacher#manual-${p.id}` }, 'Full written plan'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, '🖨️ Print the alphabet chart'),
      h('a', { class: 'btn btn--white btn--sm', href: '/teacher-tools' }, 'Open teacher tools')
    ),
  ];
}

// ---------- Parent view ----------
function parentBody(p) {
  const par = p.parent;
  return [
    h('div', { class: 'man-grid' },
      card('🏡 5-minute home plan', stepsList(par.steps)),
      h('section', { class: 'man-card man-mission' },
        h('h3', null, '💬 Say this at home'),
        h('p', null, p.home)
      ),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🔊 Words to practice together'),
        h('p', { class: 'man-note' }, wordNote('parent')),
        wordChips(p.student.words)
      ),
      card('💡 Tips that help', bulletList(par.tips)),
      card('👀 Watch for', checkList(par.watch)),
      h('section', { class: 'man-card man-card--wide' },
        h('h3', null, '🎮 Games to play together'),
        gameLinks(p.games)
      )
    ),
    actions(
      h('a', { class: 'btn btn--white btn--sm', href: `/manual#student-${p.id}` }, 'See the student guide'),
      h('a', { class: 'btn btn--white btn--sm', href: '/assets/img/senseable-alphabet-chart-1072.webp', target: '_blank', rel: 'noopener' }, '🖨️ Print the alphabet chart'),
      h('a', { class: 'btn btn--white btn--sm', href: '/parent' }, 'Parent page')
    ),
  ];
}

// ---------- Main panel ----------
function renderPanel() {
  const p = programById(state.level);
  const role = ROLES[state.role] || ROLES.student;
  const body = state.role === 'teacher' ? teacherBody(p) : state.role === 'parent' ? parentBody(p) : studentBody(p);
  const panel = h('section', {
    class: 'man-panel',
    style: `--tint:${p.tint};--ink-c:${p.ink};--accent:${p.accent}`,
    'aria-label': `${role.name} guide for ${p.name}`,
  },
    h('div', { class: 'man-print-title' }, `SenseAble Manual · ${role.name} · ${p.name}`),
    h('header', { class: 'man-panel-head' },
      h('span', { class: 'man-panel-emoji', 'aria-hidden': 'true' }, p.emoji),
      h('div', { class: 'man-panel-title' },
        h('span', { class: 'prog-step' }, `${p.step} · ${p.ages} · ${p.weeks}`),
        h('h2', { tabindex: '-1' }, `${p.name}: ${role.name} guide`),
        h('p', { class: 'prog-tag' }, `${role.emoji} ${role.tagline} · ${p.tagline}`)
      )
    ),
    quickBar(p),
    ...body
  );
  panelHost.replaceChildren(panel);
}

// ---------- Passport ----------
function renderPassport() {
  const count = passport.size;
  const cells = [];
  MANUAL_ROLES.forEach((role) => {
    PROGRAMS.forEach((p) => {
      const id = `${role.id}-${p.id}`;
      const done = passport.has(id);
      cells.push(h('button', {
        class: `man-stamp${done ? ' is-stamped' : ''}${stampId() === id ? ' is-current' : ''}`,
        type: 'button',
        style: `--tint:${p.tint};--ink-c:${p.ink}`,
        'aria-label': `Open ${role.name} ${p.short} guide${done ? ', stamped' : ''}`,
        onclick: () => { playClick(); setGuide(role.id, p.id, { scroll: true, focusPanel: true }); },
      },
        h('span', { class: 'man-stamp-ico', 'aria-hidden': 'true' }, done ? '⭐' : p.emoji),
        h('b', null, p.short),
        h('small', null, `${role.emoji} ${role.name}`)
      ));
    });
  });
  const allDone = count === ALL_IDS.length;
  passportHost.replaceChildren(h('section', { class: 'man-passport no-print', 'aria-label': 'My manual passport' },
    h('div', { class: 'man-passport-head' },
      h('div', null,
        h('h2', null, '🛂 My manual passport'),
        h('p', { class: 'man-passport-note' }, 'Stamp each guide you finish. Your stamps stay on this device. Tap a stamp to open that guide.')
      ),
      h('span', { class: 'man-passport-count' }, `${count} / ${ALL_IDS.length} stamps`)
    ),
    h('div', { class: 'man-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(ALL_IDS.length), 'aria-valuenow': String(count), 'aria-label': 'Passport stamps' },
      h('span', { style: `width:${Math.round((count / ALL_IDS.length) * 100)}%` })
    ),
    h('div', { class: 'man-passport-grid' }, ...cells),
    allDone ? h('p', { class: 'man-passport-done' }, '🎉 You filled the whole passport! You are a SenseAble Manual star.') : null
  ));
}

// ---------- Explore all 9 guides ----------
function renderExplore() {
  const cards = [];
  MANUAL_ROLES.forEach((role) => {
    PROGRAMS.forEach((p) => {
      const active = state.role === role.id && state.level === p.id;
      cards.push(h('button', {
        class: `man-explore-card${active ? ' is-current' : ''}`,
        type: 'button',
        style: `--tint:${p.tint};--ink-c:${p.ink};--accent:${p.accent}`,
        'aria-current': active ? 'true' : null,
        onclick: () => { playClick(); setGuide(role.id, p.id, { scroll: true, focusPanel: true }); },
      },
        h('span', { class: 'man-explore-emoji', 'aria-hidden': 'true' }, `${role.emoji} ${p.emoji}`),
        h('b', null, `${role.name} · ${p.short}`),
        h('small', null, p.tagline),
        h('span', { class: 'man-explore-go' }, active ? 'You are here' : 'Open guide →')
      ));
    });
  });
  exploreHost.replaceChildren(h('section', { class: 'man-explore no-print', 'aria-label': 'All nine guides' },
    h('div', { class: 'sec-head sec-head--left' },
      h('span', { class: 'kicker kicker--teal' }, 'All nine guides'),
      h('h2', null, 'Pick any guide. Switch any time.'),
      h('p', { class: 'sec-lead' }, 'Every guide is short enough to read in two minutes. Great for a quick reminder before a lesson or at the kitchen table.')
    ),
    h('div', { class: 'man-explore-grid' }, ...cards)
  ));
}

// ---------- Placement guide ----------
function renderPlacement() {
  const rows = placementGuide([]);
  const hints = PLACEMENT_GUIDE_HINT;
  const badge = { basic: 'prog-badge--basic', mid: 'prog-badge--mid', advanced: 'prog-badge--adv' };
  placementHost.replaceChildren(h('section', { class: 'manual-block man-place-card', 'aria-labelledby': 'placementTitle' },
    h('h2', { class: 'manual-h3', id: 'placementTitle' }, '🧭 Where should we start?'),
    h('p', { class: 'manual-lead' }, 'Ask these questions about one child. Use the first row that fits. When in doubt, start one step earlier and move fast through what the child already knows.'),
    h('div', { class: 'manual-table-wrap' },
      h('table', { class: 'manual-table' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'What the child can do'), h('th', { scope: 'col' }, 'Start here'))),
        h('tbody', null, ...rows.map((r, i) => {
          const p = programById(r.place);
          const hint = hints[i] ? hints[i][1] : r.text;
          const parts = hint.split('·');
          const raw = parts.length > 1 ? parts.slice(1).join('·').trim() : hint;
          const detail = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
          return h('tr', null,
            h('td', null, r.test),
            h('td', null,
              h('span', { class: `prog-badge ${badge[r.place] || ''}` }, `${p.emoji} ${p.short}`),
              ' ',
              detail || r.text
            )
          );
        }))
      )
    ),
    h('p', { class: 'man-place-note' }, 'Want the full placement checklist with lesson names? Open the ', h('a', { href: '/teacher#placement' }, 'teacher placement guide'), '.')
  ));
}

// ---------- The SenseAble symbols ----------
function renderSymbols() {
  const host = document.getElementById('manSymbols');
  if (!host) return;
  const letterButtons = LETTERS.map((item) => {
    return h('button', {
      class: 'man-sym',
      type: 'button',
      'aria-label': `Hear ${item.l}, ${item.word}`,
      onclick: () => { playClick(); say(`${item.l} is for ${item.word}. ${item.l} says ${item.say}.`); },
    },
      h('img', { src: item.symbol, alt: '', width: 64, height: 64, loading: 'lazy' }),
      h('span', { class: 'man-sym-copy' }, h('b', null, item.l), h('small', null, item.word))
    );
  });
  const extraButtons = SYMBOL_CARDS.filter((card) => card.id !== 'consonants').map((card) => h('button', {
    class: 'man-sym man-sym--extra',
    type: 'button',
    'aria-label': `Hear ${card.title}, ${card.note}`,
    onclick: () => { playClick(); say(card.say); },
  },
    h('img', { src: symbolUrl(card.id), alt: '', width: 64, height: 56, loading: 'lazy' }),
    h('span', { class: 'man-sym-copy' }, h('b', null, card.title), h('small', null, card.note))
  ));
  host.replaceChildren(h('section', { class: 'man-symbols no-print', 'aria-labelledby': 'manSymbolsTitle' },
    h('div', { class: 'man-symbols-head' },
      h('span', { class: 'kicker kicker--teal' }, 'The SenseAble symbols'),
      h('h2', { id: 'manSymbolsTitle' }, 'Every picture clue is a SenseAble symbol'),
      h('p', null, 'These are the picture clues from the SenseAble Alphabet Chart, used by Jeanne Northup for more than 50 years. Tap any symbol to hear its clue word and sound.')
    ),
    h('div', { class: 'man-sym-grid' }, ...letterButtons),
    h('div', { class: 'man-sym-extras' }, ...extraButtons)
  ));
}

function render() {
  updateControls();
  renderPanel();
  renderPassport();
  renderExplore();
}

buildControls();
renderPlacement();
renderSymbols();
render();

window.addEventListener('hashchange', () => {
  const parsed = parseHash();
  if (parsed && (parsed.role !== state.role || parsed.level !== state.level)) {
    setGuide(parsed.role, parsed.level, { fromHash: true });
  }
});
