// SenseAble Phonics — printable practice sheets for every program lesson.
// Reads the same content as the lesson pages (js/lesson-content.js).
import { $, h, LETTERS } from './kit.js';
import { LESSON_TITLES, lessonContent } from './lesson-content.js';

const view = $('#wsView');

function sheet(title, content, index) {
  const words = content.words || [];
  const sentences = content.sentences || [];
  return h('article', { class: 'ws-sheet' },
    h('header', { class: 'ws-head' },
      h('span', { class: 'ws-brand' }, 'SenseAble Phonics · Practice sheet'),
      h('span', { class: 'ws-num' }, `Sheet ${index + 1} of ${LESSON_TITLES.length}`)
    ),
    h('h1', { class: 'ws-title' }, title),
    h('div', { class: 'ws-rule' },
      h('b', null, 'The rule'),
      h('p', null, content.rule)
    ),
    h('h2', null, '1. Read the words'),
    h('div', { class: 'ws-words' }, ...words.map((w) => h('span', { class: 'ws-word' }, w))),
    h('h2', null, '2. Read the sentences'),
    h('ul', { class: 'ws-sentences' }, ...sentences.map((s) => h('li', null, s))),
    h('h2', null, '3. Write the words'),
    h('div', { class: 'ws-lines' }, ...words.slice(0, 3).map(() => h('span', { class: 'ws-line' })))
  );
}

function render() {
  view.classList.remove('mb-loading');
  const sheets = [];
  LESSON_TITLES.forEach((title, i) => {
    const content = lessonContent(title);
    if (content) sheets.push(sheet(title, content, i));
  });
  view.replaceChildren(
    h('p', { class: 'ws-count no-print' }, `${sheets.length} practice sheets, one for each program lesson.`),
    ...sheets
  );
}

const btn = $('#wsPrint');
if (btn) btn.addEventListener('click', () => window.print());
render();
