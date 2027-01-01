// SenseAble Phonics — printable packs, grouped by skill.
// Sheets are built from the same lesson content and letter chart as /worksheets.
import { h, LETTERS } from './kit.js';
import { lessonContent } from './lesson-content.js';

function head(label, num) {
  return h('header', { class: 'ws-head' },
    h('span', { class: 'ws-brand' }, `SenseAble Phonics · ${label}`),
    h('span', { class: 'ws-num' }, num)
  );
}

function lessonSheet(title, num, total) {
  const c = lessonContent(title);
  if (!c) return null;
  return h('article', { class: 'ws-sheet' },
    head('Printable pack', `Sheet ${num} of ${total}`),
    h('h1', { class: 'ws-title' }, title),
    h('div', { class: 'ws-rule' },
      h('b', null, 'The rule'),
      h('p', null, c.rule)
    ),
    h('h2', null, '1. Read the words'),
    h('div', { class: 'ws-words' }, ...c.words.map((w) => h('span', { class: 'ws-word' }, w))),
    h('h2', null, '2. Read the sentences'),
    h('ul', { class: 'ws-sentences' }, ...c.sentences.map((s) => h('li', null, s))),
    h('h2', null, '3. Write the words'),
    h('div', { class: 'ws-lines' }, ...c.words.slice(0, 3).map(() => h('span', { class: 'ws-line' })))
  );
}

function lessonPack(titles) {
  const sheets = titles.map((t, i) => lessonSheet(t, i + 1, titles.length)).filter(Boolean);
  return { sheets, sample: sheets[0] };
}

// ---------- Sight words ----------
const SIGHT_LEVELS = [
  {
    title: 'Sight Words · Level 1',
    words: ['a', 'and', 'away', 'big', 'blue', 'can', 'come', 'down', 'find', 'for', 'funny', 'go', 'help'],
    sentences: ['I can go.', 'We can help.', 'Come and find the big blue ball.', 'It is funny.'],
  },
  {
    title: 'Sight Words · Level 2',
    words: ['here', 'in', 'is', 'it', 'jump', 'little', 'look', 'make', 'me', 'my', 'not', 'one', 'play'],
    sentences: ['Look at me.', 'I can jump in.', 'It is little.', 'One, two, play!'],
  },
  {
    title: 'Sight Words · Level 3',
    words: ['red', 'run', 'said', 'see', 'the', 'three', 'to', 'two', 'up', 'we', 'where', 'yellow', 'you'],
    sentences: ['I see the red one.', 'We run to the top.', 'You see three yellow cats.', 'Where are we?'],
  },
];

function sightSheet(level, num, total) {
  const w = level.words;
  return h('article', { class: 'ws-sheet' },
    head('Printable pack', `Sheet ${num} of ${total}`),
    h('h1', { class: 'ws-title' }, level.title),
    h('div', { class: 'ws-rule' },
      h('b', null, 'How to use this sheet'),
      h('p', null, 'Point to each word. Read it out loud. Trace the light words. Write each word on a line. Then read the sentences together.')
    ),
    h('h2', null, '1. Read the words'),
    h('div', { class: 'ws-words' }, ...w.map((x) => h('span', { class: 'ws-word' }, x))),
    h('h2', null, '2. Trace the words'),
    h('div', { class: 'ws-trace' }, ...w.slice(0, 5).map((x) => h('span', { class: 'ws-trace-word' }, x))),
    h('h2', null, '3. Write the words'),
    h('div', { class: 'ws-lines' }, ...w.slice(0, 5).map(() => h('span', { class: 'ws-line' }))),
    h('h2', null, '4. Read the sentences'),
    h('ul', { class: 'ws-sentences' }, ...level.sentences.map((s) => h('li', null, s)))
  );
}

function sightPack() {
  const sheets = SIGHT_LEVELS.map((lv, i) => sightSheet(lv, i + 1, SIGHT_LEVELS.length));
  return { sheets, sample: sheets[0] };
}

// ---------- Handwriting ----------
function handSheet(item, num, total) {
  const lower = item.l.toLowerCase();
  const traceRow = Array.from({ length: 5 }, () => `${item.l} ${lower}`).join('   ');
  return h('article', { class: 'ws-sheet' },
    head('Printable pack', `Sheet ${num} of ${total}`),
    h('h1', { class: 'ws-title' }, `Letter ${item.l}${lower}`),
    h('div', { class: 'ws-rule' },
      h('b', null, 'Say it, trace it, write it'),
      h('div', { class: 'ws-rule-line' },
        h('img', { class: 'ws-sym', src: item.symbol, alt: '', width: 56, height: 56 }),
        h('p', null, `${item.l} is for ${item.word}. ${item.l} says /${item.sound}/.`)
      )
    ),
    h('h2', null, '1. Trace the big letters'),
    h('div', { class: 'ws-trace ws-trace--big' }, `${item.l} ${lower}`),
    h('h2', null, '2. Trace and write the letters'),
    h('div', { class: 'ws-trace' }, traceRow),
    h('div', { class: 'ws-lines' }, h('span', { class: 'ws-line' }), h('span', { class: 'ws-line' })),
    h('h2', null, '3. Trace the word, then write it'),
    h('div', { class: 'ws-trace' }, `${item.word}   ${item.word}`),
    h('div', { class: 'ws-lines' }, h('span', { class: 'ws-line' }), h('span', { class: 'ws-line' }))
  );
}

function handPack() {
  const sheets = LETTERS.map((item, i) => handSheet(item, i + 1, LETTERS.length));
  return { sheets, sample: sheets[0] };
}

// Build once.
const SHORT_VOWELS = lessonPack([
  'Letter A', 'Letter E', 'Letter I', 'Letter O', 'Letter U',
  'Short and Long Vowels', 'Short Vowels With Diacritical Marks', 'Long Vowel Teams', 'Vowel Combinations',
]);
const DIGRAPHS = lessonPack([
  'Consonant Digraphs', 'Ch', 'Sh', 'Th', 'Wh', 'Ph', 'Gh', 'Digraph Review',
]);
const SIGHT_WORDS = sightPack();
const HANDWRITING = handPack();

export const PACKS = [
  {
    id: 'short-vowels',
    name: 'Short Vowels Pack',
    emoji: '🍎',
    tint: '#FFE9E2',
    ink: '#C2411F',
    price: 499,
    blurb: 'The five vowels, short and long sounds, vowel teams and vowel combinations.',
    inside: ['Letters A, E, I, O and U', 'Short and long vowels', 'Short vowel marks (ă, ĕ, ĭ, ŏ, ŭ)', 'Long vowel teams (ee, ea, ai, oa)', 'Vowel combinations (au, oi, ow, oo and more)'],
    ...SHORT_VOWELS,
    sampleTitle: 'Short and Long Vowels',
  },
  {
    id: 'digraphs',
    name: 'Digraphs Pack',
    emoji: '🚢',
    tint: '#DDF4FF',
    ink: '#075E8C',
    price: 499,
    blurb: 'Two letters that make one sound: sh, ch, th, wh, ph and gh, with a review sheet.',
    inside: ['Consonant digraphs', 'ch, sh, th, wh, ph and gh', 'Digraph review', 'Words, sentences and writing lines on every sheet'],
    ...DIGRAPHS,
    sampleTitle: 'Sh',
  },
  {
    id: 'sight-words',
    name: 'Sight Words Pack',
    emoji: '🪁',
    tint: '#FFF4C2',
    ink: '#7A4A00',
    price: 399,
    blurb: '39 high-frequency words in three levels. Read, trace, write and read short sentences.',
    inside: ['Level 1, 2 and 3 word lists', '39 sight words', 'Trace and write practice', 'Simple sentences for each level'],
    ...SIGHT_WORDS,
    sampleTitle: 'Sight Words · Level 1',
  },
  {
    id: 'handwriting',
    name: 'Handwriting Pack',
    emoji: '✍️',
    tint: '#E9FBF3',
    ink: '#0E7A4C',
    price: 599,
    blurb: 'All 26 letters from A to Z. Big tracing letters, letter pairs, and the clue word to trace and write.',
    inside: ['One sheet for every letter, A to Z', '26 tracing and writing sheets', 'The letter sound and picture clue on each sheet', 'Great for home or a class set'],
    ...HANDWRITING,
    sampleTitle: 'Letter A',
  },
];

export function packById(id) {
  return PACKS.find((p) => p.id === id) || null;
}
