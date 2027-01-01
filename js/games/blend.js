// Blend It (2D) — hear the sounds apart, then pick the picture word they make.
import { h, shuffle, pick, confetti, LETTER_BY_CHAR } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

// Sound hints for speechSynthesis (letter names are skipped; these read as sounds).
const SAY = {
  a: 'aah', e: 'ehh', i: 'ihh', o: 'awe', u: 'uh',
  b: 'buh', c: 'kuh', d: 'duh', f: 'fff', g: 'guh', h: 'huh', j: 'juh', k: 'kuh',
  l: 'luh', m: 'mmm', n: 'nuh', p: 'puh', q: 'kwah', r: 'rah', s: 'sss', t: 'tuh',
  v: 'vvv', w: 'wah', x: 'ks', y: 'yah', z: 'zuh',
  sh: 'shh', ch: 'chuh', ck: 'kuh', oo: 'oo', ee: 'ee', ar: 'ar', er: 'er',
};

// 3-phoneme words. chunks are the graphemes the child sees and hears.
const WORDS = [
  { word: 'cat', emoji: '🐱', chunks: ['c', 'a', 't'] },
  { word: 'dog', emoji: '🐶', chunks: ['d', 'o', 'g'] },
  { word: 'sun', emoji: '☀️', chunks: ['s', 'u', 'n'] },
  { word: 'pig', emoji: '🐷', chunks: ['p', 'i', 'g'] },
  { word: 'hat', emoji: '🎩', chunks: ['h', 'a', 't'] },
  { word: 'bug', emoji: '🐛', chunks: ['b', 'u', 'g'] },
  { word: 'bus', emoji: '🚌', chunks: ['b', 'u', 's'] },
  { word: 'cup', emoji: '☕', chunks: ['c', 'u', 'p'] },
  { word: 'hen', emoji: '🐔', chunks: ['h', 'e', 'n'] },
  { word: 'jam', emoji: '🍯', chunks: ['j', 'a', 'm'] },
  { word: 'log', emoji: '🪵', chunks: ['l', 'o', 'g'] },
  { word: 'map', emoji: '🗺️', chunks: ['m', 'a', 'p'] },
  { word: 'net', emoji: '🥅', chunks: ['n', 'e', 't'] },
  { word: 'pan', emoji: '🍳', chunks: ['p', 'a', 'n'] },
  { word: 'pen', emoji: '🖊️', chunks: ['p', 'e', 'n'] },
  { word: 'rat', emoji: '🐀', chunks: ['r', 'a', 't'] },
  { word: 'van', emoji: '🚐', chunks: ['v', 'a', 'n'] },
  { word: 'web', emoji: '🕸️', chunks: ['w', 'e', 'b'] },
  { word: 'box', emoji: '📦', chunks: ['b', 'o', 'x'] },
  { word: 'fox', emoji: '🦊', chunks: ['f', 'o', 'x'] },
  { word: 'zip', emoji: '🤐', chunks: ['z', 'i', 'p'] },
  { word: 'fish', emoji: '🐟', chunks: ['f', 'i', 'sh'] },
  { word: 'ship', emoji: '🚢', chunks: ['sh', 'i', 'p'] },
  { word: 'duck', emoji: '🦆', chunks: ['d', 'u', 'ck'] },
  { word: 'bed', emoji: '🛏️', chunks: ['b', 'e', 'd'] },
  { word: 'leg', emoji: '🦵', chunks: ['l', 'e', 'g'] },
  { word: 'six', emoji: '6️⃣', chunks: ['s', 'i', 'x'] },
  { word: 'ten', emoji: '🔟', chunks: ['t', 'e', 'n'] },
  { word: 'nut', emoji: '🥜', chunks: ['n', 'u', 't'] },
  { word: 'lip', emoji: '👄', chunks: ['l', 'i', 'p'] },
  { word: 'pot', emoji: '🍲', chunks: ['p', 'o', 't'] },
  { word: 'car', emoji: '🚗', chunks: ['c', 'a', 'r'] },
  { word: 'jar', emoji: '🫙', chunks: ['j', 'a', 'r'] },
  { word: 'moon', emoji: '🌙', chunks: ['m', 'oo', 'n'] },
  { word: 'tree', emoji: '🌳', chunks: ['t', 'r', 'ee'] },
  { word: 'star', emoji: '⭐', chunks: ['s', 't', 'ar'] },
];

const CHIP_COLORS = ['#FF5B2E', '#00BFA6', '#FFC83D', '#38BDF8', '#F472B6', '#8B5CF6'];

function chipColor(chunk, i) {
  const first = chunk[0].toUpperCase();
  const known = LETTER_BY_CHAR[first];
  if (known && known.color) return known.color;
  return CHIP_COLORS[i % CHIP_COLORS.length];
}

const CSS = `
.bldit-root { position:absolute; inset:0; display:flex; flex-direction:column; color:var(--cream); font-family:var(--font-body); }
.bldit-bg { position:absolute; inset:0; pointer-events:none;
  background:
    radial-gradient(46% 55% at 14% 12%, rgba(139,92,246,.42) 0%, rgba(139,92,246,0) 70%),
    radial-gradient(40% 50% at 88% 20%, rgba(0,191,166,.36) 0%, rgba(0,191,166,0) 70%),
    radial-gradient(46% 52% at 60% 100%, rgba(255,91,46,.34) 0%, rgba(255,91,46,0) 72%),
    #12092B;
}
.bldit-bg::after { content:''; position:absolute; inset:0; opacity:.22;
  background-image: radial-gradient(rgba(255,248,239,.9) 1.2px, transparent 1.6px); background-size: 30px 30px; }
.bldit-scroll { position:absolute; inset:0; overflow-y:auto; overflow-x:hidden; }
.bldit-wrap { position:relative; min-height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:clamp(12px, 2.4vh, 22px); padding:78px 16px 22px; text-align:center; }
.bldit-mid { display:flex; flex-direction:column; align-items:center; gap:12px; }

.bldit-chips { display:flex; justify-content:center; align-items:center; gap:clamp(10px, 2vw, 18px);
  transition: gap .35s cubic-bezier(.2,.9,.3,1.25); }
.bldit-chips.merge { gap:0; }
.bldit-chip {
  position:relative; display:inline-flex; align-items:center; justify-content:center;
  min-width:clamp(64px, 13vw, 96px); padding:clamp(8px,1.6vh,14px) clamp(12px,2.4vw,20px);
  font-family:var(--font-display); font-weight:800; font-size:clamp(2rem, 6vw, 3.4rem); line-height:1;
  color:var(--ink); background:var(--cc, var(--sun)); border:3px solid var(--ink); border-radius:20px;
  box-shadow:5px 5px 0 var(--ink); cursor:pointer; user-select:none;
  transition: transform .18s cubic-bezier(.2,.9,.3,1.4), box-shadow .15s ease, filter .2s ease, opacity .2s ease;
  opacity:0; transform: translateY(16px) scale(.7) rotate(-4deg);
}
.bldit-chip.in { opacity:1; transform:none; animation: blditChipIn .42s cubic-bezier(.2,.9,.3,1.45) both; }
@keyframes blditChipIn { 0% { opacity:0; transform: translateY(18px) scale(.6) rotate(-6deg); } 100% { opacity:1; transform:none; } }
.bldit-chip:hover { transform: translate(-2px,-3px) rotate(-1.5deg); box-shadow:7px 8px 0 var(--ink); }
.bldit-chip:active { transform: translate(2px,2px); box-shadow:2px 2px 0 var(--ink); }
.bldit-chip.on { transform: translateY(-8px) scale(1.12) rotate(2deg); box-shadow: 0 0 0 4px var(--cream), 7px 8px 0 var(--ink); filter: brightness(1.12); z-index: 2; }
.bldit-chips.merge .bldit-chip { box-shadow: 3px 3px 0 var(--ink); }
.bldit-chips.merge .bldit-chip + .bldit-chip { margin-left: -3px; }
.bldit-chips.sunny .bldit-chip { background: var(--sun); }

.bldit-controls { display:flex; flex-wrap:wrap; gap:10px; justify-content:center; align-items:center; }
.bldit-controls .g-btn { box-shadow: 4px 4px 0 #0d0620; }
.bldit-controls .g-btn:active { box-shadow: 1px 1px 0 #0d0620; }
.bldit-hear { background:#38BDF8; }
.bldit-hear[disabled] { opacity:.55; cursor:default; transform:none; }
.bldit-word { font-family:var(--font-display); font-weight:800; font-size:clamp(2.4rem, 7vw, 4rem); line-height:1;
  color: var(--sun); letter-spacing:-.03em; text-shadow: 3px 3px 0 var(--ink), -2px -2px 0 var(--ink), 2px -2px 0 var(--ink), -2px 2px 0 var(--ink);
  animation: blditWordPop .5s cubic-bezier(.2,.9,.3,1.6) both; }
.bldit-word[hidden] { display:none; }
@keyframes blditWordPop { 0% { opacity:0; transform: scale(.4) rotate(-8deg); } 100% { opacity:1; transform:none; } }

.bldit-answers { display:grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap:clamp(10px, 2vw, 18px);
  width:min(660px, 100%); }
.bldit-ans {
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px;
  background: var(--cream); color: var(--ink); border:3px solid var(--ink); border-radius:24px;
  padding:clamp(12px, 2.4vh, 20px) 10px; cursor:pointer; box-shadow:6px 6px 0 var(--ink);
  transition: transform .14s ease, box-shadow .14s ease, background .18s ease;
}
.bldit-ans:hover { transform: translate(-3px,-3px) rotate(-1deg); box-shadow:9px 9px 0 var(--ink); }
.bldit-ans:active { transform: translate(2px,2px); box-shadow:3px 3px 0 var(--ink); }
.bldit-ans-emoji { font-size:clamp(2.8rem, 8vw, 4.2rem); line-height:1; }
.bldit-ans-word { font-family:var(--font-display); font-weight:800; font-size:clamp(1.15rem, 2.6vw, 1.6rem); line-height:1; letter-spacing:-.01em; }
.bldit-ans.good { background: var(--teal); animation: blditGood .5s cubic-bezier(.2,.9,.3,1.5); }
.bldit-ans.bad { background: var(--tangerine); animation: gShake .36s ease; opacity:.82; }
.bldit-ans.dim { opacity:.45; }
.bldit-ans[disabled] { cursor: default; }
@keyframes blditGood { 0% { transform: scale(1); } 45% { transform: scale(1.1) rotate(-2deg); } 100% { transform: scale(1); } }

.bldit-layer-emoji { font-size:3.2rem; line-height:1; }
@media (max-width: 520px) {
  .bldit-wrap { padding-top: 104px; gap: 10px; }
  .bldit-ans { border-radius: 18px; box-shadow: 4px 4px 0 var(--ink); }
  .bldit-chip { border-radius: 14px; box-shadow: 4px 4px 0 var(--ink); min-width: 54px; }
  .bldit-chip.on { box-shadow: 0 0 0 3px var(--cream), 4px 4px 0 var(--ink); }
}
@media (prefers-reduced-motion: reduce) {
  .bldit-chip, .bldit-chip.in, .bldit-word, .bldit-ans.good { animation: none; }
  .bldit-chip { opacity: 1; transform: none; }
}
`;

export default {
  id: 'blend',
  title: 'Blend It',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);

    const ROUNDS = 8;
    const MAX_HEARTS = 3;

    let alive = true;
    let started = false;
    let round = 0;
    let score = 0;
    let hearts = MAX_HEARTS;
    let locked = true;
    let lastWord = '';
    let target = null;
    let playSeq = 0; // play sequence token so old sound timers do not fire
    const timers = [];
    const later = (fn, ms) => {
      const t = setTimeout(() => { if (alive) fn(); }, ms);
      timers.push(t);
      return t;
    };
    const clearTimers = () => {
      timers.forEach(clearTimeout);
      timers.length = 0;
      playSeq++;
    };

    // ---- HUD ----
    const prompt = h('div', { class: 'g-prompt' },
      'Blend the sounds.',
      h('small', {}, 'Listen, then pick the picture word')
    );
    const heartsEl = h('span', { class: 'g-hearts', 'aria-label': 'Lives' }, '❤️❤️❤️');
    const scoreEl = h('span', {}, '0');
    const hud = h('div', { class: 'g-hud' },
      prompt,
      h('div', { class: 'g-row', style: { gap: '8px', pointerEvents: 'auto' } },
        h('div', { class: 'g-stat' }, heartsEl),
        h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl)
      )
    );

    // ---- Main area ----
    const chipsEl = h('div', { class: 'bldit-chips', 'aria-label': 'Sounds in this word' });
    const wordEl = h('div', { class: 'bldit-word', 'aria-live': 'polite' }, '');
    wordEl.hidden = true;

    const hearBtn = h('button', { class: 'g-btn g-btn--teal bldit-hear', type: 'button' }, '🔊 Hear the sounds');
    const fastBtn = h('button', { class: 'g-btn g-btn--sm g-btn--tangerine', type: 'button', hidden: true }, 'Say it fast');
    const controls = h('div', { class: 'bldit-controls' }, hearBtn, fastBtn);

    const answersEl = h('div', { class: 'bldit-answers' });

    const bg = h('div', { class: 'bldit-bg' });
    const wrap = h('div', { class: 'bldit-wrap' },
      h('div', { class: 'bldit-mid' }, chipsEl, wordEl, controls),
      answersEl
    );
    const scroll = h('div', { class: 'bldit-scroll' }, wrap);
    const root = h('div', { class: 'bldit-root' }, bg, scroll);
    const msg = h('div', { class: 'g-msg' }, 'Blend it!');
    stage.append(style, root, hud, msg);

    function updateHud() {
      heartsEl.textContent = '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(Math.max(0, MAX_HEARTS - hearts));
      scoreEl.textContent = String(score);
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 1000);
    }

    // ---- Sound playback ----
    function speakSound(chunk) {
      const hint = SAY[chunk] || chunk;
      speak(hint, { rate: 0.78, pitch: 1.05 });
    }

    function playSounds(word, opts = {}) {
      if (!started) return;
      const token = ++playSeq;
      stopSpeech();
      const chips = [...chipsEl.querySelectorAll('.bldit-chip')];
      chips.forEach((c) => c.classList.remove('on'));
      const gap = opts.gap || 820;
      word.chunks.forEach((chunk, i) => {
        later(() => {
          if (token !== playSeq) return;
          chips.forEach((c) => c.classList.remove('on'));
          const chip = chips[i];
          if (chip) {
            chip.classList.add('on');
            chip.classList.remove('in');
            void chip.offsetWidth;
            chip.classList.add('in');
          }
          sfx('tick');
          speakSound(chunk);
        }, 350 + i * gap);
      });
      if (opts.ask !== false) {
        later(() => {
          if (token !== playSeq) return;
          chips.forEach((c) => c.classList.remove('on'));
          const text = word.chunks.map((c) => SAY[c] || c).join(', ');
          speak(`${text}? What word do these sounds make?`, { rate: 0.8, pitch: 1.08 });
        }, 350 + word.chunks.length * gap + 250);
      }
    }

    // ---- Rounds ----
    function buildChips(word) {
      chipsEl.innerHTML = '';
      chipsEl.classList.remove('merge');
      word.chunks.forEach((chunk, i) => {
        const chip = h('button', {
          class: 'bldit-chip',
          type: 'button',
          style: { '--cc': chipColor(chunk, i) },
          'aria-label': `Sound ${chunk}`,
          title: 'Tap to hear this sound',
          onclick: () => {
            if (!started) return;
            sfx('tick');
            const el = chip;
            el.classList.add('on');
            later(() => el.classList.remove('on'), 500);
            speakSound(chunk);
          },
        }, chunk);
        chipsEl.append(chip);
        later(() => chip.classList.add('in'), 120 + i * 150);
      });
    }

    function nextRound() {
      clearTimers();
      if (round >= ROUNDS) { finish(true); return; }
      locked = false;
      wordEl.hidden = true;
      wordEl.textContent = '';
      fastBtn.hidden = true;
      hearBtn.disabled = false;
      chipsEl.classList.remove('merge', 'sunny');

      let next = pick(WORDS);
      let guard = 0;
      while (next.word === lastWord && guard++ < 10) next = pick(WORDS);
      lastWord = next.word;
      target = next;

      buildChips(target);

      // 2 distractors: different words, different emoji.
      const pool = shuffle(WORDS.filter((w) => w.word !== target.word && w.emoji !== target.emoji));
      const seen = new Set();
      const distractors = [];
      for (const w of pool) {
        if (seen.has(w.word)) continue;
        seen.add(w.word);
        distractors.push(w);
        if (distractors.length === 2) break;
      }
      const options = shuffle([target, ...distractors]);
      answersEl.innerHTML = '';
      options.forEach((opt) => {
        const btn = h('button', {
          class: 'bldit-ans',
          type: 'button',
          'aria-label': opt.word,
          onclick: () => choose(btn, opt),
        },
          h('span', { class: 'bldit-ans-emoji', 'aria-hidden': 'true' }, opt.emoji),
          h('span', { class: 'bldit-ans-word' }, opt.word)
        );
        answersEl.append(btn);
      });

      round++;
      speak('What word do these sounds make?', { rate: 0.86 });
      later(() => { if (alive && !locked) playSounds(target); }, 1500);
    }

    function revealCorrectWord() {
      chipsEl.classList.add('merge', 'sunny');
      wordEl.textContent = target.word;
      wordEl.hidden = false;
      fastBtn.hidden = false;
      [...chipsEl.children].forEach((c) => { c.classList.remove('on'); c.classList.add('in'); });
    }

    function choose(btn, opt) {
      if (locked || !started) return;
      locked = true;
      clearTimers();
      stopSpeech();
      hearBtn.disabled = true;
      const buttons = [...answersEl.children];

      if (opt.word === target.word) {
        btn.classList.add('good');
        buttons.forEach((b) => { if (b !== btn) b.classList.add('dim'); });
        score++;
        updateHud();
        sfx('correct');
        confetti(stage, 36);
        showMsg('Blend it! ' + target.word, 'good');
        later(revealCorrectWord, 120);
        later(() => speak(target.word, { rate: 0.8 }), 650);
        later(nextRound, 2500);
      } else {
        btn.classList.add('bad');
        btn.disabled = true;
        hearts = Math.max(0, hearts - 1);
        updateHud();
        sfx('wrong');
        showMsg('Not quite', 'bad');
        speak(`That is ${opt.word}. Listen again.`, { rate: 0.84 });
        const correctBtn = buttons.find((b) => b.getAttribute('aria-label') === target.word);
        later(() => {
          if (correctBtn) correctBtn.classList.add('good');
          buttons.forEach((b) => { if (b !== btn && b !== correctBtn) b.classList.add('dim'); });
          revealCorrectWord();
        }, 420);
        if (hearts <= 0) {
          later(() => finish(false), 1800);
        } else {
          later(nextRound, 2600);
        }
      }
    }

    function finish(won) {
      clearTimers();
      locked = true;
      stopSpeech();
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, won ? '🏆' : '💪'),
        h('h3', { class: 'g-title' }, won ? 'Blending master!' : 'Good effort!'),
        h('p', { class: 'g-text' }, won
          ? `You blended ${score} of ${ROUNDS} words from their sounds.`
          : `You blended ${score} of ${ROUNDS} words. Try again and beat it.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: restart }, 'Play again')
      );
      const layer = h('div', { class: 'g-layer' }, panel);
      root.append(layer);
      if (won) { sfx('win'); confetti(stage, 90); } else sfx('lose');
    }

    function startGame() {
      started = true;
      repeatLayer?.remove();
      repeatLayer = null;
      round = 0;
      score = 0;
      hearts = MAX_HEARTS;
      lastWord = '';
      updateHud();
      nextRound();
    }

    function restart() {
      root.querySelector('.g-layer')?.remove();
      startGame();
    }

    // ---- First-screen layer ----
    let repeatLayer = null;
    function showIntro() {
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧩'),
        h('h3', { class: 'g-title' }, 'Blend It'),
        h('p', { class: 'g-text' }, 'Tap the speaker to hear the sounds one by one. Then pick the picture word that the sounds make.'),
        h('div', { class: 'g-row' },
          h('span', { class: 'g-pill' }, 'c · a · t'),
          h('span', { class: 'g-pill' }, '🐱 cat')
        ),
        h('button', { class: 'g-btn g-btn--tangerine bldit-start', type: 'button', onclick: startGame }, 'Start')
      );
      repeatLayer = h('div', { class: 'g-layer' }, panel);
      root.append(repeatLayer);
    }

    // ---- Controls ----
    const onHear = () => {
      if (!started || locked || !target) return;
      sfx('click');
      playSounds(target);
    };
    const onFast = () => {
      if (!started || !target || fastBtn.hidden) return;
      sfx('click');
      speak(target.word, { rate: 0.95 });
    };
    hearBtn.addEventListener('click', onHear);
    fastBtn.addEventListener('click', onFast);

    updateHud();
    showIntro();

    // Return cleanup
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      timers.length = 0;
      hearBtn.removeEventListener('click', onHear);
      fastBtn.removeEventListener('click', onFast);
      stopSpeech();
      style.remove();
    };
  },
};
