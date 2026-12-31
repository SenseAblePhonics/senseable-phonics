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

// ---- The alphabet. Every letter has a cue picture (emoji) and its main sound.
export const LETTERS = [
  { l: 'A', cue: '🍎', word: 'apple', sound: 'ah', color: '#FF5B2E' },
  { l: 'B', cue: '⚽', word: 'ball', sound: 'buh', color: '#00BFA6' },
  { l: 'C', cue: '🐱', word: 'cat', sound: 'kuh', color: '#FFC83D' },
  { l: 'D', cue: '🐶', word: 'dog', sound: 'duh', color: '#8B5CF6' },
  { l: 'E', cue: '🥚', word: 'egg', sound: 'eh', color: '#38BDF8' },
  { l: 'F', cue: '🐟', word: 'fish', sound: 'fff', color: '#F472B6' },
  { l: 'G', cue: '🐐', word: 'goat', sound: 'guh', color: '#FF5B2E' },
  { l: 'H', cue: '🎩', word: 'hat', sound: 'huh', color: '#00BFA6' },
  { l: 'I', cue: '🎨', word: 'ink', sound: 'ih', color: '#FFC83D' },
  { l: 'J', cue: '🍯', word: 'jam', sound: 'juh', color: '#8B5CF6' },
  { l: 'K', cue: '🪁', word: 'kite', sound: 'kuh', color: '#38BDF8' },
  { l: 'L', cue: '🦁', word: 'lion', sound: 'lll', color: '#F472B6' },
  { l: 'M', cue: '🌙', word: 'moon', sound: 'mmm', color: '#FF5B2E' },
  { l: 'N', cue: '🪺', word: 'nest', sound: 'nnn', color: '#00BFA6' },
  { l: 'O', cue: '🐙', word: 'octopus', sound: 'ah', color: '#FFC83D' },
  { l: 'P', cue: '🐷', word: 'pig', sound: 'puh', color: '#8B5CF6' },
  { l: 'Q', cue: '👑', word: 'queen', sound: 'kwuh', color: '#38BDF8' },
  { l: 'R', cue: '🌧️', word: 'rain', sound: 'rrr', color: '#F472B6' },
  { l: 'S', cue: '☀️', word: 'sun', sound: 'sss', color: '#FF5B2E' },
  { l: 'T', cue: '🎈', word: 'top', sound: 'tuh', color: '#00BFA6' },
  { l: 'U', cue: '☂️', word: 'umbrella', sound: 'uh', color: '#FFC83D' },
  { l: 'V', cue: '🚐', word: 'van', sound: 'vvv', color: '#8B5CF6' },
  { l: 'W', cue: '🕸️', word: 'web', sound: 'wuh', color: '#38BDF8' },
  { l: 'X', cue: '🦊', word: 'fox', sound: 'ks', color: '#F472B6' },
  { l: 'Y', cue: '🧶', word: 'yarn', sound: 'yuh', color: '#FF5B2E' },
  { l: 'Z', cue: '🦓', word: 'zebra', sound: 'zzz', color: '#00BFA6' },
];

export const LETTER_BY_CHAR = LETTERS.reduce((m, item) => { m[item.l] = item; return m; }, {});
