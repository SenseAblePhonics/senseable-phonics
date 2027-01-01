// SenseAble Phonics — short sight-word lessons by level.
// Dolch sight words, grouped into 5 levels and 3 short lessons per level
// (15 lessons, 220 words). Each lesson uses the same page as a phonics lesson:
// sound, clue, rule, words, practice and sentences.

const RULE = 'Sight words are words we learn by heart. We do not sound them out. Look at the word. Say it. Spell it. Read it in a sentence.';

export const SIGHT_LEVELS = [
  {
    id: 'pre-primer',
    name: 'Pre-Primer',
    ages: 'Ages 4 to 5',
    emoji: '🪁',
    parts: [
      {
        words: ['a', 'and', 'away', 'big', 'blue', 'can', 'come', 'down', 'find', 'for', 'funny', 'go', 'help', 'here'],
        sentences: ['Come and see the big blue ball.', 'I can go down the hill.'],
      },
      {
        words: ['I', 'in', 'is', 'it', 'jump', 'little', 'look', 'make', 'me', 'my', 'not', 'one', 'play'],
        sentences: ['Look at me. I can play.', 'It is my one little cat.'],
      },
      {
        words: ['red', 'run', 'said', 'see', 'the', 'three', 'to', 'two', 'up', 'we', 'where', 'yellow', 'you'],
        sentences: ['Where are you? We see the red bus.', 'I see two yellow bugs up there.'],
      },
    ],
  },
  {
    id: 'primer',
    name: 'Primer',
    ages: 'Ages 5 to 6',
    emoji: '🎈',
    parts: [
      {
        words: ['all', 'am', 'are', 'at', 'ate', 'be', 'black', 'brown', 'but', 'came', 'did', 'do', 'eat', 'four', 'get', 'good', 'have'],
        sentences: ['We ate at four. It was good.', 'I have a black cat and a brown dog.'],
      },
      {
        words: ['he', 'into', 'like', 'must', 'new', 'no', 'now', 'on', 'our', 'out', 'please', 'pretty', 'ran', 'ride', 'saw', 'say', 'she'],
        sentences: ['Please say yes. Now go out and play.', 'She ran into the pretty new house.'],
      },
      {
        words: ['so', 'soon', 'that', 'there', 'they', 'this', 'too', 'under', 'want', 'was', 'well', 'went', 'what', 'white', 'who', 'will', 'with', 'yes'],
        sentences: ['What is that under the chair?', 'They went with us. We will be there soon.'],
      },
    ],
  },
  {
    id: 'grade-1',
    name: 'Grade 1',
    ages: 'Ages 6 to 7',
    emoji: '📗',
    parts: [
      {
        words: ['after', 'again', 'an', 'any', 'as', 'ask', 'by', 'could', 'every', 'fly', 'from', 'give', 'going', 'had', 'has'],
        sentences: ['We could fly from the top.', 'Every day I ask for a snack.'],
      },
      {
        words: ['her', 'him', 'his', 'how', 'just', 'know', 'let', 'live', 'may', 'of', 'old', 'once', 'open'],
        sentences: ['I know how to open it.', 'Once, an old man had a big red hat.'],
      },
      {
        words: ['over', 'put', 'round', 'some', 'stop', 'take', 'thank', 'them', 'then', 'think', 'walk', 'were', 'when'],
        sentences: ['Put some water in the cup, then stop.', 'Walk over to them and say thank you.'],
      },
    ],
  },
  {
    id: 'grade-2',
    name: 'Grade 2',
    ages: 'Ages 7 to 8',
    emoji: '📘',
    parts: [
      {
        words: ['always', 'around', 'because', 'been', 'before', 'best', 'both', 'buy', 'call', 'cold', 'does', "don't", 'fast', 'first', 'five', 'found'],
        sentences: ['I found five cold rocks around the lake.', "Call me first, because I always go fast."],
      },
      {
        words: ['gave', 'goes', 'green', 'its', 'made', 'many', 'off', 'or', 'pull', 'read', 'right', 'sing', 'sit', 'sleep', 'tell'],
        sentences: ['She gave me a green book. I read it right away.', 'Pull the rope, or sit here and sing.'],
      },
      {
        words: ['their', 'these', 'those', 'upon', 'us', 'use', 'very', 'wash', 'which', 'why', 'wish', 'work', 'would', 'write', 'your'],
        sentences: ['Which bus would you like to use?', 'Why do they wish for snow? Wash your hands first.'],
      },
    ],
  },
  {
    id: 'grade-3',
    name: 'Grade 3',
    ages: 'Ages 8 to 9',
    emoji: '📙',
    parts: [
      {
        words: ['about', 'better', 'bring', 'carry', 'clean', 'cut', 'done', 'draw', 'drink', 'eight', 'fall', 'far', 'full', 'got'],
        sentences: ['Bring a clean cup and cut the cake.', 'We got eight apples. Now we are full.'],
      },
      {
        words: ['grow', 'hold', 'hot', 'hurt', 'if', 'keep', 'kind', 'laugh', 'light', 'long', 'much', 'myself', 'never', 'only'],
        sentences: ['Hold the light so I can see.', 'If you are kind, we will laugh.'],
      },
      {
        words: ['own', 'pick', 'seven', 'shall', 'show', 'six', 'small', 'start', 'ten', 'today', 'together', 'try', 'warm'],
        sentences: ['Pick up seven small toys today.', 'Shall we start together? Try your best!'],
      },
    ],
  },
];

export const SIGHT_LESSONS = [];
SIGHT_LEVELS.forEach((level) => {
  level.parts.forEach((part, i) => {
    const n = i + 1;
    SIGHT_LESSONS.push({
      id: `sw-${level.id}-${n}`,
      levelId: level.id,
      levelName: level.name,
      levelAges: level.ages,
      levelEmoji: level.emoji,
      name: `${level.name} · Part ${n}`,
      title: `Sight Words · ${level.name} · Part ${n}`,
      rule: RULE,
      sound: 'Sight words',
      clue: '👀 Look · Say · Spell',
      words: part.words,
      sentences: part.sentences,
    });
  });
});

export function sightLesson(id) {
  return SIGHT_LESSONS.find((l) => l.id === id) || null;
}

export function sightLessonsForLevel(levelId) {
  return SIGHT_LESSONS.filter((l) => l.levelId === levelId);
}
