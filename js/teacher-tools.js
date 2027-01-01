// SenseAble Phonics — printable classroom tools for teachers.
import { $, h } from './kit.js';
import { PLACEMENT_GUIDE_HINT } from './manual-data.js';

const view = $('#toolsView');

function sheet(title, subtitle, kids) {
  return h('article', { class: 'ws-sheet tool-sheet' },
    h('header', { class: 'ws-head' },
      h('span', { class: 'ws-brand' }, 'SenseAble Phonics · Teacher tool'),
      h('span', { class: 'ws-num' }, 'Free to copy for your class')
    ),
    h('h1', { class: 'ws-title' }, title),
    subtitle ? h('p', { class: 'tool-sub' }, subtitle) : null,
    ...kids
  );
}

function line() { return h('span', { class: 'ws-line' }); }

function lessonPlan() {
  const routine = [
    ['3 min', 'Warm-up review', 'Review 3 to 5 earlier sounds or words with the chart, Memory Match or Star Letters.'],
    ['4 min', 'Teach the new sound', 'Show the letter or pattern. Say the clue or rule. Model the sound once. Check every child says it back.'],
    ['5 min', 'Blend and build', 'Model blending sounds into words. Build or write the words. Read together, then read alone.'],
    ['5 min', 'Practice with a game', 'Choose one game for the skill. Watch and listen. Note the children who need re-teaching.'],
    ['2 min', 'Check and praise', 'Use the fun check or a quick show-me card. Praise effort. Give one clear next step.'],
    ['1 min', 'Home link', 'Say the home practice line. Send the clue words or word list home.'],
  ];
  return sheet('Weekly lesson plan', 'One page for a week of small-group lessons. Write one lesson in each box.', [
    h('div', { class: 'tool-meta' },
      h('p', null, 'Teacher: ______________________________'),
      h('p', null, 'Group: ______________________   Week of: ______________'),
      h('p', null, 'Program: Basic / Mid-Level / Advanced')
    ),
    h('div', { class: 'tool-week' },
      ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) =>
        h('div', { class: 'tool-day' },
          h('b', null, day),
          h('span', null, 'Sound or rule:'),
          line(),
          h('span', null, 'Words:'),
          line(),
          h('span', null, 'Game:'),
          line(),
          h('span', null, 'Note:'),
          line()
        )
      )
    ),
    h('h2', null, 'The 20-minute lesson routine'),
    h('table', { class: 'tool-table' },
      h('thead', null, h('tr', null, h('th', null, 'Time'), h('th', null, 'Step'), h('th', null, 'What to do'))),
      h('tbody', null, ...routine.map((r) => h('tr', null, h('td', null, r[0]), h('td', null, h('b', null, r[1])), h('td', null, r[2]))))
    )
  ]);
}

function parentLetter() {
  return sheet('Note home to families', 'Fill in the blanks. Send it home with the week’s words or practice sheet.', [
    h('p', { class: 'tool-big' }, 'Dear Family,'),
    h('p', { class: 'tool-para' }, 'This week in reading we learned:'),
    line(), line(),
    h('p', { class: 'tool-para' }, 'We read these words:'),
    line(), line(),
    h('p', { class: 'tool-para' }, 'A game to try at home (free in the browser):'),
    line(),
    h('p', { class: 'tool-para' }, 'Five happy minutes a day is plenty. Say the clue and the sound together, then let your child play. Praise every try.'),
    h('p', { class: 'tool-para' }, 'Your child’s member login is on their login card. Print a practice sheet at senseable.com/worksheets.'),
    h('div', { class: 'tool-sign' },
      h('p', null, 'With thanks,'),
      line(),
      h('p', null, 'Teacher: ______________________________   Date: ______________')
    )
  ]);
}

function classChart() {
  const rows = Array.from({ length: 10 }, () => h('tr', null,
    h('td', null, ' '), h('td', null, ' '), h('td', null, ' '), h('td', null, ' '), h('td', null, ' ')
  ));
  return sheet('Class progress chart', 'Write your class list here. Update it each week. The member area saves the same numbers for you.', [
    h('table', { class: 'tool-table tool-table--chart' },
      h('thead', null, h('tr', null,
        h('th', null, 'Student'), h('th', null, 'Letters played (of 26)'), h('th', null, 'Lessons done'),
        h('th', null, 'Check stars (of 18)'), h('th', null, 'Next step')
      )),
      h('tbody', null, ...rows)
    ),
    h('p', { class: 'tool-foot' }, 'Tip: open My class in the member area to see these numbers, email the report and invite parents.')
  ]);
}

function placement() {
  const rows = PLACEMENT_GUIDE_HINT.map((r) => h('tr', null,
    h('td', null, r[0]),
    h('td', null, h('b', null, r[1]))
  ));
  return sheet('Placement checklist', 'Ask these questions about one child. Use the first row that fits. When in doubt, start one step earlier.', [
    h('div', { class: 'tool-meta' }, h('p', null, 'Child: ______________________________   Date: ______________')),
    h('table', { class: 'tool-table tool-table--placement' },
      h('thead', null, h('tr', null, h('th', null, 'Tick'), h('th', null, 'What the child can do'), h('th', null, 'Start here'))),
      h('tbody', null, ...rows.map((tr) => h('tr', null, h('td', null, '☐'), tr.children[0], tr.children[1])))
    ),
    h('h2', null, 'Notes'),
    line(), line(), line()
  ]);
}

function loginCards() {
  const cards = Array.from({ length: 6 }, () =>
    h('div', { class: 'tool-card' },
      h('span', { class: 'tool-card-brand' }, 'SenseAble Phonics — Student login'),
      h('p', { class: 'tool-big' }, 'Go to senseable.com/student'),
      h('p', null, 'Name: ______________________________'),
      h('p', null, 'Username: __________________________'),
      h('p', null, 'Secret code: ________________________'),
      h('p', { class: 'tool-foot' }, 'Ask a grown-up to help you sign in.')
    )
  );
  return sheet('Student login cards', 'Print, cut and give one card to each child. Children sign in with a username and secret code. No email needed.', [
    h('div', { class: 'tool-cards' }, ...cards)
  ]);
}

function render() {
  view.classList.remove('mb-loading');
  view.replaceChildren(
    h('p', { class: 'ws-count no-print' }, '5 printable tools. Print one or print them all, then copy for your class.'),
    lessonPlan(), parentLetter(), classChart(), placement(), loginCards()
  );
}

const btn = $('#toolsPrint');
if (btn) btn.addEventListener('click', () => window.print());
render();
