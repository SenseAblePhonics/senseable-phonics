// Missing Letter (2D) — pick the letter that is missing from the word.
// Phonics: hear the word, see the sounds and choose the letter that fits.
import { h, shuffle, pick, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const WORDS = [
  { w: 'cat', e: '🐱' }, { w: 'dog', e: '🐶' }, { w: 'sun', e: '☀️' }, { w: 'bus', e: '🚌' },
  { w: 'hat', e: '🎩' }, { w: 'pig', e: '🐷' }, { w: 'cup', e: '🥤' }, { w: 'bed', e: '🛏️' },
  { w: 'fox', e: '🦊' }, { w: 'map', e: '🗺️' }, { w: 'net', e: '🥅' }, { w: 'jog', e: '🏃' },
  { w: 'ship', e: '🚢' }, { w: 'fish', e: '🐟' }, { w: 'frog', e: '🐸' }, { w: 'star', e: '⭐' },
  { w: 'moon', e: '🌙' }, { w: 'cake', e: '🎂' }, { w: 'tree', e: '🌳' }, { w: 'drum', e: '🥁' },
  { w: 'cheese', e: '🧀' }, { w: 'chair', e: '🪑' }, { w: 'whale', e: '🐳' }, { w: 'phone', e: '📞' },
];
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

const CSS = `
.ms-wrap { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; padding:84px 16px 22px;
  background: radial-gradient(58% 55% at 50% 26%, #3A1E7A 0%, #1B0F3B 60%, #0E0824 100%); }
.ms-card { display:flex; flex-direction:column; align-items:center; gap:12px; }
.ms-emoji { font-size: clamp(3.6rem, 12vw, 5.6rem); line-height:1; }
.ms-word { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; }
.ms-tile { width: clamp(48px, 12vw, 74px); height: clamp(56px, 14vw, 84px); display:grid; place-items:center;
  font-family:var(--font-display); font-weight:800; font-size: clamp(1.9rem, 5.5vw, 3rem); line-height:1;
  background:#FFF8EF; color:#1F2A57; border:3px solid #1C0F3A; border-radius:18px; box-shadow:5px 5px 0 #1C0F3A; text-transform:uppercase; }
.ms-tile.blank { background:#FFE08A; border-style:dashed; color:#8A5A00; }
.ms-opts { display:grid; grid-template-columns: repeat(3, minmax(72px, 110px)); gap:12px; justify-content:center; margin-top:6px; }
.ms-opt { font-family:var(--font-display); font-weight:800; font-size: clamp(1.7rem, 5vw, 2.4rem); line-height:1; padding:14px 0 12px;
  border-radius:20px; border:2.5px solid #1C0F3A; background:#FFF8EF; color:#1F2A57; cursor:pointer; box-shadow:5px 5px 0 #1C0F3A;
  text-transform:uppercase; transition: transform .12s ease, box-shadow .12s ease, background .15s ease; }
.ms-opt:hover:not([disabled]) { transform: translate(-2px,-2px); box-shadow:7px 7px 0 #1C0F3A; }
.ms-opt:active:not([disabled]) { transform: translate(2px,2px); box-shadow:2px 2px 0 #1C0F3A; }
.ms-opt.good { background:#00BFA6; animation: sfGood .45s ease; }
.ms-opt.bad { background:#FF5B2E; opacity:.75; animation: gShake .36s ease; }
.ms-opt[disabled] { cursor: default; }
.ms-hear { background:#38BDF8; }
@keyframes sfGood { 0% { transform: scale(1); } 45% { transform: scale(1.16) rotate(-3deg); } 100% { transform: scale(1); } }
@media (max-width: 520px) { .ms-opts { grid-template-columns: repeat(3, 1fr); } .ms-tile { width:44px; height:52px; } }
`;

export default {
  id: 'missing',
  title: 'Missing Letter',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'ms-wrap' });
    const prompt = h('div', { class: 'g-prompt' }, 'Which letter is missing?', h('small', {}, 'Listen to the word, then tap the letter that fits'));
    const scoreEl = h('span', {}, '0');
    const hud = h('div', { class: 'g-hud' }, prompt, h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl));
    const emojiEl = h('div', { class: 'ms-emoji' }, '🐱');
    const wordEl = h('div', { class: 'ms-word' });
    const hearBtn = h('button', { class: 'g-btn g-btn--sm ms-hear', type: 'button' }, '🔊 Hear the word');
    const optsEl = h('div', { class: 'ms-opts' });
    const msg = h('div', { class: 'g-msg' }, 'Yes!');
    wrap.append(h('div', { class: 'ms-card' }, emojiEl, wordEl), hearBtn, optsEl);
    stage.append(style, hud, wrap, msg);

    const ROUNDS = 8;
    let round = 0;
    let score = 0;
    let locked = false;
    let alive = true;
    let target = null;
    let missingIndex = 0;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    function announce() {
      if (target) speak(`Find the missing letter. ${target.w}. ${target.w}.`, { rate: 0.84 });
    }
    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }
    function finish() {
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🏆'),
        h('h3', { class: 'g-title' }, score >= ROUNDS - 2 ? 'Word wizard!' : 'Nice try!'),
        h('p', { class: 'g-text' }, `You found ${score} of ${ROUNDS} missing letters.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: restart }, 'Play again')
      );
      wrap.append(h('div', { class: 'g-layer' }, panel));
      if (score >= ROUNDS - 2) { sfx('win'); confetti(stage, 90); } else sfx('lose');
    }
    function nextRound() {
      if (round >= ROUNDS) { finish(); return; }
      locked = false;
      target = pick(WORDS);
      missingIndex = Math.floor(Math.random() * target.w.length);
      const missing = target.w[missingIndex];
      emojiEl.textContent = target.e;
      wordEl.innerHTML = '';
      [...target.w].forEach((ch, i) => {
        wordEl.append(h('span', { class: 'ms-tile' + (i === missingIndex ? ' blank' : '') }, i === missingIndex ? '?' : ch));
      });
      const others = shuffle(ALPHABET.filter((c) => c !== missing)).slice(0, 2);
      const choices = shuffle([missing, ...others]);
      optsEl.innerHTML = '';
      choices.forEach((letter) => {
        const b = h('button', { class: 'ms-opt', type: 'button', 'aria-label': `Letter ${letter.toUpperCase()}`, onclick: () => choose(b, letter, missing) }, letter);
        optsEl.append(b);
      });
      round++;
      later(announce, round > 1 ? 350 : 0);
    }
    function choose(btn, letter, missing) {
      if (locked) return;
      locked = true;
      if (letter === missing) {
        btn.classList.add('good');
        score++;
        scoreEl.textContent = String(score);
        recordTry(missing.toUpperCase(), true);
        sfx('correct');
        showMsg(`${praise()} ${target.w} is complete`, 'good');
        wordEl.children[missingIndex].textContent = missing;
        wordEl.children[missingIndex].classList.remove('blank');
        speak(`${target.w}! Well done.`, { rate: 0.86 });
        confetti(stage, 26);
        later(nextRound, 1300);
      } else {
        btn.classList.add('bad');
        btn.disabled = true;
        recordTry(missing.toUpperCase(), false);
        sfx('wrong');
        showMsg('Almost! Listen again', 'bad');
        speak(`Listen again. ${target.w}.`, { rate: 0.84 });
        later(() => {
          [...optsEl.children].forEach((c) => {
            if (c.getAttribute('aria-label') === 'Letter ' + missing.toUpperCase()) c.classList.add('good');
          });
        }, 650);
        later(nextRound, 1700);
      }
    }
    function restart() {
      wrap.querySelector('.g-layer')?.remove();
      round = 0; score = 0; scoreEl.textContent = '0'; locked = false;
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
