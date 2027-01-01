// SenseAble Phonics — the three programs in the SenseAble Manual.
// Basic, Mid-Level and Advanced group the program lessons into one clear path.
// The teacher page has the full written manual; the member area uses this file
// to show the same scope, lesson routine, scripts and mastery checks.

export const PROGRAM_LESSONS = {
  basic: 'Lessons 1–3 · Alphabet, Soft C and Soft G, vowels',
  mid: 'Lessons 4–7 · Vowel teams, blends, digraphs, 3-letter blends',
  advanced: 'Lessons 8–11 · Silent letters, vowel combinations, endings',
};

export const PROGRAMS = [
  {
    id: 'basic',
    name: 'Basic Program',
    short: 'Basic',
    emoji: '🌱',
    step: 'Step 1',
    ages: 'Ages 3–5 · Pre-K to Kindergarten',
    weeks: '6–10 weeks',
    tint: '#FFF4C2',
    ink: '#7A4A00',
    accent: '#FFC83D',
    tagline: 'Letters, sounds and first words.',
    summary: 'The Basic Program gives every child one strong link for each letter: the letter, its sound and a picture clue. Children learn the alphabet, Soft C and Soft G, the short and long vowel marks, and then blend their first three-sound words.',
    whoFor: [
      'Children who are just starting to learn letters and sounds.',
      'Children aged 3–5 in pre-K or kindergarten.',
      'Older children who still mix up letters or do not know all 26 sounds yet.',
    ],
    outcomes: [
      'Say the sound for each letter and name its picture clue.',
      'Read the short vowel marks (ă ĕ ĭ ŏ ŭ) and long vowel marks (ā ē ī ō ū).',
      'Hear the first sound in a word and join three sounds into a simple word.',
      'Trace and write each letter with the correct shape.',
    ],
    units: [
      {
        name: 'Unit 1 · The alphabet and picture clues',
        detail: 'Teach 4 to 5 letters a week. Show the letter, the clue picture and say: “A is an apple. A says /ă/.” Include Soft C (cent) and Soft G (gingerbread).',
        match: (l) => l.section === 'Lesson 1 - Alphabet' || /soft/i.test(l.title || ''),
      },
      {
        name: 'Unit 2 · Short and long vowels',
        detail: 'Use the vowel marks on the SenseAble chart. Short vowels: ă apple, ĕ egg, ĭ itch, ŏ octopus, ŭ up. Long vowels say their own name.',
        match: (l) => /^Lesson (2|3)\b/.test(l.section || ''),
      },
    ],
    script: [
      { say: 'This is A. A is an apple. Apple starts with /ă/. Say it: /ă/. A says /ă/.', sayText: 'This is A. A is an apple. Apple starts with aah. Say it: aah. A says aah.', tip: 'Point to the picture clue every time. Keep the sound short and pure.' },
      { say: 'Watch me blend: /c/ /a/ /t/ — cat. Now you say it with me.', sayText: 'Watch me blend: kuh, aah, tuh. Cat. Now you say it with me.', tip: 'Stretch the sounds slightly, then say the word at normal speed.' },
      { say: 'Which picture starts with /s/? Snake or apple? Yes, snake starts with /s/.', sayText: 'Which picture starts with sss? Snake or apple? Yes, snake starts with sss.', tip: 'Praise the try, then say the sound again together.' },
    ],
    games: [
      { id: 'pals', how: 'Match the clue and hear the sound.' },
      { id: 'catcher', how: 'Catch the letter that matches the clue.' },
      { id: 'memory', how: 'Pair each letter with its picture clue.' },
      { id: 'safari', how: 'Find the first sound of each animal.' },
      { id: 'trace', how: 'Trace the letter shape with a finger.' },
      { id: 'bubbles', how: 'Pop the bubble with the right letter.' },
    ],
    checkIds: ['alphabet', 'vowels'],
    mastery: [
      'Says 24 of 26 letter sounds without help.',
      'Matches each letter to its picture clue.',
      'Blends 5 simple CVC words (/c/ /a/ /t/ → cat).',
      'Earns 2 of 3 stars on the checks for The Alphabet & Picture Clues and Vowels: Short, Long & Teams.',
    ],
    support: [
      'Say pure sounds when blending (/m/, not “muh”).',
      'Keep the alphabet chart at eye level and point to the clue picture.',
      'Do 3 minutes of letter review before new learning.',
      'Accept pointing or oral answers. Do not time a child in Basic.',
    ],
    home: 'Send home the three clue words for the week. Ask families to say the clue and the sound once a day: “A is an apple. A says /ă/.” Five happy minutes is enough.',
    student: {
      mission: 'Learn the sound of every letter and blend your first words.',
      steps: [
        'Tap a letter and say its sound.',
        'Say the clue: “A is an apple. A says /ă/.”',
        'Blend three sounds: /c/ /a/ /t/ → cat.',
        'Play one game and earn a star.',
      ],
      words: ['apple', 'bat', 'cookie', 'duck', 'egg', 'fish', 'ghost', 'horse'],
      cheer: 'You did it! Say the clue and the sound one more time.',
      funFact: 'Your brain loves pictures. A clue picture helps you remember each letter sound.',
    },
    parent: {
      steps: [
        'Pick one letter from the chart.',
        'Say the clue and the sound: “A is an apple. A says /ă/.”',
        'Let your child tap the letter or play one game.',
        'Stop after 5 happy minutes.',
      ],
      tips: [
        'Point to the picture clue every time.',
        'Keep sounds short: /m/, not “muh”.',
        'Cheer for every try, not only right answers.',
      ],
      watch: [
        'Can say 24 of 26 letter sounds.',
        'Can match each letter to its picture clue.',
        'Can blend 5 simple words like cat.',
      ],
    },
    quick: {
      student: [
        'I Spy: find something in the room that starts with /m/.',
        'Say three words that start with your favorite letter.',
        'Clap the sounds in cat: /c/ /a/ /t/.',
      ],
      teacher: [
        'Warm-up: show 5 clue cards and say the sounds together.',
        'Word chain: cat → hat → sat. Ask what stayed the same.',
        'Exit ticket: each child says one letter sound before lining up.',
      ],
      parent: [
        'Point to 3 letters on the chart and say their clues.',
        'Play “A is for…” with things on the table.',
        'Hunt for the letter A on a book cover.',
      ],
    },
  },
  {
    id: 'mid',
    name: 'Mid-Level Program',
    short: 'Mid-Level',
    emoji: '🧩',
    step: 'Step 2',
    ages: 'Ages 5–7 · Kindergarten to Grade 1',
    weeks: '8–12 weeks',
    tint: '#D9FBF0',
    ink: '#075E43',
    accent: '#1FC77F',
    tagline: 'Long vowels, blends and digraphs.',
    summary: 'The Mid-Level Program builds reading speed and control. Children learn long vowel teams, consonant blends, consonant digraphs and three-letter blends. They blend sounds into words and read short sentences on their own.',
    whoFor: [
      'Children who know most letter sounds and can blend simple words.',
      'Children in kindergarten or Grade 1 who are ready for longer words.',
      'Readers who sound out letter by letter but need fluency and pattern knowledge.',
    ],
    outcomes: [
      'Read vowel teams such as ee, ea, ai, ay and oa in words.',
      'Blend L, R and S blends, final blends and three-letter blends.',
      'Say sh, ch, th, wh, ph and gh as one sound.',
      'Read short decodable sentences with growing speed and accuracy.',
    ],
    units: [
      {
        name: 'Unit 1 · Long vowel teams',
        detail: 'Two vowels can work as a team to make one long sound: ee in tree, ai in rain, oa in boat.',
        match: (l) => /^Lesson 4\b/.test(l.section || ''),
      },
      {
        name: 'Unit 2 · Consonant blends',
        detail: 'Blends keep both sounds: st in star, fr in frog. Include L, R and S families, final blends and three-letter blends such as str and spl.',
        match: (l) => /^Lesson (5|7)\b/.test(l.section || '') || /blend/i.test(l.title || '') || /^(sc|sk|sl|sm)\b/i.test(l.title || ''),
      },
      {
        name: 'Unit 3 · Consonant digraphs',
        detail: 'Two letters make one new sound: sh, ch, th, wh, ph and gh. Say one sound, not two letters.',
        match: (l) => /^Lesson 6\b/.test(l.section || '') || /digraph/i.test(l.title || '') || /^(ch|sh|th|wh|ph|gh)\b/i.test(l.title || ''),
      },
    ],
    script: [
      { say: 's and h work together. sh, like ship. Say /sh/.', sayText: 's and h work together. shh, like ship. Say shh.', tip: 'Hold your finger to your lips for /sh/ so children feel the quiet sound.' },
      { say: 'Blend it fast: s-t-o-p, stop.', sayText: 'Blend it fast: sss, tuh, awe, puh. Stop.', tip: 'Model it twice slowly, then once at normal speed.' },
      { say: 'Change the first sound: cat, hat, sat. What stayed the same?', tip: 'Word chains build flexibility with sounds.' },
      { say: 'Which blend starts the word frog? fr — frog.', sayText: 'Which blend starts the word frog? fff, ruh. Frog.', tip: 'Name both sounds in the blend: /f/ /r/.' },
    ],
    games: [
      { id: 'blend', how: 'Hear sounds one by one, then pick the word.' },
      { id: 'builders', how: 'Build and read words with blocks.' },
      { id: 'sightwords', how: 'Build quick word recognition.' },
      { id: 'rhyme', how: 'Hear word families and patterns.' },
      { id: 'bubbles', how: 'Fast letter and pattern review.' },
    ],
    checkIds: ['blends', 'digraphs'],
    mastery: [
      'Reads 20 one-syllable words with blends and digraphs at 90% accuracy.',
      'Reads a short decodable sentence with three or more words.',
      'Says each digraph as one sound, not two letters.',
      'Earns 2 of 3 stars on the checks for Consonant Blends and Digraphs: sh, ch, th, wh, ph, gh.',
    ],
    support: [
      'Avoid adding a vowel inside a blend: say /st/, not “suh-tuh”.',
      'Color-code the blend or digraph in the word before reading it.',
      'Use word chains (cat → hat → hit → sit) for quick success.',
      'Let the child hear the slow voice, then read the word again.',
    ],
    home: 'Send home five words for the week. Ask families to read each word twice and talk about the blend or digraph they see. Ten happy minutes is plenty.',
    student: {
      mission: 'Read vowel teams, blends and digraphs with speed and care.',
      steps: [
        'Say two letters as one sound: sh, ch, th.',
        'Read a vowel team: ee in tree, ai in rain.',
        'Blend a blend: s-t-o-p → stop.',
        'Read a short sentence on your own.',
      ],
      words: ['ship', 'chat', 'tree', 'rain', 'boat', 'stop', 'frog', 'star'],
      cheer: 'Great reading! Find the team or blend in the next word.',
      funFact: 'Two letters can work as a team. sh makes one quiet sound, not two.',
    },
    parent: {
      steps: [
        'Pick 5 words for the week.',
        'Read each word twice together.',
        'Ask: “What team or blend do you see?”',
        'Play one game for 5 minutes.',
      ],
      tips: [
        'Say /st/ as one smooth blend, not “suh-tuh”.',
        'Underline the team or blend before reading.',
        'Let your child hear the slow voice, then read again.',
      ],
      watch: [
        'Reads 20 words with blends and digraphs at 90% accuracy.',
        'Reads a short sentence with 3 or more words.',
        'Says each digraph as one sound.',
      ],
    },
    quick: {
      student: [
        'Find a word with sh in a book. Say /sh/ together.',
        'Change cat to hat to sat. Say what stayed the same.',
        'Read 3 words with a blend: stop, frog, star.',
      ],
      teacher: [
        'Sort 6 words into sh, ch and th groups.',
        'Say a blend slowly: /f/ /r/ /o/ /g/. Children blend it.',
        'Dictate 3 words with blends. Children write the blend in a new color.',
      ],
      parent: [
        'Stick notes on 3 things in the kitchen and read the labels.',
        'Play “finish the word”: tr-ee, st-ar.',
        'Read the same short sentence twice: once slow, once smooth.',
      ],
    },
  },
  {
    id: 'advanced',
    name: 'Advanced Program',
    short: 'Advanced',
    emoji: '🏆',
    step: 'Step 3',
    ages: 'Ages 6–8+ · Grade 1 to Grade 3 and beyond',
    weeks: '8–12 weeks',
    tint: '#E9E1FF',
    ink: '#4526B8',
    accent: '#7C5CFF',
    tagline: 'Silent letters, endings and longer words.',
    summary: 'The Advanced Program teaches the parts of words that hide or change sounds: silent letters, vowel combinations, consonant -le endings and suffixes. Children read longer words, learn how endings change meaning, and finish with a mixed review.',
    whoFor: [
      'Children who read blends and digraphs and are ready for longer words.',
      'Children in Grade 1 to Grade 3, and older readers who need a clear review.',
      'Children who can sound out short words but skip or guess word endings.',
    ],
    outcomes: [
      'Read silent letter groups such as kn, wr, gn and mb.',
      'Read vowel combinations such as au, aw, oi, oy, ou, ow, oo and igh.',
      'Read consonant -le endings (table, little) and common suffixes (-ing, -ed, -er, -est).',
      'Read two-syllable words and talk about what a short passage means.',
    ],
    units: [
      {
        name: 'Unit 1 · Silent letter groups',
        detail: 'One letter hides. k-n says /n/ in knife. w-r says /r/ in write.',
        match: (l) => /^Lesson 8\b/.test(l.section || '') || /silent/i.test(l.title || ''),
      },
      {
        name: 'Unit 2 · Vowel combinations',
        detail: 'Vowels can make new sounds together: au, aw, oi, oy, ou, ow, oo, igh, ew.',
        match: (l) => /^Lesson 9\b/.test(l.section || ''),
      },
      {
        name: 'Unit 3 · Consonant -le endings',
        detail: 'A consonant plus -le at the end says /əl/: ta-ble, lit-tle, sim-ple.',
        match: (l) => /^Lesson 10\b/.test(l.section || '') || /-le ending/i.test(l.title || ''),
      },
      {
        name: 'Unit 4 · Suffixes and word endings',
        detail: 'Endings change a word: jump → jumping, play → played. Match -ing, -ang, -ung and -ong too.',
        match: (l) => /^Lesson 11\b/.test(l.section || '') || /suffix|ending|ing, ang/i.test(l.title || ''),
      },
    ],
    script: [
      { say: 'k-n: the k hides. Say /n/ — knife.', sayText: 'k, n. The k hides. Say nnn. Knife.', tip: 'Show the word, cover the silent letter, then read it.' },
      { say: 'jump plus ing makes jumping. Add -ing and keep the base word.', tip: 'Clap the syllables: jump-ing.' },
      { say: 'Table ends in consonant -le. Read the parts: ta-ble.', tip: 'Split the word before the consonant and -le.' },
      { say: 'Read the sentence. Now tell me what happened in your own words.', tip: 'Comprehension is the goal of every decoding skill.' },
    ],
    games: [
      { id: 'builders', how: 'Build longer words and endings with blocks.' },
      { id: 'sightwords', how: 'Read high-frequency words on sight.' },
      { id: 'blend', how: 'Blend sounds into longer words.' },
      { id: 'rhyme', how: 'Hear how endings change words.' },
      { id: 'memory', how: 'Review patterns and clues.' },
    ],
    checkIds: ['endings', 'review'],
    mastery: [
      'Reads two-syllable words with -le, -ing and silent letters.',
      'Reads -ing, -ang, -ung and -ong words correctly.',
      'Earns 2 of 3 stars on the checks for Silent Letters & Word Endings and Big Review.',
      'Reads a short passage aloud with 90% accuracy and can retell it.',
    ],
    support: [
      'Box the suffix or the -le ending before reading the word.',
      'Teach one rule at a time and review it for three days.',
      'Use decodable sentences, not guessing from pictures.',
      'Re-read the same short text three times to build fluency.',
    ],
    home: 'Send home a short list of words with the week’s ending. Ask families to read them aloud and clap the syllables. Read a short decodable sentence together.',
    student: {
      mission: 'Read longer words with silent letters, endings and -le.',
      steps: [
        'Spot the silent letter: k-n → /n/ in knife.',
        'Read the ending: jump + ing → jumping.',
        'Split the word: ta-ble, lit-tle.',
        'Read a short passage and tell what happened.',
      ],
      words: ['knife', 'write', 'table', 'little', 'jumping', 'played', 'coin', 'loud'],
      cheer: 'Big reader move! Split the word and read the parts.',
      funFact: 'Some letters hide. In knife, the k is silent and the n does the work.',
    },
    parent: {
      steps: [
        'Pick 5 words with this week’s ending.',
        'Cover the silent letter or box the suffix.',
        'Clap the syllables: jump-ing, ta-ble.',
        'Read one short sentence together.',
      ],
      tips: [
        'Teach one rule at a time for three days.',
        'Ask your child to tell the sentence in their own words.',
        'Re-read the same short text three times.',
      ],
      watch: [
        'Reads two-syllable words with -le, -ing and silent letters.',
        'Reads -ing, -ang, -ung and -ong words.',
        'Reads a short passage with 90% accuracy and can retell it.',
      ],
    },
    quick: {
      student: [
        'Read 3 words with a silent letter: knife, write, lamb.',
        'Split these words: ta-ble, lit-tle, sim-ple.',
        'Read a sentence. Tell it in your own words.',
      ],
      teacher: [
        'Box the suffix in 4 words before reading.',
        'Sort words by ending: -ing, -ed, -er, -est.',
        'Read a short passage twice. Ask for a one-sentence retell.',
      ],
      parent: [
        'Clap the parts of table, little and simple.',
        'Play “add -ing”: jump → jumping, play → playing.',
        'Read one sentence together and retell it.',
      ],
    },
  },
];

export const MANUAL_ROLES = [
  { id: 'student', name: 'Student', emoji: '🎒', blurb: 'Play, hear and practice.', tagline: 'Your mission, words and games.' },
  { id: 'teacher', name: 'Teacher', emoji: '🍎', blurb: 'Plan, teach and check.', tagline: 'Scripts, routine, games and mastery checks.' },
  { id: 'parent', name: 'Parent', emoji: '🏡', blurb: 'Help at home in 5 minutes.', tagline: 'A simple home plan, words and tips.' },
];

export const PROGRAM_BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));
export function programById(id) { return PROGRAM_BY_ID[id] || PROGRAMS[0]; }

// Learn-path sections map to programs for the student dashboard.
export const LEARN_TO_PROGRAM = {
  alphabet: 'basic',
  vowels: 'basic',
  blends: 'mid',
  digraphs: 'mid',
  endings: 'advanced',
  review: 'advanced',
};

export const LESSON_ROUTINE = [
  { time: '3 min', step: 'Warm-up review', what: 'Review 3 to 5 earlier sounds or words with the chart, Memory Match or Star Letters.' },
  { time: '4 min', step: 'Teach the new sound', what: 'Show the letter or pattern. Say the clue or rule. Model the sound once. Check every child says it back.' },
  { time: '5 min', step: 'Blend and build', what: 'Model blending sounds into words. Build or write the words. Read together, then read alone.' },
  { time: '5 min', step: 'Practice with a game', what: 'Choose one game for the skill. Watch and listen. Note the children who need re-teaching.' },
  { time: '2 min', step: 'Check and praise', what: 'Use the fun check or a quick show-me card. Praise effort. Give one clear next step.' },
  { time: '1 min', step: 'Home link', what: 'Say the home practice line. Send the clue words or word list home.' },
];

// Short placement rows for the printable teacher checklist.
export const PLACEMENT_GUIDE_HINT = [
  ['Can say fewer than 20 letter sounds, or cannot match letters to picture clues.', 'Basic · start at the beginning'],
  ['Knows the letters but not the short vowels or blending.', 'Basic · short and long vowels'],
  ['Blends simple words and knows short vowels, but needs blends or digraphs.', 'Mid-Level · start at the beginning'],
  ['Reads blends and digraphs, but misses endings and longer words.', 'Advanced · start at the beginning'],
  ['Reads two-syllable words already.', 'Advanced · Big Review, then short passages'],
];

// Starting lesson names for the placement guide, taken from the lesson list.
export function placementGuideNames(lessons) {
  const basic = lessonsForProgram(lessons, 'basic');
  const mid = lessonsForProgram(lessons, 'mid');
  const adv = lessonsForProgram(lessons, 'advanced');
  const vowels = basic.find((l) => /^Lesson 2\b/.test(l.section || '')) || basic.find((l) => /short and long/i.test(l.title));
  return {
    basicFirst: basic[0] ? basic[0].title : '',
    basicVowels: vowels ? vowels.title : '',
    midFirst: mid[0] ? mid[0].title : '',
    advFirst: adv[0] ? adv[0].title : '',
  };
}

// Placement guide for the member manual. Lesson names fill in from the lesson list.
export function placementGuide(lessons) {
  const n = placementGuideNames(lessons || []);
  return [
    { test: 'Can the child say fewer than 20 letter sounds, or not match letters to picture clues?', place: 'basic', text: n.basicFirst ? `Start at the beginning: Basic Program, ${n.basicFirst}.` : 'Start at the beginning: Basic Program, Lesson 1.' },
    { test: 'Does the child know letters but not the short vowels or blending?', place: 'basic', text: n.basicVowels ? `Basic Program, start with ${n.basicVowels}.` : 'Basic Program, start with Short and Long Vowels.' },
    { test: 'Can the child blend simple words and knows short vowels, but needs blends or digraphs?', place: 'mid', text: n.midFirst ? `Mid-Level Program, start with ${n.midFirst}.` : 'Mid-Level Program, start with Long Vowel Teams.' },
    { test: 'Can the child read blends and digraphs, but misses endings and longer words?', place: 'advanced', text: n.advFirst ? `Advanced Program, start with ${n.advFirst}.` : 'Advanced Program, start with Silent Letter Groups.' },
    { test: 'Can the child read two-syllable words already?', place: 'advanced', text: 'Advanced Program and Big Review, then build fluency with short passages.' },
  ];
}

const JUNK_LESSON = /^(sample vid|vimeo|test jj)$/i;

// The same program split the API uses for reports.
export function programForLesson(lesson) {
  const sec = lesson.section || '';
  const title = (lesson.title || '').trim();
  if (JUNK_LESSON.test(title)) return null;
  if (/^Lesson 12\b/.test(sec)) return null;
  if (/^Lesson (1|2|3)\b/.test(sec)) return 'basic';
  if (/^Lesson (4|5|6|7)\b/.test(sec)) return 'mid';
  if (/^Lesson (8|9|10|11)\b/.test(sec)) return 'advanced';
  if (/soft/i.test(title)) return 'basic';
  if (/ing, ang|silent|suffix|ending|-ie/i.test(title)) return 'advanced';
  if (/blend|digraph|^(ch|sh|th|wh|ph|gh|sc|sk|sl|sm)\b/i.test(title)) return 'mid';
  return 'basic';
}

export function lessonsForProgram(lessons, id) {
  return (lessons || []).filter((l) => programForLesson(l) === id);
}

// Group a program's lessons under its manual units (unmatched lessons go last).
export function unitsWithLessons(program, lessons) {
  const used = new Set();
  const groups = program.units.map((u) => {
    const items = (lessons || []).filter((l) => {
      if (used.has(l.id)) return false;
      if (!u.match(l)) return false;
      used.add(l.id);
      return true;
    });
    return { name: u.name, detail: u.detail, lessons: items };
  });
  const rest = (lessons || []).filter((l) => !used.has(l.id));
  if (rest.length) groups.push({ name: 'More practice', detail: 'Extra review from the SenseAble program.', lessons: rest });
  return groups;
}
