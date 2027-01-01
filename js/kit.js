// Small shared helpers used by the site and by every game.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Tiny DOM builder. h('button', { class: 'g-btn', onclick: fn }, 'Play')
export function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  },
};

// Sizes a canvas to fill its parent and keeps it in sync.
// Returns { state: {w, h, dpr}, resize, dispose }.
export function fitCanvas(canvas, opts = {}) {
  const { maxDpr = 2 } = opts;
  const parent = canvas.parentElement;
  const state = { w: 1, h: 1, dpr: 1 };
  const resize = () => {
    const rect = parent.getBoundingClientRect();
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    canvas.width = Math.round(state.w * state.dpr);
    canvas.height = Math.round(state.h * state.dpr);
    canvas.style.width = state.w + 'px';
    canvas.style.height = state.h + 'px';
  };
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(resize);
    ro.observe(parent);
  }
  return {
    state,
    resize,
    dispose() { if (ro) ro.disconnect(); },
  };
}

// Canvas rounded rectangle path.
export function roundRect(ctx, x, y, w, hgt, r) {
  const rr = Math.min(r, w / 2, hgt / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + hgt, rr);
  ctx.arcTo(x + w, y + hgt, x, y + hgt, rr);
  ctx.arcTo(x, y + hgt, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Canvas 5-point star path.
export function starPath(ctx, cx, cy, r, inner = 0.45, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export const CONFETTI_COLORS = ['#FF5B2E', '#00BFA6', '#FFC83D', '#8B5CF6', '#38BDF8', '#F472B6', '#FFF8EF'];

// Confetti on a DOM layer. Used on wins. Removes itself.
export function confetti(host = document.body, count = 80) {
  if (typeof document === 'undefined' || !document.body.animate) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const size = rand(7, 13);
    p.style.cssText = `left:${rand(0, 100)}%;top:-20px;width:${size}px;height:${size * (Math.random() > 0.5 ? 1 : 0.55)}px;background:${pick(CONFETTI_COLORS)};border-radius:${Math.random() > 0.6 ? '50%' : '3px'};`;
    layer.append(p);
    const xdrift = rand(-160, 160);
    const anim = p.animate([
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
      { transform: `translate(${xdrift}px, ${window.innerHeight + 60}px) rotate(${rand(360, 1080)}deg)`, opacity: 0.9 },
    ], { duration: rand(1500, 2800), delay: rand(0, 250), easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards' });
    anim.onfinish = () => p.remove();
  }
  host.append(layer);
  setTimeout(() => layer.remove(), 3400);
}

// Symbol artwork cropped from the SenseAble Alphabet Chart.
export const symbolUrl = (file) => `/assets/img/symbols/${file}.webp`;

// The extra symbols on the chart: vowel boards, soft c and soft g.
export const SYMBOL_CARDS = [
  { id: 'short-vowels', title: 'Short vowels', note: 'Short sounds: a, e, i, o, u', say: 'Short vowels: aah, eh, ih, awe, uh.', tint: '#DFF8EC' },
  { id: 'short-long-vowels', title: 'Short and long vowels', note: 'Long vowels say their name: a, e, i, o, u', say: 'Long vowels say their own name: a, e, i, o, u.', tint: '#FFF3D6' },
  { id: 'consonants', title: 'Consonants', note: 'b c d f g h j k l m n p q r s t v w x y z', say: '', tint: '#EAF5FF' },
  { id: 'soft-c', title: 'Soft c', note: 'like cent', say: 'Soft c says sss, like cent.', tint: '#EAF5FF' },
  { id: 'soft-g', title: 'Soft g', note: 'like gingerbread', say: 'Soft g says juh, like gingerbread.', tint: '#FFE8F2' },
];

// Shared image cache so canvas games can draw the same SenseAble symbols.
const symbolImages = new Map();
export function getSymbolImage(item) {
  const src = item && item.symbol;
  if (!src) return null;
  let img = symbolImages.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = src;
    symbolImages.set(src, img);
  }
  return img;
}
export function drawSymbol(x, item, bx, by, bw, bh) {
  const img = getSymbolImage(item);
  if (!img || !img.complete || !img.naturalWidth) return false;
  const scale = Math.min(bw / img.naturalWidth, bh / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  x.drawImage(img, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
  return true;
}

// ---- The alphabet. Every letter has a cue picture (emoji) and its main sound.
// The cue words come from the SenseAble Alphabet Chart:
// A is an apple, B is a bat, D is a duck, P is a penguin, and so on. Use the
// same picture clue as the program so a child learns one link for each letter.
// `sound` is the short sound mark shown on screen. `say` is how the voice
// spells that sound so the Google UK voice says a clear sound, not a word.
export const LETTERS = [
  { l: 'A', symbol: symbolUrl('a'), cue: '🍎', word: 'apple', sound: 'ah', say: 'aah', color: '#FF5B2E' },
  { l: 'B', symbol: symbolUrl('b'), cue: '🏏', word: 'bat', sound: 'buh', say: 'buh', color: '#00BFA6' },
  { l: 'C', symbol: symbolUrl('c'), cue: '🍪', word: 'cookie', sound: 'kuh', say: 'kuh', color: '#FFC83D' },
  { l: 'D', symbol: symbolUrl('d'), cue: '🦆', word: 'duck', sound: 'duh', say: 'duh', color: '#8B5CF6' },
  { l: 'E', symbol: symbolUrl('e'), cue: '🥚', word: 'egg', sound: 'eh', say: 'ehh', color: '#38BDF8' },
  { l: 'F', symbol: symbolUrl('f'), cue: '🐟', word: 'fish', sound: 'fff', say: 'fff', color: '#F472B6' },
  { l: 'G', symbol: symbolUrl('g'), cue: '👻', word: 'ghost', sound: 'guh', say: 'guh', color: '#FF5B2E' },
  { l: 'H', symbol: symbolUrl('h'), cue: '🐴', word: 'horse', sound: 'huh', say: 'huh', color: '#00BFA6' },
  { l: 'I', symbol: symbolUrl('i'), cue: '✋', word: 'itch', sound: 'ih', say: 'ihh', color: '#FFC83D' },
  { l: 'J', symbol: symbolUrl('j'), cue: '🤸', word: 'jumping jack', sound: 'juh', say: 'juh', color: '#8B5CF6' },
  { l: 'K', symbol: symbolUrl('k'), cue: '⚽', word: 'kicking', sound: 'kuh', say: 'kuh', color: '#38BDF8' },
  { l: 'L', symbol: symbolUrl('l'), cue: '💡', word: 'lamp', sound: 'lll', say: 'luh', color: '#F472B6' },
  { l: 'M', symbol: symbolUrl('m'), cue: '⛰️', word: 'mountain', sound: 'mmm', say: 'mmm', color: '#FF5B2E' },
  { l: 'N', symbol: symbolUrl('n'), cue: '👃', word: 'nose', sound: 'nnn', say: 'nuh', color: '#00BFA6' },
  { l: 'O', symbol: symbolUrl('o'), cue: '🐙', word: 'octopus', sound: 'ah', say: 'awe', color: '#FFC83D' },
  { l: 'P', symbol: symbolUrl('p'), cue: '🐧', word: 'penguin', sound: 'puh', say: 'puh', color: '#8B5CF6' },
  { l: 'Q', symbol: symbolUrl('q'), cue: '👑', word: 'queen', sound: 'kwuh', say: 'kwah', color: '#38BDF8' },
  { l: 'R', symbol: symbolUrl('r'), cue: '🐓', word: 'rooster', sound: 'rrr', say: 'rah', color: '#F472B6' },
  { l: 'S', symbol: symbolUrl('s'), cue: '🐍', word: 'snake', sound: 'sss', say: 'sss', color: '#FF5B2E' },
  { l: 'T', symbol: symbolUrl('t'), cue: '☎️', word: 'telephone', sound: 'tuh', say: 'tuh', color: '#00BFA6' },
  { l: 'U', symbol: symbolUrl('u'), cue: '🙌', word: 'up', sound: 'uh', say: 'uh', color: '#FFC83D' },
  { l: 'V', symbol: symbolUrl('v'), cue: '🏺', word: 'vase', sound: 'vvv', say: 'vvv', color: '#8B5CF6' },
  { l: 'W', symbol: symbolUrl('w'), cue: '🌊', word: 'water', sound: 'wuh', say: 'wah', color: '#38BDF8' },
  { l: 'X', symbol: symbolUrl('x'), cue: '📦', word: 'box', sound: 'ks', say: 'ks', color: '#F472B6' },
  { l: 'Y', symbol: symbolUrl('y'), cue: '💛', word: 'yellow', sound: 'yuh', say: 'yah', color: '#FF5B2E' },
  { l: 'Z', symbol: symbolUrl('z'), cue: '🦓', word: 'zebra', sound: 'zzz', say: 'zuh', color: '#00BFA6' },
];

export const LETTER_BY_CHAR = LETTERS.reduce((m, item) => { m[item.l] = item; return m; }, {});

// Extra SenseAble chart symbols: short and long vowel marks, and soft c and g.
export const PHONICS_MARKS = [
  { title: 'Short vowels', board: true, items: [
    { mark: 'ă', word: 'apple' }, { mark: 'ĕ', word: 'egg' }, { mark: 'ĭ', word: 'itch' },
    { mark: 'ŏ', word: 'octopus' }, { mark: 'ŭ', word: 'up' },
  ] },
  { title: 'Long vowels', board: true, items: [
    { mark: 'ā', word: 'says A' }, { mark: 'ē', word: 'says E' }, { mark: 'ī', word: 'says I' },
    { mark: 'ō', word: 'says O' }, { mark: 'ū', word: 'says U' },
  ] },
  { title: 'Soft c', mark: 'ç', word: 'cent', cue: '¢' },
  { title: 'Soft g', mark: 'ġ', word: 'gingerbread', cue: '🍪' },
];
