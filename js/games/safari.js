// Sound Safari (2D) — match each animal to its first sound.
import { h, shuffle, pick, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const ANIMALS = [
  { l: 'L', word: 'lion', emoji: '🦁' },
  { l: 'T', word: 'tiger', emoji: '🐯' },
  { l: 'M', word: 'monkey', emoji: '🐵' },
  { l: 'Z', word: 'zebra', emoji: '🦓' },
  { l: 'E', word: 'elephant', emoji: '🐘' },
  { l: 'F', word: 'frog', emoji: '🐸' },
  { l: 'B', word: 'bear', emoji: '🐻' },
  { l: 'P', word: 'penguin', emoji: '🐧' },
  { l: 'S', word: 'snake', emoji: '🐍' },
  { l: 'K', word: 'koala', emoji: '🐨' },
  { l: 'D', word: 'duck', emoji: '🦆' },
  { l: 'O', word: 'owl', emoji: '🦉' },
  { l: 'R', word: 'rabbit', emoji: '🐰' },
  { l: 'W', word: 'whale', emoji: '🐳' },
];

const CSS = `
.sf-wrap { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; padding:84px 16px 22px;
  background: radial-gradient(60% 55% at 50% 30%, #1E4D3F 0%, #12203A 60%, #0C1226 100%); }
.sf-card { width:min(210px, 38vw); aspect-ratio:1; border-radius:28px; background:#FFF8EF; border:3px solid #1C0F3A;
  box-shadow: 7px 7px 0 #1C0F3A; display:grid; place-items:center; font-size:clamp(4.2rem, 13vw, 6.2rem); line-height:1; position:relative; overflow:hidden; }
.sf-card::after { content:''; position:absolute; inset:0; background: radial-gradient(circle at 30% 25%, rgba(255,200,61,.35), transparent 60%); pointer-events:none; }
.sf-card.pop { animation: sfPop .45s cubic-bezier(.2,.9,.3,1.4); }
@keyframes sfPop { 0% { transform: scale(.6) rotate(-8deg); opacity:0; } 100% { transform: none; opacity:1; } }
.sf-word { font-family:var(--font-display); font-weight:800; font-size:clamp(1.5rem, 4vw, 2.2rem); color:#FFF8EF; text-align:center; }
.sf-opts { display:grid; grid-template-columns: repeat(4, minmax(64px, 96px)); gap:12px; justify-content:center; margin-top:4px; }
.sf-opt { font-family:var(--font-display); font-weight:800; font-size:clamp(1.8rem, 5vw, 2.6rem); line-height:1; padding:14px 0 12px; border-radius:20px;
  border:2.5px solid #1C0F3A; background:#FFF8EF; color:#1C0F3A; cursor:pointer; box-shadow:5px 5px 0 #1C0F3A;
  transition: transform .12s ease, background .15s ease, box-shadow .12s ease; }
.sf-opt:hover { transform: translate(-2px,-2px); box-shadow:7px 7px 0 #1C0F3A; }
.sf-opt:active { transform: translate(2px,2px); box-shadow:2px 2px 0 #1C0F3A; }
.sf-opt.good { background:#00BFA6; animation: sfGood .45s ease; }
.sf-opt.bad { background:#FF5B2E; animation: gShake .36s ease; opacity:.7; }
@keyframes sfGood { 0% { transform: scale(1); } 45% { transform: scale(1.16) rotate(-3deg); } 100% { transform: scale(1); } }
.sf-opt[disabled] { cursor: default; }
.sf-hear { background:#38BDF8; }
@media (max-width: 520px) { .sf-opts { grid-template-columns: repeat(4, 1fr); } .sf-opt { font-size:1.7rem; } }
`;

export default {
  id: 'safari',
  title: 'Sound Safari',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'sf-wrap' });
    const promptText = h('div', {}, 'Which letter starts this word?', h('small', {}, 'Listen to the word, then tap its first letter'));
    const prompt = h('div', { class: 'g-prompt' }, promptText);
    const scoreEl = h('span', {}, '0');
    const hud = h('div', { class: 'g-hud' }, prompt, h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl));
    const card = h('div', { class: 'sf-card' }, '🦁');
    const wordEl = h('div', { class: 'sf-word' }, 'lion');
    const hearBtn = h('button', { class: 'g-btn g-btn--sm sf-hear', type: 'button' }, '🔊 Hear the word');
    const optsEl = h('div', { class: 'sf-opts' });
    const msg = h('div', { class: 'g-msg' }, 'Yes!');
    wrap.append(card, wordEl, hearBtn, optsEl);
    stage.append(style, hud, wrap, msg);

    const ROUNDS = 8;
    let round = 0;
    let score = 0;
    let locked = false;
    let lastWord = '';
    let alive = true;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    function announce(target) {
      speak(`Which letter starts ${target.word}? ${target.word}.`, { rate: 0.86 });
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }

    function finish(won) {
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, won ? '🏆' : '🌿'),
        h('h3', { class: 'g-title' }, won ? 'Safari master!' : 'Nice try!'),
        h('p', { class: 'g-text' }, `You matched ${score} of ${ROUNDS} animals to their first sound.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: restart }, 'Play again')
      );
      wrap.append(h('div', { class: 'g-layer' }, panel));
      if (won) { sfx('win'); confetti(stage, 90); } else sfx('lose');
    }

    function nextRound() {
      if (round >= ROUNDS) { finish(true); return; }
      locked = false;
      let target = pick(ANIMALS);
      let guard = 0;
      while (target.word === lastWord && guard++ < 8) target = pick(ANIMALS);
      lastWord = target.word;
      card.textContent = target.emoji;
      card.classList.remove('pop');
      void card.offsetWidth;
      card.classList.add('pop');
      wordEl.textContent = target.word;
      const distractors = shuffle(ANIMALS.filter(a => a.l !== target.l)).filter((a, i, arr) => arr.findIndex(x => x.l === a.l) === i).slice(0, 3);
      const options = shuffle([target, ...distractors]);
      optsEl.innerHTML = '';
      options.forEach((opt) => {
        const b = h('button', { class: 'sf-opt', type: 'button', 'aria-label': `Letter ${opt.l}`, onclick: () => choose(b, opt, target) }, opt.l);
        optsEl.append(b);
      });
      round++;
      if (round > 1) later(() => announce(target), 350);
    }

    function choose(btn, opt, target) {
      if (locked) return;
      locked = true;
      if (opt.l === target.l) {
        btn.classList.add('good');
        score++;
        scoreEl.textContent = String(score);
        recordTry(target.l, true);
        sfx('correct');
        showMsg(praise() + ' ' + target.l + ' for ' + target.word, 'good');
        speak(`${target.l} says ${target.say || target.sound}... ${target.word}.`, { rate: 0.84 });
        confetti(stage, 26);
        later(nextRound, 1300);
      } else {
        btn.classList.add('bad');
        btn.disabled = true;
        recordTry(target.l, false);
        sfx('wrong');
        showMsg('Almost! Listen again', 'bad');
        speak(`${target.word} starts with ${target.say || target.sound}... ${target.l}.`, { rate: 0.84 });
        later(() => {
          [...optsEl.children].forEach((c) => { if (c.getAttribute('aria-label') === 'Letter ' + target.l) c.classList.add('good'); });
        }, 650);
        later(nextRound, 1600);
      }
    }

    function restart() {
      wrap.querySelector('.g-layer')?.remove();
      round = 0; score = 0; scoreEl.textContent = '0'; locked = false; lastWord = '';
      nextRound();
    }

    hearBtn.addEventListener('click', () => { announce({ word: lastWord }); });
    nextRound();
    later(() => announce({ word: lastWord }), 400);

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      stopSpeech();
      style.remove();
    };
  },
};
