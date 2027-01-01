// Sound Pals (3D) — meet four bouncy pals. Each pal wears a SenseAble
// picture clue. Tap the pal that matches the clue you see and the sound you hear.
// three.js (MIT). Every texture is drawn in code; every sound comes from audio.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { h, shuffle, confetti, LETTERS, PHONICS_MARKS, drawSymbol, getSymbolImage } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const ROUNDS = 8;
const MARK_ROUNDS = 2;
const FOV = 42;
const CAM_Z = 10.5;

const SHORT_VOWELS = (PHONICS_MARKS.find((g) => g.title === 'Short vowels') || { items: [] }).items;
LETTERS.forEach((item) => getSymbolImage(item));

// ---- Round items -----------------------------------------------------------
function letterItem(l) {
  return {
    key: 'L' + l.l, kind: 'letter', display: l.l, cue: l.cue, symbol: l.symbol, word: l.word,
    color: l.color, sound: l.sound, say: l.say || l.sound, ask: 'Find the letter',
  };
}
function markItem(m) {
  const src = LETTERS.find((l) => l.word === m.word) || {};
  return {
    key: 'M' + m.mark, kind: 'mark', display: m.mark, cue: src.cue || '⭐', symbol: src.symbol, word: m.word,
    color: src.color || '#FFC53D', sound: src.sound || '', say: src.say || src.sound || '', ask: 'Find the vowel mark',
  };
}

function buildRounds(firstLetter) {
  const first = firstLetter ? letterItem(firstLetter) : null;
  const rest = shuffle(LETTERS.map(letterItem).filter((it) => !first || it.key !== first.key)).slice(0, (first ? ROUNDS - MARK_ROUNDS - 1 : ROUNDS - MARK_ROUNDS));
  const marks = shuffle(SHORT_VOWELS.map(markItem)).slice(0, MARK_ROUNDS);
  return [...(first ? [first] : []), ...rest, ...marks].slice(0, ROUNDS);
}

function buildOptions(target) {
  const pool = target.kind === 'letter'
    ? LETTERS.map(letterItem).filter((it) => it.key !== target.key)
    : SHORT_VOWELS.map(markItem).filter((it) => it.key !== target.key);
  return shuffle([target, ...shuffle(pool).slice(0, 3)]);
}

// ---- Cute face card texture (drawn in code) --------------------------------
const CARD = 512;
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

function palTexture(item) {
  const c = document.createElement('canvas');
  c.width = c.height = CARD;
  const x = c.getContext('2d');
  const pad = 26;
  const size = CARD - pad * 2;

  // soft cream sticker card with a shadow
  x.save();
  x.shadowColor = 'rgba(28,15,58,0.28)';
  x.shadowBlur = 22;
  x.shadowOffsetY = 8;
  roundPath(x, pad, pad, size, size, 112);
  x.fillStyle = '#FFF9F0';
  x.fill();
  x.restore();

  // candy tint behind the letter
  x.save();
  x.globalAlpha = 0.24;
  x.beginPath();
  x.arc(CARD / 2, 208, 138, 0, Math.PI * 2);
  x.fillStyle = item.color;
  x.fill();
  x.restore();

  // rosy cheeks
  x.fillStyle = 'rgba(255,126,182,0.5)';
  x.beginPath(); x.arc(112, 396, 24, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(400, 396, 24, 0, Math.PI * 2); x.fill();

  // big letter or vowel mark
  x.fillStyle = '#1F2A57';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 236px "Baloo 2", "Arial Rounded MT Bold", Arial, sans-serif';
  x.fillText(item.display, CARD / 2, 214);

  // SenseAble picture clue, in a white sticker tile
  x.save();
  x.fillStyle = '#FFFFFF';
  x.strokeStyle = 'rgba(31,42,87,0.12)';
  x.lineWidth = 4;
  roundPath(x, 158, 312, 196, 162, 30);
  x.fill();
  x.stroke();
  if (!drawSymbol(x, item, 172, 322, 168, 142)) {
    x.fillStyle = '#1F2A57';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '112px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    x.fillText(item.cue, CARD / 2, 396);
  }
  x.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function easeOutBack(g) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(g - 1, 3) + c1 * Math.pow(g - 1, 2);
}

const CSS = `
.pals-wrap { position:absolute; inset:0; overflow:hidden; background:
  radial-gradient(70% 60% at 50% 8%, #FFF6E0 0%, #E4F5FF 48%, #C9ECFF 100%); }
.pals-canvas { position:absolute; inset:0; display:block; touch-action:none; cursor:default; z-index:1; }
.pals-prompt { gap:10px; }
.pals-cue { font-size:1.9em; line-height:1; display:inline-flex; align-items:center; }
.pals-cue-img { width:48px; height:44px; object-fit:contain; background:#fff; border:2px solid #E4EEF7; border-radius:10px; padding:2px; box-sizing:border-box; }
.pals-find { display:inline-flex; flex-direction:column; line-height:1.1; }
.pals-find small { font-family:var(--font-body); font-weight:800; font-size:.72rem; color:var(--ink-soft); }
.pals-word { font-family:var(--font-display); font-weight:800; }
.pals-hear { background:var(--sky); min-height:44px; justify-content:center; }
.pals-stats { display:flex; flex-direction:column; align-items:flex-end; gap:8px; }
.pals-msg { top: 44%; }
@media (max-width: 640px) {
  .pals-prompt { padding:7px 11px; gap:7px; font-size:.92rem; }
  .pals-cue { font-size:1.5em; }
  .pals-cue-img { width:40px; height:36px; }
  .pals-hear { padding:7px 12px; font-size:.8rem; }
}
`;

export default {
  id: 'pals',
  title: 'Sound Pals',
  type: '3D',

  mount(stage, ctx = {}) {
    const opts = ctx.opts || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'pals-wrap' });

    // ---------- HUD ----------
    const cueEl = h('span', { class: 'pals-cue', 'aria-hidden': 'true' });
    const findSmall = h('small', null, 'Find the letter');
    const wordEl = h('span', { class: 'pals-word' }, 'apple');
    const hearBtn = h('button', { class: 'g-btn g-btn--sm pals-hear', type: 'button', 'aria-label': 'Hear the clue' }, '🔊 Hear it');
    const prompt = h('div', { class: 'g-prompt pals-prompt' }, cueEl, h('span', { class: 'pals-find' }, findSmall, wordEl), hearBtn);
    const scoreEl = h('span', null, '0');
    const roundEl = h('span', null, `1/${ROUNDS}`);
    const stats = h('div', { class: 'pals-stats' },
      h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl),
      h('div', { class: 'g-stat' }, 'Pal ', roundEl)
    );
    const hud = h('div', { class: 'g-hud' }, prompt, stats);
    const msg = h('div', { class: 'g-msg pals-msg' }, 'Yay!');

    // ---------- overlay (start / win) ----------
    const overlay = h('div', { class: 'g-layer' });
    const showStart = () => {
      overlay.innerHTML = '';
      overlay.hidden = false;
      overlay.append(h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧸'),
        h('h3', { class: 'g-title' }, 'Sound Pals'),
        h('p', { class: 'g-text' }, 'Look at the picture clue. Then tap the bouncy pal that shows the right letter or sound mark. Listen for the sound to help you.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start')
      ));
    };

    stage.prepend(style);
    stage.append(wrap, hud, msg, overlay);

    // ---------- three.js setup ----------
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      overlay.hidden = false;
      overlay.innerHTML = '';
      overlay.append(h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧸'),
        h('h3', { class: 'g-title' }, '3D is not available here'),
        h('p', { class: 'g-text' }, 'This device blocked WebGL. Try another browser, or play the 2D games.')
      ));
      return () => { style.remove(); stopSpeech(); };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.className = 'pals-canvas';
    canvas.setAttribute('aria-label', 'Sound Pals 3D play area');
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

    // ---- scene dressing: sun, clouds, grassy hill, flowers, sparkles ----
    const disposables = [];
    const track = (o) => { disposables.push(o); return o; };

    const sun = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.78, 32, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#FFD65C' }))
    );
    sun.position.set(-4.4, 3.2, -6);
    scene.add(sun);

    const cloudMat = track(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, transparent: true, opacity: 0.92 }));
    const cloudGeo = track(new THREE.SphereGeometry(1, 18, 14));
    const clouds = [];
    [[-4.6, 2.1, -5], [0.6, 2.7, -7], [4.8, 1.9, -5.5], [-1.8, 3.3, -8]].forEach((p, ci) => {
      const g = new THREE.Group();
      [[0, 0, 0, 0.62], [0.55, -0.08, 0, 0.46], [-0.55, -0.1, 0, 0.42], [0.1, 0.22, 0, 0.42]].forEach(([x, y, z, s]) => {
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

    const ground = new THREE.Mesh(
      track(new THREE.CylinderGeometry(5.6, 6, 0.5, 48)),
      track(new THREE.MeshStandardMaterial({ color: '#A9E7BF', roughness: 0.95 }))
    );
    ground.position.set(0, -2.05, -0.8);
    scene.add(ground);

    const flowerGeo = track(new THREE.SphereGeometry(0.11, 12, 10));
    const flowerCols = ['#FF7EB6', '#FFD65C', '#FFFFFF', '#B79CFF'];
    [[-2.9, -1.78, 1.4], [-1.5, -1.78, 2.1], [0.4, -1.78, 2.3], [2.6, -1.78, 1.5], [3.6, -1.78, 0.4], [-3.8, -1.78, 0.2], [1.7, -1.78, 2.9], [-0.8, -1.78, 3.0]].forEach((p, i) => {
      const f = new THREE.Mesh(flowerGeo, track(new THREE.MeshStandardMaterial({ color: flowerCols[i % flowerCols.length], roughness: 0.6 })));
      f.position.set(...p);
      scene.add(f);
    });

    const dustCount = 70;
    const dustGeo = track(new THREE.BufferGeometry());
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 17;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 10 + 1;
      dustPos[i * 3 + 2] = -2 - Math.random() * 7;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = track(new THREE.PointsMaterial({ color: '#FFFDF2', size: 0.075, transparent: true, opacity: 0.7, depthWrite: false }));
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // ---- the four pals ----
    const bodyGeo = new RoundedBoxGeometry(1.5, 1.5, 0.62, 6, 0.26);
    const cardGeo = new THREE.PlaneGeometry(1.38, 1.38);
    const eyeGeo = new THREE.SphereGeometry(0.135, 18, 14);
    const pupilGeo = new THREE.SphereGeometry(0.07, 14, 12);
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#1F2A57', roughness: 0.3 });
    const texCache = new Map();

    const pals = [];
    const palBodies = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#FFC53D', roughness: 0.42, metalness: 0.02 });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const cardMat = new THREE.MeshBasicMaterial({ map: null, transparent: true });
      const card = new THREE.Mesh(cardGeo, cardMat);
      card.position.z = 0.325;
      const eyes = new THREE.Group();
      [-0.34, 0.34].forEach((x) => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 0.83, 0.16);
        eye.scale.set(1, 1, 0.7);
        const pupil = new THREE.Mesh(pupilGeo, pupilMat);
        pupil.position.set(x, 0.84, 0.27);
        eyes.add(eye, pupil);
      });
      g.add(body, card, eyes);
      g.userData = {
        index: i, item: null,
        bodyMat, cardMat, tex: null, eyes,
        state: 'idle', hovered: false,
        phase: i * 1.7,
        home: new THREE.Vector3(0, 0, 0),
        baseScale: 0.9, grow: 0, wobble: 0, jump: 0, blink: 1 + i * 1.3, blinkT: 0,
      };
      scene.add(g);
      pals.push(g);
      palBodies.push(body);
      body.userData.pal = g;
    }

    // ---------- game state ----------
    let alive = true;
    let started = false;
    let locked = true;
    let roundIndex = 0;
    let score = 0;
    let rounds = [];
    let current = null;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function layout() {
      const aspect = Math.max(0.35, camera.aspect || 1);
      const halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z * aspect;
      const wide = aspect >= 1.05;
      if (wide) {
        const base = 0.92;
        const spacing = Math.min(2.05, (halfW * 2 - 0.7 - 1.5 * base) / 3);
        pals.forEach((pal, i) => {
          pal.userData.home.set((i - 1.5) * spacing, -0.12 + (i % 2 === 0 ? 0.1 : -0.1), 0);
          pal.userData.baseScale = base;
        });
      } else {
        const base = Math.min(0.84, (halfW * 2 - 0.5) / 4.4);
        const spacing = Math.min(1.9, halfW * 2 - 0.3 - 1.5 * base);
        pals.forEach((pal, i) => {
          const col = i % 2;
          const row = Math.floor(i / 2);
          pal.userData.home.set((col - 0.5) * spacing, row === 0 ? 0.8 : -0.92, 0);
          pal.userData.baseScale = base;
        });
      }
      pals.forEach((pal) => {
        const u = pal.userData;
        if (u.state !== 'correct') pal.position.set(u.home.x, u.home.y, u.home.z);
      });
    }

    function resize() {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const hgt = Math.max(1, rect.height);
      renderer.setSize(w, hgt);
      camera.aspect = w / hgt;
      camera.updateProjectionMatrix();
      layout();
    }
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg pals-msg show' + (kind === 'good' ? ' g-msg--good' : kind === 'bad' ? ' g-msg--bad' : '');
      later(() => { msg.className = 'g-msg pals-msg'; }, 950);
    }

    function sayClue() {
      if (!current) return;
      const who = current.kind === 'letter' ? 'letter' : 'short vowel mark';
      const spoken = current.say || current.sound;
      const snd = spoken ? `, ${spoken},` : '';
      speak(`Find the ${who} that says${snd} like ${current.word}.`, { rate: 0.84 });
    }

    function setPalItem(pal, item) {
      const u = pal.userData;
      u.item = item;
      u.bodyMat.color.set(item.color);
      if (!texCache.has(item.key)) texCache.set(item.key, palTexture(item));
      u.tex = texCache.get(item.key);
      u.cardMat.map = u.tex;
      u.cardMat.needsUpdate = true;
    }

    function startRound() {
      current = rounds[roundIndex];
      roundEl.textContent = `${roundIndex + 1}/${ROUNDS}`;
      if (current.kind === 'letter') cueEl.replaceChildren(h('img', { class: 'pals-cue-img', src: current.symbol, alt: '' }));
      else cueEl.textContent = current.display;
      findSmall.textContent = current.ask;
      wordEl.textContent = current.word;
      const options = buildOptions(current);
      pals.forEach((pal, i) => {
        const u = pal.userData;
        setPalItem(pal, options[i]);
        u.state = 'idle';
        u.hovered = false;
        u.grow = 0;
        u.wobble = 0;
        u.jump = 0;
        pal.position.set(u.home.x, u.home.y, u.home.z);
        pal.rotation.set(0, 0, 0);
        pal.scale.setScalar(0.001);
      });
      locked = false;
      later(sayClue, 350);
    }

    function tapPal(pal) {
      const u = pal.userData;
      if (!started || locked || u.state !== 'idle') return;
      if (u.item && current && u.item.key === current.key) {
        locked = true;
        u.state = 'correct';
        u.hovered = false;
        u.jump = 0.001;
        score += 10;
        scoreEl.textContent = String(score);
        const cheer = praise();
        if (current.kind === 'letter') recordTry(current.display, true);
        sfx('correct');
        confetti(stage, 70);
        showMsg(cheer, 'good');
        if (current.kind === 'letter') speak(`${current.display}! ${current.word}! ${cheer}`, { rate: 0.86 });
        else speak(`${current.word}! ${cheer}`, { rate: 0.86 });
        later(() => {
          roundIndex++;
          if (roundIndex >= rounds.length) finish();
          else startRound();
        }, 1650);
      } else {
        u.wobble = 0.45;
        if (current.kind === 'letter') recordTry(current.display, false);
        sfx('wrong');
        showMsg('Almost! Try again', 'bad');
        later(() => { if (!locked && alive) sayClue(); }, 1000);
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
          h('h3', { class: 'g-title' }, 'Sound pal!'),
          h('p', { class: 'g-text' }, `You matched all ${ROUNDS} SenseAble clues and scored ${score} points.`),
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
      const firstLetter = opts.letter && opts.letter.l ? opts.letter : null;
      rounds = buildRounds(firstLetter);
      startRound();
    }

    // ---------- pointer input ----------
    const setPointer = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointer.tx = Math.max(-1, Math.min(1, ndc.x));
      pointer.ty = Math.max(-1, Math.min(1, ndc.y));
      return true;
    };
    const pickPal = () => {
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(palBodies, false);
      for (const hit of hits) {
        const pal = hit.object.userData.pal;
        if (pal && pal.userData.state === 'idle') return pal;
      }
      return null;
    };
    const onMove = (e) => {
      if (!setPointer(e)) return;
      if (e.pointerType === 'touch') return;
      const found = (started && !locked) ? pickPal() : null;
      pals.forEach((p) => { p.userData.hovered = (p === found); });
      canvas.style.cursor = found ? 'pointer' : 'default';
    };
    const onDown = (e) => {
      if (!setPointer(e)) return;
      if (!started || locked) return;
      const found = pickPal();
      if (found) tapPal(found);
    };
    const onLeave = () => {
      pals.forEach((p) => { p.userData.hovered = false; });
      canvas.style.cursor = 'default';
      pointer.tx = 0; pointer.ty = 0;
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerleave', onLeave);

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
      camera.position.x = pointer.x * 0.42;
      camera.position.y = 0.5 - pointer.y * 0.26;
      camera.lookAt(0, 0.15, 0);
      dust.rotation.y += dt * 0.02;
      sun.rotation.y += dt * 0.2;

      clouds.forEach((c) => {
        const cd = c.userData;
        c.position.x = cd.baseX + Math.sin(t * cd.speed + cd.baseX) * 0.9;
        c.position.y += Math.sin(t * 0.9 + cd.baseX) * dt * 0.08;
      });

      pals.forEach((pal) => {
        const u = pal.userData;
        // blink
        u.blink -= dt;
        if (u.blink <= 0) { u.blink = 2.2 + Math.random() * 2.6; u.blinkT = 0.14; }
        let eyeY = 1;
        if (u.blinkT > 0) { u.blinkT -= dt; eyeY = 0.14; }
        u.eyes.scale.y += (eyeY - u.eyes.scale.y) * Math.min(1, dt * 20);

        if (u.state === 'correct') {
          // happy jump, spin, then settle
          if (u.jump > 0 && u.jump < 1) {
            u.jump = Math.min(1, u.jump + dt * 2.1);
            const k = u.jump;
            pal.position.y = u.home.y + Math.sin(k * Math.PI) * 0.7 + (1 - k) * 0;
            pal.scale.setScalar(u.baseScale * (1 + Math.sin(k * Math.PI) * 0.22));
            pal.rotation.y = k * Math.PI * 2;
            pal.rotation.z = Math.sin(k * Math.PI * 2) * 0.12;
            if (k >= 1) {
              pal.rotation.y = 0;
              pal.rotation.z = 0;
              pal.position.set(u.home.x, u.home.y + 0.06, 0);
              pal.scale.setScalar(u.baseScale);
            }
          } else if (u.jump >= 1) {
            pal.position.y = u.home.y + 0.06 + Math.sin(t * 5 + u.phase) * 0.04;
          }
          return;
        }

        // pop-in
        if (u.grow < 1) {
          u.grow = Math.min(1, u.grow + dt * 3.4);
          pal.scale.setScalar(Math.max(0.001, u.baseScale * easeOutBack(u.grow)));
        }
        const hover = u.hovered && started && !locked;
        const target = u.baseScale * (hover ? 1.13 : 1);
        if (u.grow >= 1) {
          const s = pal.scale.x + (target - pal.scale.x) * Math.min(1, dt * 12);
          pal.scale.setScalar(s);
        }
        pal.position.x = u.home.x;
        pal.position.z = u.home.z;
        pal.position.y = u.home.y + Math.sin(t * 1.5 + u.phase) * 0.09;
        pal.rotation.y = Math.sin(t * 0.7 + u.phase) * 0.16 + Math.sin(t * 2.1 + u.phase) * 0.02;
        pal.rotation.x = Math.sin(t * 1.1 + u.phase) * 0.05;
        if (u.wobble > 0) {
          u.wobble = Math.max(0, u.wobble - dt);
          const w = u.wobble / 0.45;
          pal.rotation.z = Math.sin(t * 42) * 0.16 * w;
          pal.position.x += Math.sin(t * 42) * 0.03 * w;
        } else {
          pal.rotation.z += (0 - pal.rotation.z) * Math.min(1, dt * 12);
        }
        const glow = u.wobble > 0 ? 0.5 * (u.wobble / 0.45) : 0;
        u.bodyMat.emissive.set('#FF6B6B');
        u.bodyMat.emissiveIntensity += (glow - u.bodyMat.emissiveIntensity) * Math.min(1, dt * 10);
      });

      renderer.render(scene, camera);
    };
    frame();

    layout();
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
      canvas.removeEventListener('pointerleave', onLeave);
      hearBtn.removeEventListener('click', sayClue);
      if (ro) ro.disconnect();
      stopSpeech();
      texCache.forEach((tex) => tex.dispose());
      texCache.clear();
      pals.forEach((pal) => {
        pal.userData.bodyMat.dispose();
        pal.userData.cardMat.dispose();
      });
      bodyGeo.dispose();
      cardGeo.dispose();
      eyeGeo.dispose();
      pupilGeo.dispose();
      eyeMat.dispose();
      pupilMat.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      style.remove();
    };
  },
};
