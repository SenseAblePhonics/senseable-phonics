// Letter Catcher (3D) — drag the basket to catch the falling letter that
// matches the SenseAble picture clue and sound. three.js (MIT). Every texture
// is drawn in code; every sound comes from audio.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { h, shuffle, confetti, clamp, LETTERS, drawSymbol, getSymbolImage } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const ROUNDS = 8;
const FOV = 42;
const CAM_Z = 10.5;
LETTERS.forEach((item) => getSymbolImage(item));

// ---- Face card texture for a letter block (drawn in code) ------------------
const CARD = 256;
function roundPath(x, px, py, w, hgt, r) {
  const rr = Math.min(r, w / 2, hgt / 2);
  x.beginPath();
  x.moveTo(px + rr, py);
  x.arcTo(px + w, py, px + w, py + hgt, rr);
  x.arcTo(px + w, py + hgt, px, py + hgt, rr);
  x.arcTo(px, py + hgt, px, py, rr);
  x.arcTo(px, py, px + w, py, rr);
  x.closePath();
}
function letterTexture(item) {
  const c = document.createElement('canvas');
  c.width = c.height = CARD;
  const x = c.getContext('2d');
  const pad = 12;
  const size = CARD - pad * 2;
  x.save();
  x.shadowColor = 'rgba(28,15,58,0.25)';
  x.shadowBlur = 10;
  x.shadowOffsetY = 4;
  roundPath(x, pad, pad, size, size, 54);
  x.fillStyle = '#FFF9F0';
  x.fill();
  x.restore();
  x.save();
  x.globalAlpha = 0.26;
  x.beginPath();
  x.arc(CARD / 2, 112, 78, 0, Math.PI * 2);
  x.fillStyle = item.color;
  x.fill();
  x.restore();
  x.fillStyle = '#1F2A57';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 138px "Baloo 2", "Arial Rounded MT Bold", Arial, sans-serif';
  x.fillText(item.l, CARD / 2, 114);
  x.save();
  x.fillStyle = '#FFFFFF';
  x.strokeStyle = 'rgba(31,42,87,0.12)';
  x.lineWidth = 2;
  roundPath(x, 78, 150, 100, 86, 20);
  x.fill();
  x.stroke();
  if (!drawSymbol(x, item, 86, 158, 84, 70)) {
    x.fillStyle = '#1F2A57';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '54px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    x.fillText(item.cue, CARD / 2, 202);
  }
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const CSS = `
.catch-wrap { position:absolute; inset:0; overflow:hidden; background:
  radial-gradient(70% 60% at 50% 6%, #FFF6E0 0%, #E4F5FF 46%, #C6EBFF 100%); }
.catch-canvas { position:absolute; inset:0; display:block; touch-action:none; cursor:grab; z-index:1; }
.catch-prompt { gap:10px; }
.catch-cue { font-size:1.9em; line-height:1; display:inline-flex; align-items:center; }
.catch-cue-img { width:44px; height:40px; object-fit:contain; background:#fff; border:2px solid #E4EEF7; border-radius:9px; padding:2px; box-sizing:border-box; }
.catch-find { display:inline-flex; flex-direction:column; line-height:1.1; }
.catch-find small { font-family:var(--font-body); font-weight:800; font-size:.72rem; color:var(--ink-soft); }
.catch-word { font-family:var(--font-display); font-weight:800; }
.catch-hear { background:var(--sky); min-height:44px; justify-content:center; }
.catch-stats { display:flex; flex-direction:column; align-items:flex-end; gap:8px; }
.catch-msg { top: 30%; }
.catch-tip { position:absolute; left:50%; bottom:14px; transform:translateX(-50%); z-index:4;
  font-family:var(--font-display); font-weight:700; font-size:.9rem; color:#fff;
  background:rgba(31,42,87,.78); padding:8px 16px; border-radius:999px; white-space:nowrap;
  pointer-events:none; transition:opacity .4s ease; }
.catch-tip.is-off { opacity:0; }
@media (max-width: 640px) {
  .catch-prompt { padding:7px 11px; gap:7px; font-size:.92rem; }
  .catch-cue { font-size:1.5em; }
  .catch-cue-img { width:36px; height:32px; }
  .catch-hear { padding:7px 12px; font-size:.8rem; }
  .catch-tip { font-size:.8rem; padding:7px 13px; bottom:10px; }
}
`;

export default {
  id: 'catcher',
  title: 'Letter Catcher',
  type: '3D',

  mount(stage, ctx = {}) {
    const opts = ctx.opts || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'catch-wrap' });

    // ---------- HUD ----------
    const cueEl = h('span', { class: 'catch-cue', 'aria-hidden': 'true' });
    const findSmall = h('small', null, 'Catch the letter');
    const wordEl = h('span', { class: 'catch-word' }, 'apple');
    const hearBtn = h('button', { class: 'g-btn g-btn--sm catch-hear', type: 'button', 'aria-label': 'Hear the clue' }, '🔊 Hear it');
    const prompt = h('div', { class: 'g-prompt catch-prompt' }, cueEl, h('span', { class: 'catch-find' }, findSmall, wordEl), hearBtn);
    const scoreEl = h('span', null, '0');
    const roundEl = h('span', null, `1/${ROUNDS}`);
    const stats = h('div', { class: 'catch-stats' },
      h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl),
      h('div', { class: 'g-stat' }, 'Round ', roundEl)
    );
    const hud = h('div', { class: 'g-hud' }, prompt, stats);
    const msg = h('div', { class: 'g-msg catch-msg' }, 'Yay!');
    const tip = h('div', { class: 'catch-tip' }, 'Drag or tap the sky to move the basket');

    // ---------- overlay (start / win) ----------
    const overlay = h('div', { class: 'g-layer' });
    const showStart = () => {
      overlay.innerHTML = '';
      overlay.hidden = false;
      overlay.append(h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧺'),
        h('h3', { class: 'g-title' }, 'Letter Catcher'),
        h('p', { class: 'g-text' }, 'Letters fall from the sky. Drag or tap to move the basket. Catch the letter that matches the picture clue and the sound you hear.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start')
      ));
    };

    stage.prepend(style);
    stage.append(wrap, hud, msg, tip, overlay);

    // ---------- three.js setup ----------
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      overlay.hidden = false;
      overlay.innerHTML = '';
      overlay.append(h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧺'),
        h('h3', { class: 'g-title' }, '3D is not available here'),
        h('p', { class: 'g-text' }, 'This device blocked WebGL. Try another browser, or play the 2D games.')
      ));
      return () => { style.remove(); stopSpeech(); };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.className = 'catch-canvas';
    canvas.setAttribute('aria-label', 'Letter Catcher 3D play area');
    wrap.append(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 70);
    camera.position.set(0, 0.5, CAM_Z);
    camera.lookAt(0, 0.15, 0);

    scene.add(new THREE.AmbientLight('#ffffff', 0.95));
    const key = new THREE.DirectionalLight('#fff4e0', 1.8);
    key.position.set(3, 7, 8);
    scene.add(key);
    const rimA = new THREE.PointLight('#FF7EB6', 34, 34);
    rimA.position.set(-6, -1, 5);
    scene.add(rimA);
    const rimB = new THREE.PointLight('#3DB6F2', 34, 34);
    rimB.position.set(6, 2, 4);
    scene.add(rimB);

    // ---- scene dressing: sun, clouds, soft hill, sparkles ----
    const disposables = [];
    const track = (o) => { disposables.push(o); return o; };

    const sun = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.7, 32, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#FFD65C' }))
    );
    sun.position.set(-4.4, 3.3, -6);
    scene.add(sun);

    const cloudMat = track(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, transparent: true, opacity: 0.92 }));
    const cloudGeo = track(new THREE.SphereGeometry(1, 18, 14));
    const clouds = [];
    [[-4.4, 2.9, -5], [0.8, 3.5, -7], [4.6, 2.6, -5.5], [-1.6, 1.8, -8]].forEach((p, ci) => {
      const g = new THREE.Group();
      [[0, 0, 0, 0.56], [0.5, -0.07, 0, 0.42], [-0.5, -0.09, 0, 0.38], [0.08, 0.2, 0, 0.38]].forEach(([x, y, z, s]) => {
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        m.position.set(x, y, z);
        m.scale.set(s * 1.25, s, s * 0.8);
        g.add(m);
      });
      g.position.set(...p);
      g.userData = { speed: 0.09 + ci * 0.03, baseX: p[0] };
      scene.add(g);
      clouds.push(g);
    });

    const hillMat = track(new THREE.MeshStandardMaterial({ color: '#A9E7BF', roughness: 0.95 }));
    const hillGeo = track(new THREE.SphereGeometry(7, 40, 20));
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.scale.set(1.9, 0.24, 0.6);
    hill.position.set(0, -5.25, -6);
    scene.add(hill);

    const dustCount = 60;
    const dustGeo = track(new THREE.BufferGeometry());
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 16;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 9 + 0.5;
      dustPos[i * 3 + 2] = -2 - Math.random() * 7;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = track(new THREE.PointsMaterial({ color: '#FFFDF2', size: 0.07, transparent: true, opacity: 0.7, depthWrite: false }));
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // ---- the basket ----
    const basket = new THREE.Group();
    const basketBody = new THREE.Mesh(
      new RoundedBoxGeometry(1.95, 0.95, 0.85, 5, 0.22),
      new THREE.MeshStandardMaterial({ color: '#E39A52', roughness: 0.65 })
    );
    const basketRim = new THREE.Mesh(
      new RoundedBoxGeometry(2.2, 0.3, 1.0, 5, 0.14),
      new THREE.MeshStandardMaterial({ color: '#FFB65C', roughness: 0.5 })
    );
    basketRim.position.y = 0.5;
    const basketEyes = new THREE.Group();
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#1F2A57', roughness: 0.3 });
    const eyeGeo = new THREE.SphereGeometry(0.12, 16, 12);
    const pupilGeo = new THREE.SphereGeometry(0.06, 12, 10);
    [-0.36, 0.36].forEach((x) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(x, 0.52, 0.48);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(x, 0.52, 0.58);
      basketEyes.add(eye, pupil);
    });
    basket.add(basketBody, basketRim, basketEyes);
    basket.position.set(0, -3.15, 0);
    scene.add(basket);

    // ---- the four falling letter blocks ----
    const blockGeo = new RoundedBoxGeometry(1.0, 1.0, 0.5, 5, 0.18);
    const faceGeo = new THREE.PlaneGeometry(0.9, 0.9);
    const texCache = new Map();
    const blocks = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#FFC53D', roughness: 0.42, metalness: 0.02 });
      const faceMat = new THREE.MeshBasicMaterial({ map: null, transparent: true });
      const body = new THREE.Mesh(blockGeo, bodyMat);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.z = 0.27;
      g.add(body, face);
      g.userData = { index: i, item: null, bodyMat, faceMat, vy: 1, caught: false, phase: i * 1.4 };
      g.visible = false;
      scene.add(g);
      blocks.push(g);
    }

    // ---------- game state ----------
    let alive = true;
    let started = false;
    let locked = true;
    let roundIndex = 0;
    let score = 0;
    let deck = [];
    let current = null;
    let halfW = 2;
    let basketTx = 0;
    const keys = { left: false, right: false };
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hitPoint = new THREE.Vector3();

    function resize() {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const hgt = Math.max(1, rect.height);
      renderer.setSize(w, hgt);
      camera.aspect = w / hgt;
      camera.updateProjectionMatrix();
      halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z * camera.aspect;
      if (basket) basketTx = clamp(basketTx, -(halfW - 1.25), halfW - 1.25);
    }
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
    }

    const boardEdge = () => Math.max(0.9, halfW - 0.85);
    const randX = () => (Math.random() * 2 - 1) * boardEdge();

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg catch-msg show' + (kind === 'good' ? ' g-msg--good' : kind === 'bad' ? ' g-msg--bad' : '');
      later(() => { msg.className = 'g-msg catch-msg'; }, 950);
    }

    function sayClue() {
      if (!current) return;
      speak(`Catch the letter that says ${current.say || current.sound}, like in ${current.word}.`, { rate: 0.84 });
    }

    function setBlockItem(block, item) {
      const u = block.userData;
      u.item = item;
      u.bodyMat.color.set(item.color);
      if (!texCache.has(item.l)) texCache.set(item.l, letterTexture(item));
      u.faceMat.map = texCache.get(item.l);
      u.faceMat.needsUpdate = true;
    }

    function startRound() {
      current = deck[roundIndex];
      roundEl.textContent = `${roundIndex + 1}/${ROUNDS}`;
      cueEl.replaceChildren(h('img', { class: 'catch-cue-img', src: current.symbol, alt: '' }));
      wordEl.textContent = current.word;
      const pool = LETTERS.filter((l) => l.l !== current.l && l.sound !== current.sound);
      const choices = shuffle([current, ...shuffle(pool).slice(0, 3)]);
      const xs = shuffle([-1, -0.34, 0.34, 1].map((k) => k * boardEdge()));
      blocks.forEach((block, i) => {
        const u = block.userData;
        setBlockItem(block, choices[i]);
        u.caught = false;
        u.vy = 0.86 + i * 0.1;
        u.x = clamp(xs[i] + (Math.random() - 0.5) * 0.3, -boardEdge(), boardEdge());
        block.position.set(u.x, 4.3 + i * 1.5, 0);
        block.rotation.set(0, 0, 0);
        block.scale.setScalar(0.001);
        block.visible = true;
      });
      locked = false;
      later(sayClue, 350);
    }

    function catchLetter(block) {
      const u = block.userData;
      const right = u.item && current && u.item.l === current.l;
      if (right) {
        locked = true;
        u.caught = true;
        score += 10;
        scoreEl.textContent = String(score);
        const cheer = praise();
        recordTry(current.l, true);
        sfx('correct');
        confetti(stage, 70);
        showMsg(cheer, 'good');
        speak(`${current.l}! ${current.word}! ${cheer}`, { rate: 0.86 });
        basket.userData.hop = 0.001;
        later(() => {
          roundIndex++;
          if (roundIndex >= ROUNDS) finish();
          else startRound();
        }, 1400);
      } else {
        recordTry(current.l, false);
        sfx('wrong');
        showMsg('Almost! Try again', 'bad');
        later(() => { if (!locked && alive) sayClue(); }, 1000);
        u.caught = true;
        block.scale.setScalar(0.001);
        later(() => {
          if (!alive) return;
          u.caught = false;
          u.x = randX();
          block.position.set(u.x, 4.6, 0);
          block.rotation.set(0, 0, 0);
        }, 450);
      }
    }

    function finish() {
      locked = true;
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      sfx('win');
      confetti(stage, 120);
      showMsg('You did it!', 'good');
      later(() => {
        overlay.innerHTML = '';
        overlay.hidden = false;
        overlay.append(h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🎉'),
          h('h3', { class: 'g-title' }, 'Great catching!'),
          h('p', { class: 'g-text' }, `You caught all ${ROUNDS} SenseAble letters and scored ${score} points.`),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Play again')
        ));
      }, 1100);
    }

    function startGame() {
      started = true;
      overlay.hidden = true;
      overlay.innerHTML = '';
      roundIndex = 0;
      score = 0;
      scoreEl.textContent = '0';
      tip.classList.remove('is-off');
      // A deep link (?letter=M) starts with that letter.
      const first = opts.letter && opts.letter.l ? LETTERS.find((l) => l.l === opts.letter.l) : null;
      deck = shuffle(LETTERS);
      if (first) deck = [first, ...deck.filter((l) => l.l !== first.l)];
      deck = deck.slice(0, ROUNDS);
      startRound();
      later(() => tip.classList.add('is-off'), 6500);
    }

    // ---------- pointer and key input ----------
    const steerTo = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(plane, hitPoint)) {
        basketTx = clamp(hitPoint.x, -(halfW - 1.25), halfW - 1.25);
      }
    };
    let dragging = false;
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.tx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointer.ty = clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
    };
    const onDown = (e) => {
      dragging = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      steerTo(e.clientX, e.clientY);
      if (e.pointerType !== 'touch') onMove(e);
    };
    const onDrag = (e) => {
      if (!dragging) return;
      steerTo(e.clientX, e.clientY);
    };
    const onUp = (e) => {
      dragging = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      pointer.tx = 0; pointer.ty = 0;
    };
    const onLeave = () => {
      pointer.tx = 0; pointer.ty = 0;
    };
    const modalOpen = () => stage.offsetParent !== null;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = e.type === 'keydown';
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = e.type === 'keydown';
      else return;
      if (!modalOpen()) {
        keys.left = false; keys.right = false;
        return;
      }
      e.preventDefault();
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onDrag);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    hearBtn.addEventListener('click', sayClue);

    let hidden = false;
    const onVis = () => { hidden = document.hidden; };
    document.addEventListener('visibilitychange', onVis);

    // ---------- render loop ----------
    const clock = new THREE.Clock();
    let raf = 0;
    let t = 0;
    let stopped = false;

    const frame = () => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, clock.getDelta());
      if (hidden) return;
      t += dt;
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;
      camera.position.x = pointer.x * 0.3;
      camera.position.y = 0.5 - pointer.y * 0.2;
      camera.lookAt(0, 0.15, 0);
      dust.rotation.y += dt * 0.02;
      sun.rotation.y += dt * 0.2;
      clouds.forEach((c) => {
        const cd = c.userData;
        c.position.x = cd.baseX + Math.sin(t * cd.speed + cd.baseX) * 0.9;
      });

      // Basket: keys, glide to the pointer, and a happy hop on a catch.
      if (keys.left) basketTx -= dt * 5.2;
      if (keys.right) basketTx += dt * 5.2;
      basketTx = clamp(basketTx, -(halfW - 1.25), halfW - 1.25);
      basket.position.x += (basketTx - basket.position.x) * Math.min(1, dt * 11);
      basket.position.y = -3.15 + Math.sin(t * 2.2) * 0.03;
      basket.rotation.z = (basketTx - basket.position.x) * -0.12;
      if (basket.userData.hop > 0 && basket.userData.hop < 1) {
        basket.userData.hop = Math.min(1, basket.userData.hop + dt * 2.6);
        basket.position.y += Math.sin(basket.userData.hop * Math.PI) * 0.45;
      } else if (basket.userData.hop >= 1) {
        basket.userData.hop = 0;
      }
      const blink = (t % 3.4) < 0.13 ? 0.15 : 1;
      basketEyes.scale.y += (blink - basketEyes.scale.y) * Math.min(1, dt * 22);

      // Falling blocks
      blocks.forEach((block) => {
        const u = block.userData;
        if (!u.caught && started) {
          block.position.y -= u.vy * dt;
          if (block.scale.x < 1) block.scale.setScalar(Math.min(1, block.scale.x + dt * 3.4));
          block.rotation.y = Math.sin(t * 0.8 + u.phase) * 0.22;
          block.rotation.z = Math.sin(t * 1.3 + u.phase) * 0.08;
          if (block.position.y < -4.2) {
            // Missed: float back to the top so the round can always be won.
            u.x = randX();
            block.position.set(u.x, 4.4, 0);
          }
          const caughtNow = locked === false && started
            && block.position.y <= basket.position.y + 0.72
            && Math.abs(block.position.x - basket.position.x) <= 1.22;
          if (caughtNow) catchLetter(block);
        } else if (!u.caught) {
          block.rotation.y = Math.sin(t * 0.8 + u.phase) * 0.22;
        }
      });

      renderer.render(scene, camera);
    };
    frame();

    showStart();

    return () => {
      alive = false;
      stopped = true;
      started = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onDrag);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      hearBtn.removeEventListener('click', sayClue);
      if (ro) ro.disconnect();
      stopSpeech();
      texCache.forEach((tex) => tex.dispose());
      texCache.clear();
      blocks.forEach((b) => { b.userData.bodyMat.dispose(); b.userData.faceMat.dispose(); });
      blockGeo.dispose();
      faceGeo.dispose();
      eyeGeo.dispose();
      pupilGeo.dispose();
      eyeMat.dispose();
      pupilMat.dispose();
      basketBody.geometry.dispose();
      basketBody.material.dispose();
      basketRim.geometry.dispose();
      basketRim.material.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      style.remove();
    };
  },
};
