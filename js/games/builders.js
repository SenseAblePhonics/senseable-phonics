// Block Builders (3D) — spin letter blocks and stack them to build a word.
// three.js (MIT). Every texture is drawn in code; every sound comes from audio.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { h, shuffle, confetti, LETTER_BY_CHAR } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

const WORDS = [
  { w: 'cat', emoji: '🐱' },
  { w: 'sun', emoji: '☀️' },
  { w: 'pig', emoji: '🐷' },
  { w: 'dog', emoji: '🐶' },
  { w: 'hat', emoji: '🎩' },
  { w: 'bug', emoji: '🐛' },
  { w: 'bed', emoji: '🛏️' },
  { w: 'fox', emoji: '🦊' },
];
const ROUNDS = 6;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const FOV = 40;
const CAM_Z = 9;
const CAM_Y = 0.6;

const CSS = `
.bld-wrap { position:absolute; inset:0; overflow:hidden; background:
  radial-gradient(60% 55% at 50% 18%, #4A2F8F 0%, #2A1658 46%, #150B31 100%); }
.bld-wrap::after { content:''; position:absolute; inset:0; pointer-events:none; opacity:.18;
  background-image: radial-gradient(rgba(255,248,239,.9) 1px, transparent 1.3px); background-size: 28px 28px; }
.bld-canvas { position:absolute; inset:0; display:block; touch-action:none; cursor:default; z-index:1; }
.bld-prompt { gap:12px; }
.bld-emoji { font-size:1.9em; line-height:1; }
.bld-slots { display:inline-flex; gap:6px; }
.bld-slot { display:inline-grid; place-items:center; min-width:1.5em; height:1.55em; padding:0 .18em; border-radius:10px;
  background:rgba(28,15,58,.1); border:2px dashed rgba(28,15,58,.4); color:transparent; font-family:var(--font-display); font-weight:800; }
.bld-slot.filled { background:var(--ink); border:2px solid var(--ink); color:var(--sun); }
.bld-hear { background:var(--sky); }
.bld-stats { display:flex; flex-direction:column; align-items:flex-end; gap:8px; }
.bld-msg { top: 44%; }
@media (max-width: 640px) {
  .bld-emoji { font-size:1.5em; }
  .bld-prompt { padding:8px 12px; gap:8px; }
  .bld-hear { padding:7px 12px; font-size:.8rem; }
}
`;

function blockTexture(letter) {
  const info = LETTER_BY_CHAR[letter] || { color: '#FF5B2E' };
  const bg = info.color;
  const fg = (bg === '#8B5CF6') ? '#FFF8EF' : '#1C0F3A';
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, 256, 256);
  // soft top light + inner frame
  const grad = x.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,.28)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,.14)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(28,15,58,.28)';
  x.lineWidth = 10;
  const r = 34;
  x.beginPath();
  x.moveTo(16 + r, 16);
  x.arcTo(240, 16, 240, 240, r);
  x.arcTo(240, 240, 16, 240, r);
  x.arcTo(16, 240, 16, 16, r);
  x.arcTo(16, 16, 240, 16, r);
  x.closePath();
  x.stroke();
  x.fillStyle = fg;
  x.font = '800 178px "Bricolage Grotesque", "Arial Rounded MT Bold", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(letter, 128, 138);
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

export default {
  id: 'builders',
  title: 'Block Builders',
  type: '3D',

  mount(stage, api = {}) {
    const opts = api.opts || {};
    const style = h('style', {}, CSS);
    const wrap = h('div', { class: 'bld-wrap' });

    // ---------- HUD ----------
    const emojiEl = h('span', { class: 'bld-emoji', 'aria-hidden': 'true' }, '🐱');
    const slots = [0, 1, 2].map(() => h('span', { class: 'bld-slot' }, '_'));
    const hearBtn = h('button', { class: 'g-btn g-btn--sm bld-hear', type: 'button', 'aria-label': 'Hear the word' }, '🔊 Hear it');
    const prompt = h('div', { class: 'g-prompt bld-prompt' }, emojiEl, h('span', { class: 'bld-slots' }, ...slots), hearBtn);
    const scoreEl = h('span', {}, '0');
    const roundEl = h('span', {}, `1/${ROUNDS}`);
    const stats = h('div', { class: 'bld-stats' },
      h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl),
      h('div', { class: 'g-stat' }, 'Word ', roundEl)
    );
    const hud = h('div', { class: 'g-hud' }, prompt, stats);
    const msg = h('div', { class: 'g-msg bld-msg' }, 'Yes!');

    // ---------- overlay (start / win) ----------
    const overlay = h('div', { class: 'g-layer' });
    const showStart = () => {
      overlay.innerHTML = '';
      overlay.hidden = false;
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧱'),
        h('h3', { class: 'g-title' }, 'Block Builders'),
        h('p', { class: 'g-text' }, 'Look at the picture. Tap the blocks in order to build the word.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start')
      );
      overlay.append(panel);
    };

    stage.append(wrap, hud, msg, overlay);
    // style must live inside stage so cleanup removes it; append after wrap
    stage.prepend(style);

    // ---------- three.js setup ----------
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      overlay.hidden = false;
      overlay.innerHTML = '';
      overlay.append(h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧱'),
        h('h3', { class: 'g-title' }, '3D is not available here'),
        h('p', { class: 'g-text' }, 'This device blocked WebGL. Try another browser, or play the 2D games.')
      ));
      return () => { style.remove(); stopSpeech(); };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.className = 'bld-canvas';
    canvas.setAttribute('aria-label', 'Block Builders 3D play area');
    wrap.append(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    camera.position.set(0, CAM_Y, CAM_Z);
    camera.lookAt(0, 0.1, 0);

    scene.add(new THREE.AmbientLight('#ffffff', 0.9));
    const key = new THREE.DirectionalLight('#fff4e0', 1.9);
    key.position.set(3, 6, 8);
    scene.add(key);
    const rimA = new THREE.PointLight('#FF5B2E', 40, 30);
    rimA.position.set(-6, -1, 5);
    scene.add(rimA);
    const rimB = new THREE.PointLight('#00BFA6', 40, 30);
    rimB.position.set(6, 2, 4);
    scene.add(rimB);

    // soft dust
    const dustCount = 90;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 14;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 9;
      dustPos[i * 3 + 2] = -2 - Math.random() * 8;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: '#FFF8EF', size: 0.06, transparent: true, opacity: 0.55, depthWrite: false });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // sockets
    const ringGeo = new THREE.TorusGeometry(0.5, 0.07, 16, 56);
    const glowGeo = new THREE.CircleGeometry(0.42, 40);
    const sockets = [0, 1, 2].map(() => {
      const mat = new THREE.MeshStandardMaterial({ color: '#FFF8EF', roughness: 0.35, metalness: 0.1, emissive: '#00BFA6', emissiveIntensity: 0.16 });
      const ring = new THREE.Mesh(ringGeo, mat);
      const glowMat = new THREE.MeshBasicMaterial({ color: '#00BFA6', transparent: true, opacity: 0.1, depthWrite: false });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.z = -0.02;
      ring.add(glow);
      scene.add(ring);
      ring.userData = { mat, glowMat, pulse: 0 };
      return ring;
    });

    // blocks
    const blockGeo = new RoundedBoxGeometry(1, 1, 1, 4, 0.16);
    const blocks = [];
    for (let i = 0; i < 8; i++) {
      const tex = blockTexture('A');
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.02, emissive: '#000000', emissiveIntensity: 0 });
      const mesh = new THREE.Mesh(blockGeo, mat);
      mesh.userData = {
        letter: 'A', mat, tex,
        state: 'idle', hovered: false,
        phase: i * 0.77,
        home: new THREE.Vector3(0, 0, 0),
        baseScale: 0.9, grow: 0, wobble: 0,
        anim: null, socketIndex: 0,
      };
      scene.add(mesh);
      blocks.push(mesh);
    }

    // ---------- game state ----------
    let alive = true;
    let started = false;
    let locked = true;
    let roundIndex = 0;
    let nextIndex = 0;
    let score = 0;
    let order = [];
    let current = null;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function setBlockLetter(mesh, letter) {
      const u = mesh.userData;
      if (u.letter === letter && u.tex) return;
      u.letter = letter;
      const next = blockTexture(letter);
      u.mat.map = next;
      u.mat.needsUpdate = true;
      if (u.tex && u.tex !== next) u.tex.dispose();
      u.tex = next;
    }

    function updateSlots() {
      slots.forEach((s, i) => {
        const on = i < nextIndex;
        s.textContent = on ? current.w[i].toUpperCase() : '_';
        s.classList.toggle('filled', on);
      });
    }

    function sayWord() {
      if (!current) return;
      speak(`Build the word: ${current.w}. ${current.w}.`, { rate: 0.84 });
    }

    function layout() {
      const aspect = Math.max(0.35, camera.aspect || 1);
      const halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z * aspect;
      const wide = aspect >= 1.05;
      const sx = wide ? 1.15 : Math.min(0.98, halfW * 0.6);
      const sy = wide ? 1.5 : 1.62;
      const ringScale = wide ? 1 : Math.min(0.84, halfW / 2.3);
      sockets.forEach((ring, i) => {
        ring.position.set((i - 1) * sx, sy, 0);
        ring.scale.setScalar(ringScale);
        ring.userData.sx = (i - 1) * sx;
        ring.userData.sy = sy;
        ring.userData.scale = ringScale;
      });
      const size = wide ? 0.92 : 0.78;
      const avail = Math.max(1.4, (halfW - 0.42) * 2);
      blocks.forEach((mesh, i) => {
        const u = mesh.userData;
        if (wide) {
          const spacing = Math.min(0.92, (avail - size) / 7);
          u.home.set((i - 3.5) * spacing, -1.02 - 0.55 * Math.cos(((i - 3.5) / 3.5) * 1.25), 0);
        } else {
          const col = i % 4;
          const row = Math.floor(i / 4);
          const spacing = Math.min(0.98, (avail - size) / 3);
          u.home.set((col - 1.5) * spacing, row === 0 ? -0.78 : -1.96, row === 0 ? 0.3 : 0.05);
        }
        u.baseScale = size;
        if (u.state === 'idle') mesh.position.copy(u.home);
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
      msg.className = 'g-msg bld-msg show' + (kind === 'good' ? ' g-msg--good' : kind === 'bad' ? ' g-msg--bad' : '');
      later(() => { msg.className = 'g-msg bld-msg'; }, 950);
    }

    function startRound() {
      current = WORDS[order[roundIndex]];
      nextIndex = 0;
      locked = false;
      emojiEl.textContent = current.emoji;
      roundEl.textContent = `${roundIndex + 1}/${ROUNDS}`;
      updateSlots();
      sockets.forEach((ring) => {
        ring.userData.pulse = 0;
        ring.userData.mat.emissive.set('#00BFA6');
        ring.userData.mat.emissiveIntensity = 0.16;
        ring.userData.glowMat.color.set('#00BFA6');
        ring.userData.glowMat.opacity = 0.1;
      });
      const needed = current.w.toUpperCase().split('');
      const pool = shuffle(ALPHABET.filter((ch) => !needed.includes(ch))).slice(0, 8 - needed.length);
      const letters = shuffle([...needed, ...pool]);
      blocks.forEach((mesh, i) => {
        const u = mesh.userData;
        setBlockLetter(mesh, letters[i]);
        u.state = 'idle';
        u.hovered = false;
        u.grow = 0;
        u.wobble = 0;
        u.anim = null;
        u.mat.emissive.set('#000000');
        u.mat.emissiveIntensity = 0;
        mesh.position.copy(u.home);
        mesh.scale.setScalar(0.001);
        mesh.rotation.set(0, 0, 0);
      });
      later(sayWord, 220);
    }

    function completeWord() {
      locked = true;
      score += 10;
      scoreEl.textContent = String(score);
      sfx('correct');
      confetti(stage, 70);
      showMsg(current.w.toUpperCase() + '!', 'good');
      speak(`${current.w}! You built ${current.w}!`, { rate: 0.86 });
      later(() => {
        roundIndex++;
        if (roundIndex >= ROUNDS) finish();
        else startRound();
      }, 1700);
    }

    function onArrive(mesh) {
      const u = mesh.userData;
      u.state = 'placed';
      const ring = sockets[u.socketIndex];
      const info = LETTER_BY_CHAR[u.letter] || { color: '#FFC83D' };
      ring.userData.pulse = 1;
      ring.userData.mat.emissive.set(info.color);
      ring.userData.glowMat.color.set(info.color);
      mesh.position.set(ring.userData.sx, ring.userData.sy, 0.32);
      mesh.rotation.set(0, 0, 0);
      sfx('star');
      const lb = LETTER_BY_CHAR[u.letter];
      speak(lb ? (lb.say || lb.sound) : u.letter, { rate: 0.85 });
      slots[nextIndex].textContent = u.letter;
      slots[nextIndex].classList.add('filled');
      nextIndex++;
      if (nextIndex >= current.w.length) completeWord();
    }

    function tapBlock(mesh) {
      const u = mesh.userData;
      if (!started || locked || u.state !== 'idle') return;
      const needed = current.w[nextIndex].toUpperCase();
      if (u.letter === needed) {
        u.state = 'flying';
        u.hovered = false;
        const ring = sockets[nextIndex];
        u.socketIndex = nextIndex;
        u.anim = {
          t: 0, dur: 0.3,
          from: mesh.position.clone(),
          to: new THREE.Vector3(ring.userData.sx, ring.userData.sy, 0.32),
        };
        sfx('bounce');
      } else {
        u.wobble = 0.42;
        score = Math.max(0, score - 1);
        scoreEl.textContent = String(score);
        sfx('wrong');
        showMsg('Try again', 'bad');
      }
    }

    function finish() {
      locked = true;
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      sfx('win');
      confetti(stage, 110);
      showMsg('You did it!', 'good');
      later(() => {
        overlay.innerHTML = '';
        overlay.hidden = false;
        overlay.append(h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🏆'),
          h('h3', { class: 'g-title' }, 'Word builder!'),
          h('p', { class: 'g-text' }, `You built all ${ROUNDS} words and scored ${score} points.`),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: playAgain }, 'Play again')
        ));
      }, 1000);
    }

    function startGame() {
      started = true;
      overlay.hidden = true;
      overlay.innerHTML = '';
      roundIndex = 0;
      score = 0;
      scoreEl.textContent = '0';
      order = shuffle(WORDS.map((_, i) => i)).slice(0, ROUNDS);
      startRound();
    }

    function playAgain() {
      startGame();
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
    const pickBlock = () => {
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(blocks, false);
      for (const hit of hits) {
        if (hit.object.userData.state === 'idle') return hit.object;
      }
      return null;
    };
    const onMove = (e) => {
      if (!setPointer(e)) return;
      if (e.pointerType === 'touch') return;
      const found = (started && !locked) ? pickBlock() : null;
      blocks.forEach((m) => { m.userData.hovered = (m === found); });
      canvas.style.cursor = found ? 'pointer' : 'default';
    };
    const onDown = (e) => {
      if (!setPointer(e)) return;
      if (!started || locked) return;
      const found = pickBlock();
      if (found) tapBlock(found);
    };
    const onLeave = () => {
      blocks.forEach((m) => { m.userData.hovered = false; });
      canvas.style.cursor = 'default';
      pointer.tx = 0; pointer.ty = 0;
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerleave', onLeave);

    hearBtn.addEventListener('click', sayWord);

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
      camera.position.x = pointer.x * 0.4;
      camera.position.y = CAM_Y - pointer.y * 0.28;
      camera.lookAt(0, 0.1, 0);
      dust.rotation.y += dt * 0.015;

      sockets.forEach((ring) => {
        const rd = ring.userData;
        if (rd.pulse > 0) rd.pulse = Math.max(0, rd.pulse - dt * 2.2);
        const s = rd.scale * (1 + rd.pulse * 0.12);
        ring.scale.setScalar(s);
        rd.mat.emissiveIntensity = (rd.pulse > 0.02 ? 0.5 + rd.pulse * 1.1 : rd.mat.emissiveIntensity * 0.96 + 0.16 * 0.04);
        rd.glowMat.opacity = rd.pulse > 0.02 ? 0.16 + rd.pulse * 0.3 : 0.1;
      });

      blocks.forEach((mesh) => {
        const u = mesh.userData;
        if (u.state === 'flying' && u.anim) {
          u.anim.t += dt;
          const k = Math.min(1, u.anim.t / u.anim.dur);
          const e = 1 - Math.pow(1 - k, 3);
          mesh.position.lerpVectors(u.anim.from, u.anim.to, e);
          mesh.position.y += Math.sin(k * Math.PI) * 0.3;
          mesh.rotation.y += (0 - mesh.rotation.y) * Math.min(1, dt * 14);
          mesh.rotation.x += (0 - mesh.rotation.x) * Math.min(1, dt * 14);
          mesh.rotation.z += (0 - mesh.rotation.z) * Math.min(1, dt * 14);
          mesh.scale.setScalar(u.baseScale * (1 + Math.sin(k * Math.PI) * 0.18));
          if (k >= 1) onArrive(mesh);
          return;
        }
        if (u.state === 'placed') {
          const ring = sockets[u.socketIndex];
          const p = ring ? 1 + ring.userData.pulse * 0.12 : 1;
          mesh.position.set(ring.userData.sx, ring.userData.sy, 0.32);
          mesh.scale.setScalar(u.baseScale * 0.84 * p);
          mesh.rotation.y += (0 - mesh.rotation.y) * Math.min(1, dt * 10);
          mesh.rotation.x += (0 - mesh.rotation.x) * Math.min(1, dt * 10);
          mesh.rotation.z += (0 - mesh.rotation.z) * Math.min(1, dt * 10);
          u.mat.emissive.set('#FFFFFF');
          u.mat.emissiveIntensity = 0.12 + (ring ? ring.userData.pulse * 0.5 : 0);
          return;
        }
        // idle
        if (u.grow < 1) {
          u.grow = Math.min(1, u.grow + dt * 3.4);
          mesh.scale.setScalar(Math.max(0.001, u.baseScale * easeOutBack(u.grow)));
        }
        const hover = u.hovered && started && !locked;
        const target = u.baseScale * (hover ? 1.16 : 1);
        if (u.grow >= 1) {
          const s = mesh.scale.x + (target - mesh.scale.x) * Math.min(1, dt * 12);
          mesh.scale.setScalar(s);
        }
        mesh.position.x += (u.home.x - mesh.position.x) * Math.min(1, dt * 10);
        mesh.position.z += (u.home.z - mesh.position.z) * Math.min(1, dt * 10);
        mesh.position.y = u.home.y + Math.sin(t * 1.25 + u.phase) * 0.055;
        mesh.rotation.y = Math.sin(t * 0.72 + u.phase) * 0.5;
        mesh.rotation.x = Math.sin(t * 0.5 + u.phase * 1.4) * 0.1;
        if (u.wobble > 0) {
          u.wobble = Math.max(0, u.wobble - dt);
          const w = u.wobble / 0.42;
          mesh.rotation.z = Math.sin(t * 46) * 0.17 * w;
          mesh.position.x += Math.sin(t * 46) * 0.025 * w;
          u.mat.emissive.set('#FF2D2D');
          u.mat.emissiveIntensity = 0.75 * w;
        } else {
          mesh.rotation.z += (0 - mesh.rotation.z) * Math.min(1, dt * 12);
          if (hover) {
            u.mat.emissive.set('#FFFFFF');
            u.mat.emissiveIntensity += (0.22 - u.mat.emissiveIntensity) * Math.min(1, dt * 12);
          } else {
            u.mat.emissiveIntensity += (0 - u.mat.emissiveIntensity) * Math.min(1, dt * 12);
          }
        }
      });

      renderer.render(scene, camera);
    };
    frame();

    // Start screen first; the scene is visible behind the blurred layer.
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
      hearBtn.removeEventListener('click', sayWord);
      if (ro) ro.disconnect();
      stopSpeech();
      blocks.forEach((m) => { m.userData.tex?.dispose(); m.userData.mat.dispose(); });
      blockGeo.dispose();
      ringGeo.dispose();
      glowGeo.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      sockets.forEach((ring) => { ring.userData.mat.dispose(); ring.userData.glowMat.dispose(); });
      renderer.dispose();
      style.remove();
    };
  },
};
