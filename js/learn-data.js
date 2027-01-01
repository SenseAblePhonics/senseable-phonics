// SenseAble Phonics — the learning path.
// Groups the 59 program lessons into fun sections. Each section has a short
// teaching card, games that practise it, and a fun picture check (quiz).
// The picture clues come from the SenseAble Alphabet Chart.

const has = (v) => (s) => new RegExp(v, 'i').test(s || '');

export const LEARN_SECTIONS = [
  {
    id: 'alphabet',
    emoji: '🔤',
    title: 'The Alphabet & Picture Clues',
    tint: '#FFE9E2',
    ink: '#C2411F',
    blurb: 'Every letter has a sound and a picture clue. A is an apple. B is a bat. Learn one clue for each letter and its sound.',
    focus: ['Letters A to Z', 'Soft c and soft g', 'Letter sounds'],
    games: ['pals', 'catcher', 'memory', 'bubbles', 'safari', 'trace', 'asteroids', 'breaker'],
    match: (l) => l.section === 'Lesson 1 - Alphabet',
    quiz: [
      { prompt: 'Which picture starts with the letter S?', say: 'Which picture starts with the letter S?', options: ['🐍 snake', '🍎 apple', '🐧 penguin'], answer: 0 },
      { prompt: 'Which letter makes the sound mmm, like mountain?', say: 'Which letter makes the sound mmm, like mountain?', options: ['M', 'S', 'T'], answer: 0 },
      { prompt: 'B is for…?', say: 'B is for what?', options: ['🏏 bat', '🦆 duck', '🐟 fish'], answer: 0 },
      { prompt: 'Which letter starts the word queen? 👑', say: 'Which letter starts the word queen?', options: ['Q', 'K', 'C'], answer: 0 },
    ],
  },
  {
    id: 'vowels',
    emoji: '🎈',
    title: 'Vowels: Short, Long & Teams',
    tint: '#DFF6FF',
    ink: '#0E6A9A',
    blurb: 'Vowels are open-mouth sounds: a, e, i, o, u. They can be short like apple, or long like cake. Two vowels together make a team, like ee in tree.',
    focus: ['Short vowels ă ĕ ĭ ŏ ŭ', 'Long vowels ā ē ī ō ū', 'Vowel teams like ee, oa, ai'],
    games: ['pals', 'bubbles', 'blend', 'rhyme', 'builders'],
    match: (l) => /^Lesson (2|3|4|9)\b/.test(l.section || '') || /vowel/i.test(l.title),
    quiz: [
      { prompt: 'Which word has the short a sound, like apple?', say: 'Which word has the same a sound as apple?', options: ['cat 🐱', 'cake 🎂', 'tree 🌳'], answer: 0 },
      { prompt: 'Which vowel team says ee, like tree? 🌳', say: 'Which vowel team says ee, like tree?', options: ['ee', 'oa', 'oo'], answer: 0 },
      { prompt: 'Which word has the long o sound?', say: 'Which word has the long o vowel sound?', options: ['boat ⛵', 'box 📦', 'bug 🐛'], answer: 0 },
      { prompt: 'Which word starts with the short u sound, like up? 🙌', say: 'Which word starts with the short u sound, like up?', options: ['umbrella ☂️', 'egg 🥚', 'octopus 🐙'], answer: 0 },
    ],
  },
  {
    id: 'blends',
    emoji: '🧩',
    title: 'Consonant Blends',
    tint: '#ECE7FF',
    ink: '#5B3FD1',
    blurb: 'Blends are two or three consonants that keep their own sounds. Say s-t quickly and you hear star. Say f-r and you hear frog.',
    focus: ['L, R and S blends', 'Three-letter blends like str, spl', 'Final blends like -nd, -mp'],
    games: ['blend', 'builders', 'sightwords'],
    match: (l) => /^Lesson (5|7)\b/.test(l.section || '') || has('blend')(l.title),
    quiz: [
      { prompt: 'Which blend starts the word star? ⭐', say: 'Which blend starts the word star?', options: ['st', 'tr', 'pl'], answer: 0 },
      { prompt: 'Blend c, a, t. What word do you make?', say: 'Blend c, a, t. What word do you make?', options: ['cat 🐱', 'cap 🧢', 'car 🚗'], answer: 0 },
      { prompt: 'Which blend starts the word frog? 🐸', say: 'Which blend starts the word frog?', options: ['fr', 'sl', 'gl'], answer: 0 },
      { prompt: 'Which word starts with the blend sl?', say: 'Which word starts with the blend s l?', options: ['slide 🛝', 'ship 🚢', 'trip 🚌'], answer: 0 },
    ],
  },
  {
    id: 'digraphs',
    emoji: '🔊',
    title: 'Digraphs: sh, ch, th, wh, ph',
    tint: '#FFF3D6',
    ink: '#8A5A00',
    blurb: 'Two letters can join to make one new sound. s and h together say sh, like ship. t and h say th, like thumb.',
    focus: ['sh, ch, th, wh, ph, gh', 'One sound from two letters', 'Say it, hear it, find it'],
    games: ['sightwords', 'blend', 'rhyme', 'builders'],
    match: (l) => /^Lesson 6\b/.test(l.section || '') || /^(ch|sh|th|wh|ph|gh)\b/i.test(l.title) || has('digraph')(l.title),
    quiz: [
      { prompt: 'Which two letters start the word ship? 🚢', say: 'Which two letters start the word ship?', options: ['sh', 'ch', 'th'], answer: 0 },
      { prompt: 'Which digraph starts the word thumb? 👍', say: 'Which digraph starts the word thumb?', options: ['th', 'sh', 'wh'], answer: 0 },
      { prompt: 'Which picture starts with ch?', say: 'Which picture starts with the sound ch?', options: ['🪑 chair', '👟 shoe', '🐳 whale'], answer: 0 },
      { prompt: 'Which digraph starts the word phone? 📞', say: 'Which digraph starts the word phone?', options: ['ph', 'gh', 'sh'], answer: 0 },
    ],
  },
  {
    id: 'endings',
    emoji: '🌱',
    title: 'Silent Letters & Word Endings',
    tint: '#DFF8EC',
    ink: '#0E7A4C',
    blurb: 'Some letters hide, like the k in knife. Endings change a word: jump becomes jumping, play becomes played. Listen for the ending.',
    focus: ['Silent letter groups', 'Endings like -ing, -ang, -ong', 'Consonant -le and suffixes'],
    games: ['builders', 'rhyme', 'sightwords', 'blend'],
    match: (l) => /^Lesson (8|10|11)\b/.test(l.section || '') || /silent|suffix|ending|-ie|ing, ang/i.test(l.title),
    quiz: [
      { prompt: 'Which word ends with ing?', say: 'Which word ends with i n g?', options: ['jumping 🤸', 'jumped', 'jumps'], answer: 0 },
      { prompt: 'Which word has a silent letter?', say: 'Which word has a silent letter?', options: ['knife 🔪', 'cat 🐱', 'dog 🐶'], answer: 0 },
      { prompt: 'Add ing to play. What word do you make?', say: 'Add i n g to play. What word do you make?', options: ['playing ⚽', 'played', 'plays'], answer: 0 },
      { prompt: 'Which word ends with le, like table?', say: 'Which word ends with l e, like table?', options: ['table 🪑', 'tab', 'tabl'], answer: 0 },
    ],
  },
  {
    id: 'review',
    emoji: '🏆',
    title: 'Big Review',
    tint: '#FFE8F2',
    ink: '#A32E63',
    blurb: 'You learned the clues, the vowels, the blends and the digraphs. Mix them all up and show what you know. You are a reader!',
    focus: ['A mix of every section', 'Listen, look, choose', 'Show what you know'],
    games: ['memory', 'asteroids', 'catcher', 'pals', 'builders', 'sightwords'],
    match: () => false,
    quiz: [
      { prompt: 'Which picture starts with the letter P?', say: 'Which picture starts with the letter P?', options: ['🐧 penguin', '🐍 snake', '🏏 bat'], answer: 0 },
      { prompt: 'Which blend starts the word trip? 🚌', say: 'Which blend starts the word trip?', options: ['tr', 'st', 'bl'], answer: 0 },
      { prompt: 'Which digraph starts the word whale? 🐳', say: 'Which digraph starts the word whale?', options: ['wh', 'th', 'ch'], answer: 0 },
      { prompt: 'Which word rhymes with cat?', say: 'Which word rhymes with cat?', options: ['hat 🎩', 'dog 🐶', 'sun ☀️'], answer: 0 },
    ],
  },
];

const JUNK = /^(sample vid|vimeo|test jj)$/i;

// Put one lesson into its learning section. Returns the section id.
export function sectionForLesson(lesson) {
  if (JUNK.test((lesson.title || '').trim())) return 'review';
  if (/^Lesson 12\b/.test(lesson.section || '')) return 'review';
  for (const s of LEARN_SECTIONS) {
    if (s.id === 'review') continue;
    if (s.match(lesson)) return s.id;
  }
  return 'alphabet';
}

export const LESSON_SECTION_NAMES = [
  'Lesson 1 - Alphabet',
  'Lesson 2 - Short Vowels',
  'Lesson 3 - Short & Long Vowels',
  'Lesson 4 - Long Vowel Teams',
  'Lesson 5 - Consonant Blends',
  'Lesson 6 - Consonant Digraphs',
  'Lesson 7 - 3-Letter Blends',
  'Lesson 8 - Silent Letter Groups',
  'Lesson 9 - Vowel Combinations',
  'Lesson 10 - Consonant -Ie Endings',
  'Lesson 11 - Suffixes & Word Endings',
  'Lesson 12 - Review & Practice',
];
