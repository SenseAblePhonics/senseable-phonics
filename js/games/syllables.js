// Syllable Clap (2D) — hear a word, then pick how many claps (syllables) it has.
// Phonological awareness: hearing the parts inside words.
import { h, shuffle, pick, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise } from '../learning.js';

const WORDS = [
  { w: 'cat', n: 1, e: '🐱' }, { w: 'sun', n: 1, e: '☀️' }, { w: 'tree', n: 1, e: '🌳' }, { w: 'ship', n: 1, e: '🚢' },
  { w: 'fish', n: 1, e: '🐟' }, { w: 'cake', n: 1, e: '🎂' }, { w: 'dog', n: 1, e: '🐶' }, { w: 'moon', n: 1, e: '🌙' },
  { w: 'apple', n: 2, e: '🍎' }, { w: 'pencil', n: 2, e: '✏️' }, { w: 'rabbit', n: 2, e: '🐰' }, { w: 'magnet', n: 2, e: '🧲' },
  { w: 'table', n: 2, e: '🪑' }, { w: 'kitten', n: 2, e: '🐱' }, { w: 'rocket', n: 2, e: '🚀' }, { w: 'button', n: 2, e: '🔘' },
  { w: 'elephant', n: 3, e: '🐘' }, { w: 'banana', n: 3, e: '🍌' }, { w: 'computer', n: 3, e: '💻' }, { w: 'umbrella', n: 3, e: '☂️' },
  { w: 'butterfly', n: 3, e: '🦋' }, { w: 'dinosaur', n: 3, e: '🦕' }, { w: 'octopus', n: 3, e: '🐙' }, { w: 'tomato', n: 3, e: '🍅' },
];

const CSS = `
.sy-wrap { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; padding:84px 16px 22px;
  background: radial-gradient(58% 55% at 50% 28%, #0F5C6B 0%, #0C2740 62%, #08131F 100%); }
.sy-card { display:flex; flex-direction:column; align-items:center; gap:10px; }
.sy-emoji { font-size: clamp(3.8rem, 12vw, 5.8rem); line-height:1; }
.sy-word { font-family:var(--font-display); font-weight:800; font-size: clamp(2rem, 7vw, 3.4rem); line-height:1; color:#FFF8EF; text-align:center; }
.sy-opts { display:grid; grid-template-columns: repeat(3, minmax(84px, 140px)); gap:14px; justify-content:center; margin-top:6px; }
.sy-opt { display:flex; flex-direction:column; align-items:center; gap:6px; padding:16px 10px 14px; border-radius:22px;
  border:2.5px solid #1C0F3A; background:#FFF8EF; color:#1F2A57; cursor:pointer; box-shadow:5px 5px 0 #1C0F3A;
  font-family:var(--font-display); font-weight:800; font-size:1.2rem;
  transition: transform .12s ease, box-shadow .12s ease, background .15s ease; }
.sy-opt b { font-size: clamp(1.9rem, 5vw, 2.6rem); line-height:1; }
.sy-opt small { font-family:var(--font-body); font-weight: 800; font-size: .78rem; color: var(--ink-soft); }
.sy-opt:hover:not([disabled]) { transform: translate(-2px,-2px); box-shadow:7px 7px 0 #1C0F3A; }
.sy-opt:active:not([disabled]) { transform: translate(2px,2px); box-shadow:2px 2px 0 #1C0F3A; }
.sy-opt.good { background:#00BFA6; animation: sfGood .45s ease; }
.sy-opt.bad { background:#FF5B2E; opacity:.75; animation: gShake .36s ease; }
.sy-opt[disabled] { cursor: default; }
.sy-hear { background:#FFC53D; }
@keyframes sfGood { 0% { transform: scale(1); } 45% { transform: scale(1.16) rotate(-3deg); } 100% { transform: scale(1); } }
@media (max-width: 520px) { .sy-opts { grid-template-columns: repeat(3, 1fr); gap:10px; } .sy-opt { padding:12px 6px; } }
`;

export default {
  id: 'syllables',
  title: 'Syllable Clap',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'sy-wrap' });
    const prompt = h('div', { class: 'g-prompt' }, 'How many claps are in the word?', h('small', {}, 'Clap the word out loud, then tap a number'));
    const scoreEl = h('span', {}, '0');
    const hud = h('div', { class: 'g-hud' }, prompt, h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl));
    const emojiEl = h('div', { class: 'sy-emoji' }, '🍎');
    const wordEl = h('div', { class: 'sy-word' }, 'apple');
    const hearBtn = h('button', { class: 'g-btn g-btn--sm sy-hear', type: 'button' }, '🔊 Hear the word');
    const optsEl = h('div', { class: 'sy-opts' });
    const msg = h('div', { class: 'g-msg' }, 'Yes!');
    wrap.append(h('div', { class: 'sy-card' }, emojiEl, wordEl), hearBtn, optsEl);
    stage.append(style, hud, wrap, msg);

    const ROUNDS = 8;
    const LABELS = ['one clap', 'two claps', 'three claps'];
    let round = 0;
    let score = 0;
    let locked = false;
    let alive = true;
    let target = null;
    let lastWord = '';
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    function announce() {
      if (target) speak(`How many claps? ${target.w}. ${target.w}.`, { rate: 0.82 });
    }
    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }
    function finish() {
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '👏'),
        h('h3', { class: 'g-title' }, score >= ROUNDS - 2 ? 'Clap champion!' : 'Nice try!'),
        h('p', { class: 'g-text' }, `You counted ${score} of ${ROUNDS} words.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: restart }, 'Play again')
      );
      wrap.append(h('div', { class: 'g-layer' }, panel));
      if (score >= ROUNDS - 2) { sfx('win'); confetti(stage, 90); } else sfx('lose');
    }
    function nextRound() {
      if (round >= ROUNDS) { finish(); return; }
      locked = false;
      target = pick(WORDS);
      let guard = 0;
      while (target.w === lastWord && guard++ < 8) target = pick(WORDS);
      lastWord = target.w;
      emojiEl.textContent = target.e;
      wordEl.textContent = target.w;
      optsEl.innerHTML = '';
      shuffle([1, 2, 3]).forEach((n) => {
        const b = h('button', { class: 'sy-opt', type: 'button', 'aria-label': `${n} ${n === 1 ? 'clap' : 'claps'}`, onclick: () => choose(b, n, target) },
          h('b', null, String(n)),
          h('small', null, LABELS[n - 1])
        );
        optsEl.append(b);
      });
      round++;
      later(announce, round > 1 ? 350 : 0);
    }
    function choose(btn, n, word) {
      if (locked) return;
      locked = true;
      const claps = '👏'.repeat(word.n);
      if (n === word.n) {
        btn.classList.add('good');
        score++;
        scoreEl.textContent = String(score);
        sfx('correct');
        showMsg(`${praise()} ${word.w} has ${LABELS[word.n - 1]}`, 'good');
        speak(`${word.w}. ${LABELS[word.n - 1]}!`, { rate: 0.84 });
        confetti(stage, 26);
        later(nextRound, 1300);
      } else {
        btn.classList.add('bad');
        btn.disabled = true;
        sfx('wrong');
        showMsg(`Almost! ${word.w} has ${LABELS[word.n - 1]} ${claps}`, 'bad');
        speak(`Listen again. ${word.w}. ${LABELS[word.n - 1]}.`, { rate: 0.8 });
        later(() => {
          const idx = word.n - 1;
          const good = optsEl.children[idx];
          if (good) good.classList.add('good');
        }, 650);
        later(nextRound, 1800);
      }
    }
    function restart() {
      wrap.querySelector('.g-layer')?.remove();
      round = 0; score = 0; scoreEl.textContent = '0'; locked = false; lastWord = '';
      nextRound();
    }
    hearBtn.addEventListener('click', announce);
    nextRound();

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      stopSpeech();
      style.remove();
    };
  },
};
