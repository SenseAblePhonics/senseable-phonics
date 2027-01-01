// Rhyme Time (2D) — pick the word that rhymes with the big word before the clock runs out.
// Phonological awareness: hearing the ending sound of words.
import { h, shuffle, pick, clamp, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

// Word families. Words inside one family rhyme with each other.
const FAMILIES = [
  { key: 'at', words: [{ w: 'cat', e: '🐱' }, { w: 'hat', e: '🎩' }, { w: 'bat', e: '🦇' }, { w: 'rat', e: '🐀' }] },
  { key: 'og', words: [{ w: 'dog', e: '🐶' }, { w: 'log', e: '🪵' }, { w: 'frog', e: '🐸' }] },
  { key: 'un', words: [{ w: 'sun', e: '☀️' }, { w: 'run', e: '🏃' }, { w: 'fun', e: '🎉' }] },
  { key: 'ed', words: [{ w: 'bed', e: '🛏️' }, { w: 'red', e: '🔴' }] },
  { key: 'ig', words: [{ w: 'pig', e: '🐷' }, { w: 'wig', e: '🦱' }] },
  { key: 'op', words: [{ w: 'top', e: '🎈' }, { w: 'mop', e: '🧹' }] },
  { key: 'ake', words: [{ w: 'cake', e: '🎂' }, { w: 'snake', e: '🐍' }] },
  { key: 'ar', words: [{ w: 'star', e: '⭐' }, { w: 'car', e: '🚗' }] },
  { key: 'ee', words: [{ w: 'bee', e: '🐝' }, { w: 'tree', e: '🌳' }] },
  { key: 'oon', words: [{ w: 'moon', e: '🌙' }, { w: 'spoon', e: '🥄' }] },
  { key: 'ouse', words: [{ w: 'mouse', e: '🐭' }, { w: 'house', e: '🏠' }] },
  { key: 'en', words: [{ w: 'hen', e: '🐔' }, { w: 'pen', e: '🖊️' }] },
  { key: 'ox', words: [{ w: 'fox', e: '🦊' }, { w: 'box', e: '📦' }] },
  { key: 'am', words: [{ w: 'jam', e: '🍯' }, { w: 'ham', e: '🍖' }] },
  { key: 'et', words: [{ w: 'net', e: '🥅' }, { w: 'jet', e: '✈️' }, { w: 'pet', e: '🐾' }] },
  { key: 'oat', words: [{ w: 'goat', e: '🐐' }, { w: 'boat', e: '⛵' }] },
  { key: 'ap', words: [{ w: 'map', e: '🗺️' }, { w: 'cap', e: '🧢' }] },
  { key: 'in', words: [{ w: 'pin', e: '📌' }, { w: 'bin', e: '🗑️' }] },
  { key: 'ub', words: [{ w: 'tub', e: '🛁' }, { w: 'cub', e: '🧸' }] },
];

const ROUNDS = 8;
const ROUND_TIME = 12000;
const MAX_HEARTS = 3;

const CSS = `
.rhy-play { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center;
  padding:98px 16px 18px; gap:16px; overflow:hidden;
  background:
    radial-gradient(46% 52% at 14% 12%, rgba(139,92,246,.55) 0%, rgba(139,92,246,0) 70%),
    radial-gradient(44% 50% at 88% 18%, rgba(255,91,46,.42) 0%, rgba(255,91,46,0) 70%),
    radial-gradient(52% 56% at 78% 92%, rgba(0,191,166,.4) 0%, rgba(0,191,166,0) 70%),
    radial-gradient(40% 46% at 12% 90%, rgba(255,200,61,.32) 0%, rgba(255,200,61,0) 70%),
    #170B37; }
.rhy-notes { position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:0; }
.rhy-note { position:absolute; bottom:-40px; left:var(--x); font-size:var(--s); opacity:.55;
  animation: rhyDrift var(--d) linear infinite; animation-delay: var(--dl); }
@keyframes rhyDrift {
  0% { transform: translate(0, 0) rotate(-12deg); opacity: 0; }
  12% { opacity: .6; }
  50% { transform: translate(28px, -52vh) rotate(14deg); opacity: .55; }
  100% { transform: translate(-18px, -108vh) rotate(-10deg); opacity: 0; }
}
.rhy-play > * { position:relative; z-index:1; }
.rhy-hud-right { display:flex; flex-direction:column; align-items:flex-end; gap:8px; flex:none; }
.rhy-hearts { letter-spacing:2px; font-size:1.05rem; background:var(--ink); color:#fff; border-color:rgba(255,248,239,.35); }
.rhy-hearts .rhy-heart-off { filter: grayscale(1) brightness(.55); }
.rhy-timer { width:min(520px, 92%); height:16px; border-radius:999px; border:2.5px solid var(--ink);
  background:rgba(255,248,239,.16); overflow:hidden; box-shadow: 3px 3px 0 rgba(0,0,0,.35); }
.rhy-timer-bar { height:100%; width:100%; border-radius:999px; background:var(--teal); transition: background .2s ease; }
.rhy-timer-bar.warn { background:var(--sun); }
.rhy-timer-bar.danger { background:var(--tangerine); }
.rhy-timer.warn { animation: rhyPulse .5s ease-in-out infinite alternate; }
.rhy-timer.danger { animation: rhyPulse .28s ease-in-out infinite alternate; border-color:var(--tangerine); }
@keyframes rhyPulse { from { transform: scale(1); } to { transform: scale(1.035); } }

.rhy-target { display:flex; flex-direction:column; align-items:center; gap:12px; }
.rhy-target-card { display:flex; align-items:center; gap:18px; padding:14px 30px 14px 22px; border-radius:28px;
  background:var(--cream); color:var(--ink); border:3px solid var(--ink); box-shadow:7px 7px 0 var(--ink);
  transform: rotate(-1.6deg); }
.rhy-target-card.pop { animation: rhyCardIn .42s cubic-bezier(.2,.9,.3,1.45); }
@keyframes rhyCardIn { 0% { transform: scale(.55) rotate(-10deg); opacity:0; } 100% { transform: rotate(-1.6deg); opacity:1; } }
.rhy-target-emoji { font-size: clamp(2.6rem, 8vw, 4.2rem); line-height:1; }
.rhy-target-word { font-family:var(--font-display); font-weight:800; font-size: clamp(2.6rem, 9vw, 4.6rem);
  line-height:1; letter-spacing:-0.03em; transform: rotate(1.4deg); color: var(--ink); }
.rhy-hear { background: var(--sky); }

.rhy-options { display:grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;
  width:min(760px, 100%); margin-top:6px; }
.rhy-opt { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px;
  padding:18px 8px 16px; border-radius:24px; border:3px solid var(--ink); background:var(--cream); color:var(--ink);
  box-shadow:6px 6px 0 var(--ink); cursor:pointer; min-height: clamp(110px, 20vh, 168px);
  transition: transform .14s ease, box-shadow .14s ease, background .2s ease, opacity .2s ease; }
.rhy-opt:nth-child(1) { transform: rotate(-1.6deg); }
.rhy-opt:nth-child(2) { transform: rotate(1.1deg); }
.rhy-opt:nth-child(3) { transform: rotate(-.8deg); }
.rhy-opt:hover:not([disabled]) { transform: translate(-3px, -4px) rotate(0deg); box-shadow:9px 10px 0 var(--ink); }
.rhy-opt:active:not([disabled]) { transform: translate(2px, 2px); box-shadow:2px 2px 0 var(--ink); }
.rhy-opt[disabled] { cursor: default; }
.rhy-opt-emoji { font-size: clamp(2rem, 6vw, 3.1rem); line-height:1; }
.rhy-opt-word { font-family:var(--font-display); font-weight:800; font-size: clamp(1.5rem, 4.6vw, 2.4rem);
  line-height:1; letter-spacing:-0.02em; }
.rhy-opt.correct { background: var(--teal); animation: rhyCorrect .5s cubic-bezier(.2,.9,.3,1.5); }
@keyframes rhyCorrect { 0% { transform: scale(1); } 45% { transform: scale(1.14) rotate(-3deg); } 100% { transform: scale(1); } }
.rhy-opt.wrong { background: var(--tangerine); animation: gShake .36s ease; }
.rhy-opt.dim { opacity: .42; }

.rhy-foot { display:flex; align-items:center; gap:14px; }
.rhy-round { font-family:var(--font-display); font-weight:700; font-size:.92rem; color:rgba(255,248,239,.72);
  background:rgba(255,248,239,.1); border:1.5px solid rgba(255,248,239,.22); border-radius:999px; padding:6px 14px; }

.rhy-bump { animation: rhyBump .3s ease; display:inline-block; }
@keyframes rhyBump { 0% { transform: scale(1); } 45% { transform: scale(1.45) rotate(-6deg); } 100% { transform: scale(1); } }

@media (max-width: 640px) {
  .rhy-play { padding-top: 104px; gap: 12px; }
  .rhy-options { gap: 10px; }
  .rhy-opt { padding: 14px 4px 12px; border-radius: 20px; box-shadow: 4px 4px 0 var(--ink); }
  .rhy-target-card { padding: 10px 22px 10px 16px; box-shadow: 5px 5px 0 var(--ink); }
}
@media (prefers-reduced-motion: reduce) {
  .rhy-note { animation: none; opacity: 0; }
  .rhy-timer.warn, .rhy-timer.danger { animation: none; }
}
`;

export default {
  id: 'rhyme',
  title: 'Rhyme Time',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);

    // ---- Floating background notes ----
    const notes = h('div', { class: 'rhy-notes', 'aria-hidden': 'true' });
    [['🎵', 6, 11, 1.7, 0], ['🎶', 22, 13, 1.3, -3], ['🎵', 41, 10, 2.1, -7], ['🎶', 58, 14, 1.5, -1],
     ['🎵', 74, 11, 1.9, -5], ['🎶', 90, 12, 1.4, -9]].forEach(([glyph, x, d, s, dl]) => {
      notes.append(h('span', { class: 'rhy-note', style: { '--x': x + '%', '--d': d + 's', '--s': s + 'rem', '--dl': dl + 's' } }, glyph));
    });

    // ---- HUD ----
    const promptBody = h('div', {});
    const prompt = h('div', { class: 'g-prompt' }, promptBody);
    const scoreNum = h('span', { class: 'rhy-bump' }, '0');
    const scoreStat = h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreNum);
    const heartsEl = h('div', { class: 'g-stat rhy-hearts', 'aria-label': 'Lives left' });
    const hud = h('div', { class: 'g-hud' }, prompt, h('div', { class: 'rhy-hud-right' }, scoreStat, heartsEl));

    // ---- Play area ----
    const timerBar = h('div', { class: 'rhy-timer-bar', style: { width: '100%' } });
    const timer = h('div', { class: 'rhy-timer', role: 'progressbar', 'aria-label': 'Time left' }, timerBar);
    const targetEmoji = h('span', { class: 'rhy-target-emoji', 'aria-hidden': 'true' }, '🐱');
    const targetWord = h('span', { class: 'rhy-target-word' }, 'cat');
    const targetCard = h('div', { class: 'rhy-target-card' }, targetEmoji, targetWord);
    const hearBtn = h('button', { class: 'g-btn g-btn--sm rhy-hear', type: 'button' }, '🔊 Hear it');
    const target = h('div', { class: 'rhy-target' }, targetCard, hearBtn);
    const optsEl = h('div', { class: 'rhy-options' });
    const roundLabel = h('div', { class: 'rhy-round' }, 'Round 1 of ' + ROUNDS);
    const foot = h('div', { class: 'rhy-foot' }, roundLabel);
    const play = h('div', { class: 'rhy-play' }, notes, timer, target, optsEl, foot);
    const msg = h('div', { class: 'g-msg', 'aria-hidden': 'true' }, 'Rhyme!');
    const layer = h('div', { class: 'g-layer' });

    stage.append(style, hud, play, msg, layer);

    // ---- State ----
    const state = {
      alive: true, round: 0, score: 0, hearts: MAX_HEARTS, correct: 0,
      current: null, locked: true, running: false,
    };
    const usedKeys = new Set();
    const timers = [];
    let raf = 0;
    let lastTs = 0;
    let timeLeft = ROUND_TIME;
    let lastSec = -1;

    const later = (fn, ms) => {
      const t = setTimeout(() => { if (state.alive) fn(); }, ms);
      timers.push(t);
      return t;
    };

    // ---- Small UI helpers ----
    function bump(el) {
      el.classList.remove('rhy-bump');
      void el.offsetWidth;
      el.classList.add('rhy-bump');
    }

    function updateScore() {
      scoreNum.textContent = String(state.score);
      bump(scoreNum);
    }

    function renderHearts() {
      heartsEl.innerHTML = '';
      for (let i = 0; i < MAX_HEARTS; i++) {
        heartsEl.append(h('span', { class: i < state.hearts ? '' : 'rhy-heart-off' }, '❤️'));
      }
      heartsEl.setAttribute('aria-label', `Lives left: ${state.hearts}`);
    }

    function renderTimer() {
      const frac = clamp(timeLeft / ROUND_TIME, 0, 1);
      timerBar.style.width = (frac * 100).toFixed(1) + '%';
      const secs = Math.ceil(timeLeft / 1000);
      timerBar.className = 'rhy-timer-bar' + (secs <= 3 ? ' danger' : secs <= 6 ? ' warn' : '');
      timer.className = 'rhy-timer' + (secs <= 3 ? ' danger' : secs <= 6 && state.running ? ' warn' : '');
      timer.setAttribute('aria-valuenow', String(secs));
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 1000);
    }

    function announce(full) {
      if (!state.current) return;
      const w = state.current.target.w;
      if (full) speak(`Which word rhymes with ${w}? ${w}.`, { rate: 0.84 });
      else speak(`Which word rhymes with ${w}?`, { rate: 0.86 });
    }

    // ---- Round builder ----
    function makeRound() {
      let pool = FAMILIES.filter(f => !usedKeys.has(f.key));
      if (!pool.length) { usedKeys.clear(); pool = FAMILIES.slice(); }
      const fam = pick(pool);
      usedKeys.add(fam.key);
      const [targetWordObj, answerWord] = shuffle(fam.words);
      const otherFams = shuffle(FAMILIES.filter(f => f.key !== fam.key)).slice(0, 2);
      const options = shuffle([
        { w: answerWord.w, e: answerWord.e, correct: true },
        ...otherFams.map(f => { const d = pick(f.words); return { w: d.w, e: d.e, correct: false }; }),
      ]);
      return { target: targetWordObj, answer: answerWord, options };
    }

    // ---- Timer loop ----
    function tick(ts) {
      if (!state.alive || !state.running) return;
      raf = requestAnimationFrame(tick);
      if (document.hidden) { lastTs = ts; return; }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(120, ts - lastTs);
      lastTs = ts;
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        renderTimer();
        endRound('timeout');
        return;
      }
      const secs = Math.ceil(timeLeft / 1000);
      if (secs <= 3 && secs !== lastSec) { lastSec = secs; sfx('tick'); }
      renderTimer();
    }

    function stopTimer() {
      state.running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    }

    // ---- Round flow ----
    function startRound() {
      if (!state.alive) return;
      if (state.round >= ROUNDS) { finish(true); return; }
      state.locked = false;
      state.current = makeRound();
      const cur = state.current;

      promptBody.innerHTML = `Which word rhymes with <em style="font-style:normal;color:var(--tangerine)">${cur.target.w.toUpperCase()}</em>?<small>Pick the word that ends with the same sound</small>`;

      targetEmoji.textContent = cur.target.e;
      targetWord.textContent = cur.target.w;
      targetCard.classList.remove('pop');
      void targetCard.offsetWidth;
      targetCard.classList.add('pop');

      optsEl.innerHTML = '';
      cur.options.forEach((opt) => {
        const btn = h('button', {
          class: 'rhy-opt', type: 'button',
          'aria-label': `Word: ${opt.w}`,
          onclick: () => choose(btn, opt),
        },
          h('span', { class: 'rhy-opt-emoji', 'aria-hidden': 'true' }, opt.e),
          h('span', { class: 'rhy-opt-word' }, opt.w)
        );
        optsEl.append(btn);
      });

      state.round++;
      roundLabel.textContent = `Round ${state.round} of ${ROUNDS}`;
      timeLeft = ROUND_TIME;
      lastSec = -1;
      lastTs = 0;
      state.running = true;
      renderTimer();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
      later(() => { if (state.alive && !state.locked) announce(false); }, 340);
    }

    function disableOptions() {
      optsEl.querySelectorAll('.rhy-opt').forEach((b) => { b.disabled = true; });
      optsEl.querySelectorAll('.rhy-opt').forEach((b) => { if (!b.classList.contains('correct') && !b.classList.contains('wrong')) b.classList.add('dim'); });
    }

    function highlightCorrect() {
      [...optsEl.children].forEach((b) => {
        if (b.getAttribute('aria-label') === 'Word: ' + state.current.answer.w) {
          b.classList.remove('dim');
          b.classList.add('correct');
        }
      });
    }

    function choose(btn, opt) {
      if (state.locked || !state.running) return;
      if (opt.correct) {
        state.locked = true;
        stopTimer();
        state.correct++;
        btn.classList.remove('dim');
        btn.classList.add('correct');
        disableOptions();
        const bonus = clamp(Math.round(timeLeft / 2400), 0, 5);
        state.score += 10 + bonus;
        updateScore();
        sfx('correct');
        showMsg('Rhyme!', 'good');
        speak(`${state.current.target.w} and ${state.current.answer.w} rhyme!`, { rate: 0.86 });
        confetti(stage, 34);
        later(nextRound, 1550);
      } else {
        state.locked = true;
        endRound('wrong', btn);
      }
    }

    function endRound(outcome, btn) {
      if (!state.current) return;
      state.locked = true;
      stopTimer();
      if (outcome === 'wrong') {
        btn.classList.remove('dim');
        btn.classList.add('wrong');
        disableOptions();
        sfx('wrong');
        showMsg('Not quite', 'bad');
      } else {
        disableOptions();
        sfx('lose');
        showMsg("Time's up!", 'bad');
      }
      state.hearts = Math.max(0, state.hearts - 1);
      renderHearts();
      highlightCorrect();
      const cur = state.current;
      later(() => { speak(`${cur.target.w} and ${cur.answer.w} rhyme!`, { rate: 0.86 }); }, outcome === 'wrong' ? 420 : 220);
      later(() => {
        if (state.hearts <= 0) finish(false);
        else nextRound();
      }, 1750);
    }

    function nextRound() {
      if (!state.alive) return;
      if (state.hearts <= 0) { finish(false); return; }
      startRound();
    }

    function finish(won) {
      if (!state.alive) return;
      if (opts.recordScore) opts.recordScore(state.score, ROUNDS);
      state.locked = true;
      stopTimer();
      state.current = null;
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, won ? '🏆' : '🎵'),
        h('h3', { class: 'g-title' }, won ? 'Rhyme master!' : 'Good try!'),
        h('p', { class: 'g-text' }, `You scored ${state.score} points and matched ${state.correct} of ${ROUNDS} rhymes.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: restart }, 'Play again')
      );
      layer.innerHTML = '';
      layer.append(panel);
      layer.hidden = false;
      if (won) { sfx('win'); confetti(stage, 90); } else sfx('lose');
    }

    function resetHud() {
      scoreNum.textContent = '0';
      renderHearts();
      roundLabel.textContent = `Round 1 of ${ROUNDS}`;
    }

    function restart() {
      layer.hidden = true;
      layer.innerHTML = '';
      state.round = 0;
      state.score = 0;
      state.hearts = MAX_HEARTS;
      state.correct = 0;
      state.current = null;
      state.locked = false;
      usedKeys.clear();
      optsEl.innerHTML = '';
      resetHud();
      sfx('click');
      startRound();
    }

    // ---- Start screen ----
    function showStart() {
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🎵'),
        h('h3', { class: 'g-title' }, 'Rhyme Time'),
        h('p', { class: 'g-text' }, 'Pick the word that ends with the same sound as the big word. Beat the clock and keep your hearts!'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: () => {
          layer.hidden = true;
          layer.innerHTML = '';
          sfx('click');
          startRound();
        } }, 'Start')
      );
      layer.innerHTML = '';
      layer.append(panel);
      layer.hidden = false;
    }

    hearBtn.addEventListener('click', () => {
      if (!state.current || state.locked) return;
      sfx('click');
      announce(true);
    });

    resetHud();
    showStart();

    // ---- Cleanup ----
    return () => {
      state.alive = false;
      stopTimer();
      timers.forEach(clearTimeout);
      stopSpeech();
      style.remove();
    };
  },
};
