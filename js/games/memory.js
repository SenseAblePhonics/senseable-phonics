// Memory Match (2D) — flip two cards and pair each SenseAble letter with its picture clue.
// Evidence: memory pairs give repeated, self-checked practice of the letter–sound link;
// every flip speaks the letter or the clue word, and a pair adds the full "X is for …" line.
import { h, shuffle, confetti, LETTERS } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const CSS = `
.mm-wrap { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:76px 14px 18px;
  background: radial-gradient(70% 60% at 50% 20%, #FFF3D6 0%, #EAF5FF 45%, #CBE8FF 100%); overflow:auto; }
.mm-board { display:grid; grid-template-columns: repeat(4, minmax(64px, 108px)); gap:10px; justify-content:center; width:100%; max-width:520px; }
.mm-card { position:relative; aspect-ratio: 3 / 4; border:0; border-radius:20px; padding:0; cursor:pointer; background: transparent; perspective: 800px; -webkit-tap-highlight-color: transparent; }
.mm-card:disabled { cursor: default; }
.mm-inner { position:absolute; inset:0; border-radius:20px; transform-style: preserve-3d; transition: transform .38s cubic-bezier(.2,.9,.3,1.15); display:block; }
.mm-card.is-up .mm-inner { transform: rotateY(180deg); }
.mm-face { position:absolute; inset:0; border-radius:20px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; backface-visibility:hidden; -webkit-backface-visibility:hidden; box-shadow: 0 8px 0 rgba(31,42,87,.18), 0 12px 22px rgba(31,42,87,.16); overflow:hidden; }
.mm-back { background: linear-gradient(145deg, #7C5CFF 0%, #3DB6F2 55%, #1FC77F 100%); color:#fff; font-family:var(--font-display); font-weight:800; font-size:clamp(1.3rem,4vw,1.9rem); }
.mm-back::after { content:''; position:absolute; inset:8px; border-radius:14px; border:2.5px dashed rgba(255,255,255,.55); pointer-events:none; }
.mm-front { transform: rotateY(180deg); background:#fff; color: var(--ink); border:3px solid var(--lc, #FFC53D); }
.mm-front--letter b { font-family:var(--font-display); font-weight:800; font-size:clamp(2.4rem, 8vw, 3.6rem); line-height:1; color:#fff; background:var(--lc, #FF6B4A); width:64%; aspect-ratio:1; border-radius:50%; display:grid; place-items:center; box-shadow: inset 0 -5px 0 rgba(0,0,0,.14); }
.mm-front--cue img { width: clamp(48px, 17vw, 86px); height: clamp(48px, 17vw, 86px); object-fit: contain; }
.mm-front small { font-weight:800; font-size:clamp(.62rem, 2vw, .82rem); color:var(--ink-soft); text-transform:lowercase; }
.mm-card.is-wrong .mm-inner { animation: gShake .36s ease; }
.mm-card.is-matched .mm-inner { animation: mmPop .45s cubic-bezier(.2,.9,.3,1.5); }
.mm-card.is-matched .mm-front { border-color:#0E7A4C; box-shadow: 0 0 0 4px rgba(31,199,127,.28), 0 10px 20px rgba(18,143,90,.22); }
.mm-card.is-matched .mm-front::after { content:'✓'; position:absolute; top:6px; right:8px; width:24px; height:24px; border-radius:50%; background:#1FC77F; color:#fff; font-size:14px; font-weight:900; display:grid; place-items:center; }
@keyframes mmPop { 0% { transform: rotateY(180deg) scale(1); } 50% { transform: rotateY(180deg) scale(1.12); } 100% { transform: rotateY(180deg) scale(1); } }
.mm-hint { font-weight:800; font-size:.92rem; color:var(--ink-2); text-align:center; }
@media (max-width: 420px) { .mm-board { grid-template-columns: repeat(4, minmax(56px, 1fr)); gap:8px; } .mm-card { border-radius:16px; } }
@media (max-width: 340px) { .mm-board { grid-template-columns: repeat(3, minmax(56px, 1fr)); } }
`;

export default {
  id: 'memory',
  title: 'Memory Match',
  type: '2D',
  mount(stage, api = {}) {
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'mm-wrap' });
    const pairsEl = h('span', {}, '0');
    const movesEl = h('span', {}, '0');
    const prompt = h('div', { class: 'g-prompt' }, 'Find the matching pairs', h('small', {}, 'Tap a card. Match each letter to its picture clue.'));
    const hud = h('div', { class: 'g-hud' }, prompt,
      h('div', { class: 'g-stat g-stat--sun' }, '🧩 ', pairsEl, '/6'),
      h('div', { class: 'g-stat' }, '👆 ', movesEl)
    );
    const board = h('div', { class: 'mm-board' });
    const hint = h('div', { class: 'mm-hint' }, 'Tap two cards. Say the sound as you turn them.');
    const msg = h('div', { class: 'g-msg' }, 'Yes!');
    wrap.append(board, hint);
    stage.append(style, hud, wrap, msg);

    const PAIRS = 6;
    let alive = true;
    let locked = false;
    let first = null;
    let found = 0;
    let moves = 0;
    let cards = [];
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 1000);
    }

    function sayCard(item, kind) {
      if (kind === 'letter') speak(`${item.l} says ${item.say || item.sound}.`, { rate: 0.84 });
      else speak(`${item.word}.`, { rate: 0.86 });
    }

    function buildDeck() {
      const focus = api && api.opts && api.opts.letter && api.opts.letter.l ? api.opts.letter : null;
      const pool = LETTERS.filter((x) => !focus || x.l !== focus.l);
      const chosen = shuffle(pool).slice(0, PAIRS - (focus ? 1 : 0));
      if (focus) chosen.push(LETTERS.find((x) => x.l === focus.l) || focus);
      const list = [];
      chosen.forEach((item) => {
        list.push({ key: item.l, kind: 'letter', item });
        list.push({ key: item.l, kind: 'cue', item });
      });
      return shuffle(list);
    }

    function cardNode(entry) {
      const { kind, item } = entry;
      const front = kind === 'letter'
        ? h('span', { class: 'mm-face mm-front mm-front--letter', style: `--lc:${item.color}` }, h('b', null, item.l))
        : h('span', { class: 'mm-face mm-front mm-front--cue', style: `--lc:${item.color}` }, h('img', { class: 'mm-cue-img', src: item.symbol, alt: '', width: 96, height: 96, loading: 'lazy' }), h('small', null, item.word));
      const node = h('button', {
        class: 'mm-card', type: 'button', 'aria-label': kind === 'letter' ? `Card: letter ${item.l}` : `Card: picture ${item.word}`,
        dataset: { key: item.l, kind },
      },
        h('span', { class: 'mm-inner' },
          h('span', { class: 'mm-face mm-back', 'aria-hidden': 'true' }, '?'),
          front
        )
      );
      const card = { node, entry };
      node.addEventListener('click', () => onTap(card));
      return card;
    }

    function newGame() {
      wrap.querySelector('.g-layer')?.remove();
      timers.forEach(clearTimeout); timers.length = 0;
      first = null; locked = false; found = 0; moves = 0;
      pairsEl.textContent = '0'; movesEl.textContent = '0';
      cards = buildDeck().map(cardNode);
      board.replaceChildren(...cards.map((c) => c.node));
      later(() => speak('Find the matching pairs. Match each letter to its picture clue.', { rate: 0.86 }), 350);
    }

    function finish() {
      locked = true;
      const stars = moves <= 8 ? 3 : moves <= 12 ? 2 : 1;
      const opts = api.opts || {};
      if (opts.recordScore) opts.recordScore(stars, 3);
      sfx('win'); confetti(stage, 110);
      speak(`You matched all six pairs! ${stars === 3 ? 'Amazing memory!' : 'Great memory!'}`, { rate: 0.88 });
      later(() => {
        wrap.append(h('div', { class: 'g-layer' },
          h('div', { class: 'g-panel' },
            h('div', { class: 'g-panel-emoji' }, '🧠'),
            h('h3', { class: 'g-title' }, stars === 3 ? 'Memory master!' : 'Great matching!'),
            h('p', { class: 'g-text' }, `You matched all ${PAIRS} pairs in ${moves} turns. ${'⭐'.repeat(stars)}`),
            h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: newGame }, 'Play again')
          )
        ));
      }, 1000);
    }

    function onTap(card) {
      if (locked || !alive || card.node.classList.contains('is-up')) return;
      sfx('click');
      card.node.classList.add('is-up');
      sayCard(card.entry.item, card.entry.kind);
      if (!first) { first = card; return; }
      if (first === card) return;
      locked = true;
      moves += 1;
      movesEl.textContent = String(moves);
      const a = first;
      const b = card;
      const same = a.entry.key === b.entry.key && a.entry.kind !== b.entry.kind;
      if (same) {
        found += 1;
        pairsEl.textContent = String(found);
        recordTry(b.entry.item.l, true);
        sfx('correct');
        confetti(stage, 24);
        a.node.classList.add('is-matched');
        b.node.classList.add('is-matched');
        a.node.disabled = true;
        b.node.disabled = true;
        const p = praise();
        showMsg(p, 'good');
        speak(`${b.entry.item.l} is for ${b.entry.item.word}! ${p}`, { rate: 0.86 });
        first = null;
        locked = false;
        if (found >= PAIRS) later(finish, 900);
      } else {
        recordTry(b.entry.item.l, false);
        sfx('wrong');
        showMsg('Not a pair. Keep looking!', 'bad');
        a.node.classList.add('is-wrong');
        b.node.classList.add('is-wrong');
        first = null;
        later(() => {
          [a, b].forEach((c) => {
            c.node.classList.remove('is-up', 'is-wrong');
          });
          locked = false;
        }, 1050);
      }
    }

    newGame();

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      stopSpeech();
      style.remove();
    };
  },
};
