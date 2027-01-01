// SenseAble Phonics — one lesson page. Reads the lesson from /api/lessons and
// the content from js/lesson-content.js. Signed-in members can mark it done.
import { $, h, confetti, shuffle } from './kit.js';
import { speak, sfx, stopSpeech, unlockAudio } from './audio.js';
import { lessonContent } from './lesson-content.js';
import { sightLesson } from './sight-data.js';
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

const state = { lesson: null, lessons: [], user: null, progress: { letters: [], lessons: [], games: {} }, saving: false, practice: null };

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
  const sl = sightLesson(idText);
  if (sl) {
    state.lesson = { id: sl.id, wpId: sl.id, title: sl.title, section: 'Sight Words', sight: sl };
  } else {
    state.lesson = state.lessons.find((l) => String(l.wpId) === idText || String(l.id) === idText)
      || state.lessons.find((l) => lessonContent(l.title)) || null;
  }
}

function cleanWord(word) {
  return String(word || '').replace(/[^\p{L}\p{M}' -]/gu, '').replace(/\s+/g, ' ').trim();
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
  const clean = cleanWord(word);
  return h('button', {
    class: 'ls-word', type: 'button', title: `Hear “${clean}”`,
    onclick: () => { unlockAudio(); speak(clean); },
  }, word);
}

function sentenceRow(text) {
  const clean = cleanWord(text) + '.';
  return h('li', null,
    h('span', null, text),
    h('button', {
      class: 'ls-hear', type: 'button', 'aria-label': `Read the sentence out loud: ${clean}`,
      onclick: () => { unlockAudio(); speak(clean, { slow: true }); },
    }, '🔊')
  );
}

// ---------- Practice: listen and tap the word you hear ----------
function currentPractice() {
  const p = state.practice;
  return p && !p.done ? p.qs[p.idx] : null;
}

function announcePractice() {
  const q = currentPractice();
  if (q) speak(q.clean, { rate: 0.82 });
}

function startPractice(content) {
  const items = [];
  const seen = new Set();
  for (const w of content.words || []) {
    const clean = cleanWord(w);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    items.push({ display: w, clean });
  }
  if (items.length < 3) { state.practice = null; render(); return; }
  const targets = shuffle(items).slice(0, Math.min(4, items.length));
  const qs = targets.map((target) => {
    const others = shuffle(items.filter((x) => x.clean !== target.clean)).slice(0, 2);
    return { target, options: shuffle([target, ...others]) };
  });
  state.practice = { qs, idx: 0, score: 0, picked: null, done: false };
  unlockAudio();
  sfx('click');
  render();
  announcePractice();
}

function answerPractice(i) {
  const p = state.practice;
  const q = currentPractice();
  if (!p || !q || p.picked !== null) return;
  unlockAudio();
  p.picked = i;
  if (q.options[i].clean === q.target.clean) {
    p.score += 1;
    sfx('correct');
    speak('Yes! ' + q.target.clean);
  } else {
    sfx('wrong');
    speak('Almost. The word is ' + q.target.clean);
  }
  render();
}

function nextPractice() {
  const p = state.practice;
  if (!p) return;
  if (p.idx + 1 >= p.qs.length) {
    p.done = true;
    sfx('win');
    if (p.score === p.qs.length) confetti(document.body, 60);
    speak(p.score === p.qs.length ? 'Perfect! You found every word!' : 'Nice work! You found ' + p.score + ' words.');
    render();
  } else {
    p.idx += 1;
    p.picked = null;
    sfx('click');
    render();
    announcePractice();
  }
}

function practiceCard(content) {
  const p = state.practice;
  const head = h('h2', null, '🎯 Practice');
  const intro = h('p', { class: 'mb-sub' }, 'Listen to the word, then tap the word you hear. Four quick turns. No clock, no losing.');

  if (!p) {
    return h('div', { class: 'mb-card ls-practice' },
      head, intro,
      h('div', { class: 'mb-actions' },
        h('button', {
          class: 'btn btn--coral btn--sm', type: 'button',
          onclick: () => startPractice(content),
        }, '▶ Start practice')
      )
    );
  }

  if (p.done) {
    const perfect = p.score === p.qs.length;
    return h('div', { class: 'mb-card ls-practice is-done' },
      head,
      h('p', { class: 'ls-practice-score' }, `${perfect ? '🌟' : '⭐'} You found ${p.score} of ${p.qs.length} words.`),
      h('div', { class: 'mb-actions' },
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => startPractice(content) }, '🔁 Play again')
      )
    );
  }

  const q = currentPractice();
  const picked = p.picked;
  const rightIdx = q.options.findIndex((o) => o.clean === q.target.clean);
  const opts = q.options.map((opt, i) => {
    let cls = 'ls-opt';
    if (picked !== null) {
      if (i === rightIdx) cls += ' is-right';
      else if (i === picked) cls += ' is-wrong';
    }
    return h('button', {
      class: cls, type: 'button', disabled: picked !== null,
      onclick: () => answerPractice(i),
    }, opt.display);
  });

  return h('div', { class: 'mb-card ls-practice' },
    head,
    h('div', { class: 'ls-practice-top' },
      h('span', { class: 'ls-practice-count' }, `Word ${p.idx + 1} of ${p.qs.length}`),
      h('span', { class: 'ls-practice-score' }, `⭐ ${p.score}`)
    ),
    h('p', { class: 'ls-practice-q' }, picked === null ? 'Which word do you hear?' : (picked === rightIdx ? '🎉 Yes! That is right.' : `💛 Almost! The word is “${q.target.clean}”.`)),
    h('div', { class: 'ls-practice-hear' },
      h('button', {
        class: 'ls-hear ls-hear--big', type: 'button',
        onclick: () => { unlockAudio(); announcePractice(); },
      }, '🔊 Hear it again')
    ),
    h('div', { class: 'ls-opts' }, ...opts),
    picked !== null
      ? h('div', { class: 'mb-actions' },
          h('button', { class: 'btn btn--coral btn--sm', type: 'button', onclick: nextPractice },
            p.idx + 1 >= p.qs.length ? 'See my score ⭐' : 'Next word ▶')
        )
      : null
  );
}

function render() {
  view.classList.remove('mb-loading');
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
    sound: '',
    clue: '',
    words: [],
    sentences: [],
  };
  const sight = lesson.sight || null;
  const section = sight ? null : (LEARN_SECTIONS.find((s) => s.id === sectionForLesson(lesson)) || null);
  const progId = sight ? 'basic' : (programForLesson(lesson) || 'basic');
  const prog = programById(progId);
  const games = sight ? ['sightwords', 'memory', 'missing'] : (section ? section.games : ['pals', 'blend', 'builders']).slice(0, 3);
  const done = isDone();
  const signedIn = Boolean(state.user);

  document.title = `${lesson.title} — SenseAble Phonics`;

  const bigSound = content.letter ? content.letter : (content.sound || lesson.title);
  const hearSound = () => {
    unlockAudio();
    if (content.letter) speak(`${content.letter} says ${content.say || content.sound}. ${content.word || ''}`.trim(), { slow: true });
    else speak(cleanWord(content.rule) + '.', { slow: true });
  };
  const hearClue = () => {
    unlockAudio();
    if (sight) { speak('Look at the word. Say it. Spell it.', { slow: true }); return; }
    const word = cleanWord(content.letter ? content.word : content.clue);
    if (word) speak(word, { slow: true });
  };

  const clueNode = content.symbol
    ? h('span', { class: 'ls-clue-with-sym' },
        h('img', { class: 'ls-clue-symbol', src: content.symbol, alt: '', width: 96, height: 96, loading: 'lazy' }),
        h('span', null, content.word || content.clue))
    : (content.clue || (section ? section.emoji : '🔤'));

  const head = h('div', { class: 'mb-card ls-head', style: `--tint:${prog.tint};--ink-c:${prog.ink}` },
    h('div', { class: 'ls-top' },
      sight
        ? h('a', { class: 'ls-back', href: '/learn#sight-words' }, '← Sight word lessons')
        : h('a', { class: 'ls-back', href: '/member#learn' }, '← My learning path'),
      h('span', { class: 'ls-chip' }, sight ? '🪁 Sight Words' : `${prog.emoji} ${prog.name}`),
      h('span', { class: 'ls-chip' }, sight ? `${sight.levelEmoji} ${sight.levelName} · ${sight.levelAges}` : (section ? `${section.emoji} ${section.title}` : lesson.section || ''))
    ),
    h('h1', null, lesson.title),
    h('div', { class: 'ls-teach' },
      h('div', { class: 'ls-teach-box ls-teach-box--sound' },
        h('span', { class: 'ls-teach-tag' }, '🔊 The sound'),
        h('b', { class: 'ls-teach-big' }, bigSound),
        h('button', { class: 'ls-hear', type: 'button', onclick: hearSound }, content.letter ? '🔊 Hear the sound' : '🔊 Hear the rule')
      ),
      h('div', { class: 'ls-teach-box ls-teach-box--clue' },
        h('span', { class: 'ls-teach-tag' }, '🖼️ The clue'),
        h('b', { class: 'ls-clue-text' }, clueNode),
        h('button', { class: 'ls-hear', type: 'button', onclick: hearClue }, '🔊 Hear the clue')
      )
    )
  );

  const ruleCard = h('div', { class: 'mb-card ls-rulecard' },
    h('div', { class: 'ls-rule' },
      h('span', { class: 'ls-rule-tag' }, '🔑 The rule'),
      h('p', null, content.rule),
      h('button', {
        class: 'ls-hear ls-rule-hear', type: 'button', 'aria-label': 'Read the rule out loud',
        onclick: hearSound,
      }, '🔊 Hear it')
    )
  );

  const wordsCard = h('div', { class: 'mb-card' },
    h('h2', null, '📖 Words to read'),
    h('p', { class: 'mb-sub' }, 'Say each sound slowly. Then say the word fast. Tap a word to hear it.'),
    h('div', { class: 'ls-words' }, ...content.words.map(wordButton))
  );

  const practice = practiceCard(content);
  practice.append(
    h('h3', { class: 'ls-practice-more' }, '🎮 Play more games for this lesson'),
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

  const sentencesCard = h('div', { class: 'mb-card' },
    h('h2', null, '📝 Sentences to read'),
    h('p', { class: 'mb-sub' }, 'Read each sentence out loud. Tap 🔊 to hear it slowly.'),
    h('ul', { class: 'ls-sentences' }, ...content.sentences.map(sentenceRow))
  );

  const actions = signedIn
    ? h('div', { class: 'ls-actions' },
        h('button', {
          class: 'btn ' + (done ? 'btn--white' : 'btn--coral') + ' btn--lg',
          type: 'button', disabled: state.saving,
          onclick: () => setDone(!done),
        }, done ? '✓ Done! Tap to undo' : '✅ Mark done'),
        h('button', { class: 'btn btn--white btn--sm', type: 'button', onclick: () => window.print() }, '🖨️ Print this lesson'),
        h('a', { class: 'btn btn--white btn--sm', href: sight ? '/learn#sight-words' : '/member#lessons' }, sight ? 'All sight word lessons' : 'All my lessons'),
        h('a', { class: 'btn btn--white btn--sm', href: sight ? '/?game=sightwords#arcade' : '/member#learn' }, sight ? 'Play Sight Word Flyer' : 'My learning path')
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

  view.replaceChildren(head, ruleCard, wordsCard, practice, sentencesCard, actions);
}

function go() {
  stopSpeech();
  state.practice = null;
  render();
}

(async () => {
  await load();
  go();
  // Back from the games or another page: refresh progress without a full reload.
  window.addEventListener('pageshow', (e) => { if (e.persisted) { load().then(go); } });
})();
