// SenseAble Phonics — one lesson page. Reads the lesson from /api/lessons and
// the content from js/lesson-content.js. Signed-in members can mark it done.
import { $, h, confetti } from './kit.js';
import { speak, sfx, stopSpeech, unlockAudio } from './audio.js';
import { lessonContent } from './lesson-content.js';
import { LEARN_SECTIONS, sectionForLesson } from './learn-data.js';
import { programForLesson, programById } from './manual-data.js';

const GAMES = {
  asteroids: ['🚀', 'Star Letters', 'letter sounds'],
  pals: ['🧸', 'Sound Pals', 'picture clues'],
  catcher: ['🧺', 'Letter Catcher', 'letter sounds'],
  memory: ['🧠', 'Memory Match', 'letter clues'],
  builders: ['🧱', 'Block Builders', 'building words'],
  bubbles: ['🫧', 'Bubble Pop', 'letter sounds'],
  blend: ['🧩', 'Blend It', 'blending'],
  trace: ['✍️', 'Trace & Race', 'handwriting'],
  rhyme: ['🎵', 'Rhyme Time', 'rhyme'],
  safari: ['🦁', 'Sound Safari', 'first sounds'],
  breaker: ['⛏️', 'Letter Breaker', 'letters'],
  sightwords: ['🪁', 'Sight Word Flyer', 'sight words'],
  missing: ['🔤', 'Missing Letter', 'word building'],
  syllables: ['👏', 'Syllable Clap', 'syllables'],
};

const view = $('#lessonView');
const params = new URLSearchParams(location.search);
const wanted = params.get('l') || params.get('lesson') || '';

const api = async (path, opts = {}) => {
  try {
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
  } catch (e) {
    return { ok: false, status: 0, data: {} };
  }
};

const state = { lesson: null, lessons: [], user: null, progress: { letters: [], lessons: [], games: {} }, saving: false };

function messageCard(title, text, links) {
  return h('div', { class: 'mb-card prose' },
    h('h1', null, title),
    h('p', null, text),
    links ? h('div', { class: 'mb-actions' }, ...links) : null
  );
}

async function load() {
  const [ls, chk] = await Promise.all([api('lessons'), api('check')]);
  state.lessons = Array.isArray(ls.data.lessons) ? ls.data.lessons : [];
  const signedIn = chk.ok && chk.data.signedIn;
  if (signedIn) {
    const me = await api('me');
    if (me.ok && me.data.user) {
      state.user = me.data.user;
      state.progress = { letters: [], lessons: [], games: {}, ...(me.data.progress || {}) };
    }
  }
  const idText = String(wanted);
  state.lesson = state.lessons.find((l) => String(l.wpId) === idText || String(l.id) === idText)
    || state.lessons.find((l) => lessonContent(l.title)) || null;
}

function isDone() {
  return Boolean(state.lesson && (state.progress.lessons || []).includes(state.lesson.id));
}

async function setDone(on) {
  if (!state.lesson || state.saving) return;
  state.saving = true;
  unlockAudio();
  const set = new Set(state.progress.lessons || []);
  if (on) set.add(state.lesson.id); else set.delete(state.lesson.id);
  const next = { ...state.progress, lessons: [...set] };
  const res = await api('progress', { method: 'PUT', body: { progress: next } });
  if (res.ok) {
    state.progress = res.data.progress || next;
    if (on) { sfx('win'); confetti(document.body, 50); speak('Great job! Lesson done!'); }
  }
  state.saving = false;
  render();
}

function wordButton(word) {
  const clean = word.replace(/[^\p{L}\p{M}' -]/gu, '').trim();
  return h('button', {
    class: 'ls-word', type: 'button', title: `Hear “${clean}”`,
    onclick: () => { unlockAudio(); speak(clean); },
  }, word);
}

function sentenceRow(text) {
  const clean = text.replace(/[^\p{L}\p{M}' .,!?-]/gu, '').replace(/\s+/g, ' ').trim();
  return h('li', null,
    h('span', null, text),
    h('button', {
      class: 'ls-hear', type: 'button', 'aria-label': `Read the sentence out loud: ${clean}`,
      onclick: () => { unlockAudio(); speak(clean, { slow: true }); },
    }, '🔊')
  );
}

function render() {
  const lesson = state.lesson;
  if (!lesson) {
    view.replaceChildren(messageCard(
      'Lesson not found',
      'We could not find that lesson. Open your member area to see all your lessons.',
      [h('a', { class: 'btn btn--coral btn--sm', href: '/member#lessons' }, 'Go to my lessons')]
    ));
    return;
  }

  const content = lessonContent(lesson.title) || {
    rule: 'Read the words and the sentences out loud. Say each sound slowly, then say the word fast.',
    words: [],
    sentences: [],
  };
  const section = LEARN_SECTIONS.find((s) => s.id === sectionForLesson(lesson)) || null;
  const progId = programForLesson(lesson) || 'basic';
  const prog = programById(progId);
  const games = (section ? section.games : ['pals', 'blend', 'builders']).slice(0, 3);
  const done = isDone();
  const signedIn = Boolean(state.user);

  document.title = `${lesson.title} — SenseAble Phonics`;

  const head = h('div', { class: 'mb-card ls-head', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('div', { class: 'ls-top' },
      h('a', { class: 'ls-back', href: '/member#learn' }, '← My learning path'),
      h('span', { class: 'ls-chip' }, `${prog.emoji} ${prog.name}`),
      h('span', { class: 'ls-chip' }, section ? `${section.emoji} ${section.title}` : lesson.section || '')
    ),
    h('h1', null, lesson.title),
    h('div', { class: 'ls-rule' },
      h('span', { class: 'ls-rule-tag' }, '🔑 The rule'),
      h('p', null, content.rule),
      h('button', {
        class: 'ls-hear ls-rule-hear', type: 'button', 'aria-label': 'Read the rule out loud',
        onclick: () => { unlockAudio(); speak(content.rule.replace(/[^\p{L}\p{M}' .,!?-]/gu, ' ').replace(/\s+/g, ' ').trim(), { slow: true }); },
      }, '🔊 Hear it')
    )
  );

  const wordsCard = h('div', { class: 'mb-card' },
    h('h2', null, '📖 Words to read'),
    h('p', { class: 'mb-sub' }, 'Say each sound slowly. Then say the word fast. Tap a word to hear it.'),
    h('div', { class: 'ls-words' }, ...content.words.map(wordButton))
  );

  const sentencesCard = h('div', { class: 'mb-card' },
    h('h2', null, '📝 Sentences to read'),
    h('p', { class: 'mb-sub' }, 'Read each sentence out loud. Tap 🔊 to hear it slowly.'),
    h('ul', { class: 'ls-sentences' }, ...content.sentences.map(sentenceRow))
  );

  const gamesCard = h('div', { class: 'mb-card' },
    h('h2', null, '🎮 Games that match this lesson'),
    h('div', { class: 'mb-quick mb-quick--learn' },
      ...games.map((id) => {
        const meta = GAMES[id];
        if (!meta) return null;
        return h('a', { href: `/?game=${id}#arcade` },
          h('em', { 'aria-hidden': 'true' }, meta[0]),
          h('span', null, meta[1]),
          h('small', null, meta[2])
        );
      })
    )
  );

  const actions = signedIn
    ? h('div', { class: 'ls-actions' },
        h('button', {
          class: 'btn ' + (done ? 'btn--white' : 'btn--coral') + ' btn--lg',
          type: 'button', disabled: state.saving,
          onclick: () => setDone(!done),
        }, done ? '✓ Done! Tap to undo' : '✅ Mark done'),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => window.print() }, '🖨️ Print this lesson'),
        h('a', { class: 'btn btn--white btn--sm', href: '/member#lessons' }, 'All my lessons'),
        h('a', { class: 'btn btn--white btn--sm', href: '/member#learn' }, 'My learning path')
      )
    : h('div', { class: 'mb-card ls-signin' },
        h('p', null, 'Sign in to save this lesson as done. Then you can see it in your member area on every device.'),
        h('div', { class: 'mb-actions' },
          h('a', { class: 'btn btn--coral btn--sm', href: '/student' }, 'Student sign in'),
          h('a', { class: 'btn btn--white btn--sm', href: '/member' }, 'Parent or teacher sign in')
        )
      );

  if (done) {
    actions.prepend(h('p', { class: 'ls-done-note', role: 'status' }, '⭐ Great work! This lesson is marked done.'));
  }

  view.replaceChildren(head, wordsCard, sentencesCard, gamesCard, actions);
}

function go() {
  stopSpeech();
  render();
}

(async () => {
  await load();
  go();
  // Back from the games or another page: refresh progress without a full reload.
  window.addEventListener('pageshow', (e) => { if (e.persisted) { load().then(go); } });
})();
