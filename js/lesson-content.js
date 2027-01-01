// SenseAble Phonics — content for each program lesson.
// Keyed by the lesson title in the lessons table. Each lesson has a sound or
// rule, words to read, and short sentences to read. Games come from the
// learning section the lesson sits in.
import { LETTERS, symbolUrl } from './kit.js';
import { SIGHT_LESSONS } from './sight-data.js';

const LETTER_TEXT = {
  A: { words: ['apple 🍎', 'ant 🐜', 'alligator 🐊'], sentences: ['A is an apple.', 'The ant is little.'] },
  B: { words: ['bat 🏏', 'ball ⚽', 'bus 🚌'], sentences: ['B is a bat.', 'I see a big bus.'] },
  C: { words: ['cookie 🍪', 'cat 🐱', 'cup 🥤'], sentences: ['C is a cookie.', 'The cat can run.'] },
  D: { words: ['duck 🦆', 'dog 🐶', 'dot ⚫'], sentences: ['D is a duck.', 'The dog digs.'] },
  E: { words: ['egg 🥚', 'elephant 🐘', 'elbow 💪'], sentences: ['E is an egg.', 'The egg is in the pan.'] },
  F: { words: ['fish 🐟', 'frog 🐸', 'fan 🪭'], sentences: ['F is a fish.', 'The fish can swim.'] },
  G: { words: ['ghost 👻', 'goat 🐐', 'gum 🍬'], sentences: ['G is a ghost.', 'The goat is big.'] },
  H: { words: ['horse 🐴', 'hat 🎩', 'hand ✋'], sentences: ['H is a horse.', 'The hat is on the dog.'] },
  I: { words: ['itch ✋', 'igloo 🛖', 'insect 🐜'], sentences: ['I is an itch.', 'The insect is little.'] },
  J: { words: ['jumping jack 🤸', 'jam 🍓', 'jet ✈️'], sentences: ['J is jumping jack.', 'I like jam.'] },
  K: { words: ['kicking ⚽', 'kite 🪁', 'key 🔑'], sentences: ['K is kicking.', 'The kite is up.'] },
  L: { words: ['lamp 💡', 'leaf 🍃', 'leg 🦵'], sentences: ['L is a lamp.', 'The lamp is on.'] },
  M: { words: ['mountain ⛰️', 'moon 🌙', 'mop 🧹'], sentences: ['M is a mountain.', 'The moon is up.'] },
  N: { words: ['nose 👃', 'nest 🪺', 'net 🥅'], sentences: ['N is a nose.', 'The bird sits in the nest.'] },
  O: { words: ['octopus 🐙', 'ox 🐂', 'on'], sentences: ['O is an octopus.', 'The octopus has eight legs.'] },
  P: { words: ['penguin 🐧', 'pig 🐷', 'pan 🍳'], sentences: ['P is a penguin.', 'The pig is in the mud.'] },
  Q: { words: ['queen 👑', 'quilt 🛏️', 'quack 🦆'], sentences: ['Q is a queen.', 'The duck says quack.'] },
  R: { words: ['rooster 🐓', 'rain 🌧️', 'rug 🧶'], sentences: ['R is a rooster.', 'The rain is wet.'] },
  S: { words: ['snake 🐍', 'sun ☀️', 'sock 🧦'], sentences: ['S is a snake.', 'The sun is hot.'] },
  T: { words: ['telephone ☎️', 'top 🌀', 'tap 🚰'], sentences: ['T is a telephone.', 'The top spins.'] },
  U: { words: ['up 🙌', 'umbrella ☂️', 'cup 🥤'], sentences: ['U is up.', 'The cup is up.'] },
  V: { words: ['vase 🏺', 'van 🚐', 'vest 🦺'], sentences: ['V is a vase.', 'The vase is blue.'] },
  W: { words: ['water 🌊', 'web 🕸️', 'wig 🦱'], sentences: ['W is water.', 'The spider spins a web.'] },
  X: { words: ['box 📦', 'fox 🦊', 'six 6️⃣'], sentences: ['The fox is in the box.', 'I have six fish.'] },
  Y: { words: ['yellow 💛', 'yarn 🧶', 'yo-yo 🪀'], sentences: ['Y is yellow.', 'The yarn is soft.'] },
  Z: { words: ['zebra 🦓', 'zip 🤐', 'zoo 🦁'], sentences: ['Z is a zebra.', 'The zebra is at the zoo.'] },
};

const entry = (rule, words, sentences) => ({ rule, words, sentences });
const LESSON_CONTENT = {};

LETTERS.forEach((item) => {
  const t = LETTER_TEXT[item.l];
  const rule = item.l === 'X'
    ? 'X is at the end of box. X says /ks/.'
    : `${item.l} is for ${item.word}. ${item.l} says /${item.sound}/.`;
  LESSON_CONTENT[`Letter ${item.l}`] = Object.assign(entry(rule, t.words, t.sentences), {
    sound: `/${item.sound}/`,
    clue: item.word,
    letter: item.l,
    cue: item.cue,
    symbol: item.symbol,
    word: item.word,
    say: item.say,
  });
});

Object.assign(LESSON_CONTENT, {
  'Soft C': entry(
    'C is soft before e, i and y. It says /s/, like cent and city.',
    ['cent 🪙', 'city 🏙️', 'circle ⭕', 'face 😊', 'mice 🐭'],
    ['The city is big.', 'I see a happy face.'],
  ),
  'Soft G': entry(
    'G is soft before e, i and y. It says /j/, like gingerbread and giant.',
    ['gingerbread 🍪', 'giant 🧝', 'gym 🏋️', 'cage 🦁', 'page 📄'],
    ['The giant is big.', 'I like gingerbread.'],
  ),
  'Short and Long Vowels': entry(
    'Short vowels: ă apple, ĕ egg, ĭ itch, ŏ octopus, ŭ up. Long vowels say their own name: ā cake, ē tree, ī kite, ō boat, ū cube.',
    ['apple 🍎', 'cake 🎂', 'egg 🥚', 'tree 🌳', 'kite 🪁', 'boat ⛵'],
    ['The cat is on the mat.', 'I ride my bike to the lake.'],
  ),
  'Short Vowels With Diacritical Marks': entry(
    'The short vowel marks are ă, ĕ, ĭ, ŏ, ŭ. The mark tells your voice: keep the vowel short.',
    ['căt', 'pĕn', 'sĭt', 'dŏg', 'cŭp'],
    ['The căt sĭt on the măt.', 'The pĕn is in the băg.'],
  ),
  'Long Vowel Teams': entry(
    'Two vowels can work as a team to make one long sound: ee in tree, ea in leaf, ai in rain, oa in boat.',
    ['tree 🌳', 'rain 🌧️', 'boat ⛵', 'leaf 🍃', 'team 👥'],
    ['The boat is on the lake.', 'I see rain on the leaf.'],
  ),
  'Consonants': entry(
    'Consonants are all the letters that are not a, e, i, o or u. Each consonant has its own sound.',
    ['bat 🏏', 'dog 🐶', 'map 🗺️', 'sun ☀️'],
    ['The dog sat on the mat.', 'I see a red bus.'],
  ),
  'Consonant Blends': entry(
    'A blend is two or three consonants that keep their own sounds. Say s-t quickly and you hear star.',
    ['star ⭐', 'frog 🐸', 'flag 🚩', 'drum 🥁'],
    ['I see a star.', 'The frog can jump.'],
  ),
  'The L & W Blend Families': entry(
    'L blends: bl, cl, fl, gl, pl, sl. W blends: tw, sw, dw. Say both sounds, fast.',
    ['flag 🚩', 'clock 🕐', 'swim 🏊', 'twin 👯'],
    ['The flag is up.', 'I can swim in the pool.'],
  ),
  'The R Blend Family': entry(
    'R blends: br, cr, dr, fr, gr, pr, tr. Say both sounds, then read the word.',
    ['frog 🐸', 'drum 🥁', 'crab 🦀', 'tree 🌳'],
    ['The crab is red.', 'The tree is tall.'],
  ),
  'The S Blend Family': entry(
    'S blends: st, sp, sn, sw, sk, sl, sm. Say both sounds, then read the word.',
    ['star ⭐', 'spin 🌀', 'snake 🐍', 'slide 🛝'],
    ['The snake is long.', 'I like to slide.'],
  ),
  'Sc, Sk, Sl, Sm': entry(
    'sc, sk, sl and sm are S blends. Keep the /s/ sound: scarf, skip, slip, smile.',
    ['scarf 🧣', 'skip 🦘', 'slip', 'smile 😊'],
    ['I can skip.', 'The scarf is soft.'],
  ),
  'Final L Blends': entry(
    'At the end of a word, L blends are -ld, -lf, -lk, -lp, -lt. Say both sounds.',
    ['gold 🥇', 'wolf 🐺', 'milk 🥛', 'help 🙋'],
    ['The milk is cold.', 'The wolf is big.'],
  ),
  'Final M & N Blends': entry(
    'Final M and N blends: -mp, -nd, -nt, -nk. Say both sounds.',
    ['lamp 💡', 'hand ✋', 'tent ⛺', 'pink 💗'],
    ['The lamp is on.', 'I see a big hand.'],
  ),
  'Final T Blends': entry(
    'Final T blends: -ct, -ft, -pt, -st. Say both sounds.',
    ['act 🎭', 'soft 🧸', 'fast 🏃', 'nest 🪺'],
    ['The bird is in the nest.', 'The cat is fast.'],
  ),
  'Consonant Digraphs': entry(
    'A digraph is two letters that make one new sound: sh, ch, th, wh, ph, gh.',
    ['ship 🚢', 'chair 🪑', 'thumb 👍', 'whale 🐳', 'phone 📞'],
    ['The ship is big.', 'I see a whale.'],
  ),
  'Ch': entry(
    'c and h say /ch/, like chair. Say it once: ch.',
    ['chair 🪑', 'cheese 🧀', 'chick 🐤', 'lunch 🍱'],
    ['I like cheese.', 'The chick is little.'],
  ),
  'Digraph Review': entry(
    'sh, ch, th, wh, ph and gh each make one sound. Say the sound, then read the word.',
    ['shop', 'chop', 'thin', 'when', 'photo 📷'],
    ['The ship is at the shop.', 'When is lunch?'],
  ),
  'Sh': entry(
    's and h say /sh/, like ship. Hold your finger to your lips.',
    ['ship 🚢', 'shoe 👟', 'fish 🐟', 'shell 🐚'],
    ['The ship is fast.', 'I see a fish.'],
  ),
  'Th': entry(
    't and h say /th/, like thumb. Put your tongue between your teeth.',
    ['thumb 👍', 'three 3️⃣', 'bath 🛁', 'moth 🦋'],
    ['Three ducks swim.', 'The bath is warm.'],
  ),
  'Wh': entry(
    'w and h say /wh/, like whale. Round your lips.',
    ['whale 🐳', 'wheel 🛞', 'white ⚪', 'whip'],
    ['The whale is big.', 'The wheel spins.'],
  ),
  'Ph': entry(
    'p and h say /f/, like phone. It sounds like an f.',
    ['phone 📞', 'photo 📷', 'dolphin 🐬', 'graph'],
    ['I talk on the phone.', 'The dolphin can jump.'],
  ),
  'Gh': entry(
    'g and h work together. In laugh, gh says /f/. In night, gh is silent.',
    ['laugh 😄', 'cough', 'night 🌙', 'light 💡'],
    ['It is dark at night.', 'I can see the light.'],
  ),
  '3-Letter Blends': entry(
    'Three consonants can blend at the start of a word: str, spl, scr, spr, squ, thr.',
    ['string 🧵', 'splash 💦', 'spring 🌸', 'scream 😱'],
    ['The spring is here.', 'I play with string.'],
  ),
  'Silent Letter Groups': entry(
    'Some letters hide. The k hides in knife. The w hides in write. The b hides in lamb.',
    ['knife 🔪', 'knob 🚪', 'write ✍️', 'wrist ⌚', 'lamb 🐑'],
    ['I cut with a knife.', 'I can write my name.'],
  ),
  'Vowel Combinations': entry(
    'Vowels can make new sounds together: au, aw, oi, oy, ou, ow, oo, igh, ew.',
    ['sauce 🥣', 'saw 🪚', 'coin 🪙', 'cow 🐄', 'moon 🌙', 'night 🌙'],
    ['The cow is in the field.', 'I see the moon at night.'],
  ),
  'Consonant -le Endings': entry(
    'A consonant plus -le at the end says /əl/: ta-ble, lit-tle, sim-ple.',
    ['table 🪑', 'little 🐣', 'apple 🍎', 'candle 🕯️'],
    ['The apple is little.', 'The candle is on the table.'],
  ),
  'Suffixes & Word Endings': entry(
    'Suffixes go at the end of a word. jump → jumped, play → played, fast → faster.',
    ['jumped', 'playing ⚽', 'faster 🏃', 'tallest 🦒'],
    ['I played with the dog.', 'She is faster than me.'],
  ),
  'Ing, Ang, Ung, Ong': entry(
    'ing, ang, ung and ong are word endings. Say the ending, then read the word.',
    ['ring 💍', 'sang 🎵', 'song 🎶', 'king 👑'],
    ['The king has a ring.', 'We sang a song.'],
  ),
});

// Sound and clue for the pattern lessons (letters get theirs from the chart).
const PATTERN_TEACH = {
  'Soft C': { sound: '/s/', clue: 'cent', symbol: symbolUrl('soft-c') },
  'Soft G': { sound: '/j/', clue: 'gingerbread', symbol: symbolUrl('soft-g') },
  'Short and Long Vowels': { sound: 'ă ĕ ĭ ŏ ŭ / ā ē ī ō ū', clue: 'long vowels say their name', symbol: symbolUrl('short-long-vowels') },
  'Short Vowels With Diacritical Marks': { sound: 'ă ĕ ĭ ŏ ŭ', clue: 'short vowels', symbol: symbolUrl('short-vowels') },
  'Long Vowel Teams': { sound: 'ee, ea, ai, oa', clue: 'tree 🌳' },
  'Consonants': { sound: 'consonant sounds', clue: 'consonants', symbol: symbolUrl('consonants') },
  'Consonant Blends': { sound: 'two or three sounds', clue: 'star ⭐' },
  'The L & W Blend Families': { sound: 'bl, cl, fl, gl, pl, sl / tw, sw, dw', clue: 'flag 🚩' },
  'The R Blend Family': { sound: 'br, cr, dr, fr, gr, pr, tr', clue: 'frog 🐸' },
  'The S Blend Family': { sound: 'st, sp, sn, sw, sk, sl, sm', clue: 'snake 🐍' },
  'Sc, Sk, Sl, Sm': { sound: 'sc, sk, sl, sm', clue: 'scarf 🧣' },
  'Final L Blends': { sound: '-ld, -lf, -lk, -lp, -lt', clue: 'milk 🥛' },
  'Final M & N Blends': { sound: '-mp, -nd, -nt, -nk', clue: 'lamp 💡' },
  'Final T Blends': { sound: '-ct, -ft, -pt, -st', clue: 'nest 🪺' },
  'Consonant Digraphs': { sound: 'sh, ch, th, wh, ph, gh', clue: 'ship 🚢' },
  'Ch': { sound: '/ch/', clue: 'chair 🪑' },
  'Digraph Review': { sound: 'sh, ch, th, wh, ph, gh', clue: 'shop 🏪' },
  'Sh': { sound: '/sh/', clue: 'ship 🚢' },
  'Th': { sound: '/th/', clue: 'thumb 👍' },
  'Wh': { sound: '/wh/', clue: 'whale 🐳' },
  'Ph': { sound: '/f/', clue: 'phone 📞' },
  'Gh': { sound: '/f/ or silent', clue: 'night 🌙' },
  '3-Letter Blends': { sound: 'str, spl, scr, spr, squ, thr', clue: 'string 🧵' },
  'Silent Letter Groups': { sound: 'kn, wr, mb', clue: 'knife 🔪' },
  'Vowel Combinations': { sound: 'au, aw, oi, oy, ou, ow, oo, igh, ew', clue: 'moon 🌙' },
  'Consonant -le Endings': { sound: 'consonant + -le = /əl/', clue: 'table 🪑' },
  'Suffixes & Word Endings': { sound: '-ed, -ing, -er, -est', clue: 'playing ⚽' },
  'Ing, Ang, Ung, Ong': { sound: 'ing, ang, ung, ong', clue: 'ring 💍' },
};

// Short sight-word lessons live on the same page but are not program lessons,
// so they are kept out of LESSON_TITLES (worksheets stay one sheet per program lesson).
const SIGHT_CONTENT = {};
SIGHT_LESSONS.forEach((l) => {
  SIGHT_CONTENT[l.title] = { rule: l.rule, words: l.words, sentences: l.sentences, sound: l.sound, clue: l.clue };
});

export function lessonContent(title) {
  const key = (title || '').trim();
  const base = LESSON_CONTENT[key] || SIGHT_CONTENT[key];
  if (!base) return null;
  const extra = PATTERN_TEACH[key] || {};
  return Object.assign({ sound: '', clue: '', letter: '', cue: '', symbol: '', word: '', say: '' }, extra, base);
}

export const LESSON_TITLES = Object.keys(LESSON_CONTENT);
