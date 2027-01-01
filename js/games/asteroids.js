// Star Letters (3D) — blast the asteroid that shows the letter for the sound.
// Built with three.js (MIT). Every texture is drawn in code. No external assets.
import * as THREE from 'three';
import { h, LETTERS, shuffle, pick, rand, clamp, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const CSS = `
.ast-root { position:absolute; inset:0; overflow:hidden; background:#0B0620; }
.ast-canvas { position:absolute; inset:0; width:100%; height:100%; display:block; touch-action:manipulation; cursor:default; }
.ast-hud-right { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }
.ast-root .g-stat { padding:8px 12px; font-size:.9rem; }
.ast-root .g-prompt { padding:9px 14px; }
.ast-hint { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); z-index:4;
  font-family:var(--font-display); font-weight:700; font-size:.84rem; color:rgba(255,248,239,.75);
  background:rgba(18,9,43,.62); border:1.5px solid rgba(255,248,239,.2); border-radius:999px;
  padding:7px 14px; white-space:nowrap; pointer-events:none; }
@media (max-width: 640px) {
  .ast-hint { display:none; }
  .ast-root .g-prompt { max-width:60vw; }
  .ast-root .g-stat { padding:6px 9px; font-size:.8rem; }
  .ast-hud-right { gap:6px; }
}
`;

const ROUNDS = 8;
const WORD_POOL = LETTERS.filter((x) => x.word[0].toUpperCase() === x.l);

function badgeTexture(letter, accent) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  // cream coin with ink outline
  x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2);
  x.fillStyle = '#FFF8EF'; x.fill();
  x.lineWidth = 16; x.strokeStyle = '#1C0F3A'; x.stroke();
  // coloured face
  x.beginPath(); x.arc(128, 128, 99, 0, Math.PI * 2);
  x.fillStyle = accent; x.fill();
  // gloss
  const grd = x.createRadialGradient(98, 84, 8, 128, 128, 112);
  grd.addColorStop(0, 'rgba(255,255,255,.55)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0)');
  x.beginPath(); x.arc(128, 128, 99, 0, Math.PI * 2);
  x.fillStyle = grd; x.fill();
  // big letter
  x.fillStyle = accent === '#8B5CF6' ? '#FFF8EF' : '#1C0F3A';
  x.font = '800 150px "Bricolage Grotesque", "Arial Rounded MT Bold", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(letter, 128, 142);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export default {
  id: 'asteroids',
  title: 'Star Letters',
  type: '3D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);
    const root = h('div', { class: 'ast-root' });
    const canvas = h('canvas', { class: 'ast-canvas', 'aria-label': 'Star Letters 3D game' });
    root.append(canvas);

    const promptMain = h('span', {}, 'Get ready…');
    const promptSub = h('small', {}, 'Tap the asteroid with the right letter');
    const prompt = h('div', { class: 'g-prompt' }, h('div', {}, promptMain, promptSub));
    const heartsEl = h('span', { class: 'g-hearts' }, '❤️❤️❤️');
    const scoreEl = h('span', {}, '0');
    const roundEl = h('span', {}, `1/${ROUNDS}`);
    const hud = h('div', { class: 'g-hud' }, prompt,
      h('div', { class: 'ast-hud-right' },
        h('span', { class: 'g-stat g-stat--sun' }, heartsEl, ' ★ ', scoreEl),
        h('span', { class: 'g-stat' }, '🚀 ', roundEl)));
    const msg = h('div', { class: 'g-msg' }, 'BOOM!');
    const hint = h('div', { class: 'ast-hint' }, 'Tap an asteroid — or press 1–4');
    root.append(hud, msg, hint);
    stage.append(style, root);

    // ---------- WebGL setup (with a friendly fallback) ----------
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      root.append(h('div', { class: 'g-wrap' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🛰️'),
          h('h3', { class: 'g-title' }, 'Star Letters needs 3D'),
          h('p', { class: 'g-text' }, 'This browser cannot draw 3D right now. Try Chrome, Edge or Safari on a newer device.'),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: () => api.exit() }, 'Done')
        )));
      return () => { style.remove(); stopSpeech(); };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor('#0B0620', 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#0B0620', 0.03);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
    camera.position.set(0, 0.2, 9);

    scene.add(new THREE.AmbientLight('#bfb4ff', 0.85));
    const keyLight = new THREE.DirectionalLight('#fff4e0', 1.7);
    keyLight.position.set(4, 6, 8);
    scene.add(keyLight);
    const rimA = new THREE.PointLight('#FF5B2E', 55, 40);
    rimA.position.set(-6, -4, 4);
    scene.add(rimA);
    const rimB = new THREE.PointLight('#00BFA6', 50, 40);
    rimB.position.set(6, 4, 3);
    scene.add(rimB);

    // Starfield
    const starGeo = new THREE.BufferGeometry();
    const SN = 420;
    const sp = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) {
      sp[i * 3] = rand(-24, 24);
      sp[i * 3 + 1] = rand(-14, 14);
      sp[i * 3 + 2] = rand(-32, 2);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const starMat = new THREE.PointsMaterial({ color: '#fff8ef', size: 0.06, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Coloured dust
    const dustGeo = new THREE.BufferGeometry();
    const DN = 130;
    const dp = new Float32Array(DN * 3);
    const dc = new Float32Array(DN * 3);
    const palette = ['#FF5B2E', '#00BFA6', '#FFC83D', '#8B5CF6', '#38BDF8', '#F472B6'];
    const tmpCol = new THREE.Color();
    for (let i = 0; i < DN; i++) {
      dp[i * 3] = rand(-18, 18);
      dp[i * 3 + 1] = rand(-10, 10);
      dp[i * 3 + 2] = rand(-24, 0);
      tmpCol.set(palette[i % palette.length]);
      dc[i * 3] = tmpCol.r; dc[i * 3 + 1] = tmpCol.g; dc[i * 3 + 2] = tmpCol.b;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dc, 3));
    const dustMat = new THREE.PointsMaterial({ size: 0.15, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // Far decorative rocks
    const bgGeo = new THREE.IcosahedronGeometry(1, 0);
    const bgMat = new THREE.MeshStandardMaterial({ color: '#2C1B60', roughness: 0.95, metalness: 0.05, flatShading: true });
    const bgRocks = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(bgGeo, bgMat);
      m.position.set(rand(-11, 11), rand(-6, 6), rand(-13, -6));
      m.scale.setScalar(rand(0.5, 1.5));
      m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      scene.add(m);
      bgRocks.push({ mesh: m, spin: rand(0.1, 0.35) * (Math.random() > 0.5 ? 1 : -1) });
    }

    // Shared geometries for round asteroids
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const badgeGeo = new THREE.CircleGeometry(0.62, 40);

    // ---------- Game state ----------
    let alive = true;
    let stopped = false;
    let started = false;
    let locked = false;
    let round = 0;
    let score = 0;
    let hearts = 3;
    let currentTarget = null;
    let lastTarget = null;
    let current = [];
    let pickables = [];
    let effects = [];
    let hovered = null;
    let overlay = null;
    let anchors = [];
    let raf = 0;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const lastPointer = { x: 0, y: 0, active: false };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function computeAnchors() {
      const w = Math.max(1, stage.clientWidth);
      const hgt = Math.max(1, stage.clientHeight);
      const aspect = w / hgt;
      const halfH = Math.tan((camera.fov * Math.PI / 180) / 2) * camera.position.z;
      const halfW = halfH * aspect;
      const list = [];
      if (aspect >= 1.05) {
        const size = clamp(Math.min(halfW * 0.16, halfH * 0.27), 0.58, 1.02);
        const xs = [-0.66, -0.22, 0.22, 0.66];
        const ys = [0.10, -0.10, 0.10, -0.10];
        for (let i = 0; i < 4; i++) {
          list.push({ pos: new THREE.Vector3(halfW * xs[i], halfH * ys[i] - halfH * 0.03, 0), size });
        }
      } else {
        const size = clamp(halfW * 0.4, 0.5, 0.92);
        const x = halfW * 0.46;
        const y = halfH * 0.24;
        const dy = halfH * 0.05;
        list.push(
          { pos: new THREE.Vector3(-x, y - dy, 0), size },
          { pos: new THREE.Vector3(x, y - dy, 0), size },
          { pos: new THREE.Vector3(-x, -y - dy, 0), size },
          { pos: new THREE.Vector3(x, -y - dy, 0), size }
        );
      }
      return list;
    }

    function resize() {
      const w = Math.max(1, stage.clientWidth);
      const hgt = Math.max(1, stage.clientHeight);
      renderer.setSize(w, hgt, false);
      camera.aspect = w / hgt;
      camera.updateProjectionMatrix();
      anchors = computeAnchors();
      current.forEach((ast, i) => {
        const a = anchors[i % anchors.length];
        if (!a) return;
        ast.base.copy(a.pos);
        ast.size = a.size;
        ast.group.position.copy(a.pos);
      });
    }
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(stage);
    }

    // ---------- Helpers ----------
    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }

    function updateHearts() {
      heartsEl.textContent = '❤️'.repeat(clamp(hearts, 0, 3)) + '🤍'.repeat(clamp(3 - hearts, 0, 3));
    }

    function createAsteroid(info, anchor, index) {
      const group = new THREE.Group();
      const rockMat = new THREE.MeshStandardMaterial({
        color: index % 2 ? '#5C4AA6' : '#4B3A92',
        roughness: 0.82, metalness: 0.08, flatShading: true,
        emissive: info.color, emissiveIntensity: 0.16,
      });
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.rotation.set(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI));
      const tex = badgeTexture(info.l, info.color);
      const badgeMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const badge = new THREE.Mesh(badgeGeo, badgeMat);
      badge.position.set(0, 0, 1.04);
      group.add(rock, badge);
      group.position.copy(anchor.pos);
      group.scale.setScalar(0.001);
      const ast = {
        group, rock, badge, letter: info, idx: index,
        base: anchor.pos.clone(), size: anchor.size,
        age: 0, phase: rand(0, Math.PI * 2), alive: true, disabled: false,
        hoverAmt: 1, shake: 0, spin: rand(0.28, 0.52) * (Math.random() > 0.5 ? 1 : -1),
      };
      rock.userData.ast = ast;
      badge.userData.ast = ast;
      return ast;
    }

    function clearRound() {
      current.forEach((ast) => {
        scene.remove(ast.group);
        ast.badge.material.map.dispose();
        ast.badge.material.dispose();
        ast.rock.material.dispose();
      });
      current = [];
      pickables = [];
      hovered = null;
    }

    function burst(ast) {
      const count = 46;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const th = rand(0, Math.PI * 2);
        const ph = Math.acos(rand(-1, 1));
        const spd = rand(1.6, 4.8);
        vel[i * 3] = Math.sin(ph) * Math.cos(th) * spd;
        vel[i * 3 + 1] = Math.cos(ph) * spd;
        vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * spd * 0.6;
        pos[i * 3] = ast.group.position.x + rand(-0.12, 0.12);
        pos[i * 3 + 1] = ast.group.position.y + rand(-0.12, 0.12);
        pos[i * 3 + 2] = 0.9;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: ast.letter.color, size: 0.17, transparent: true, opacity: 1, depthWrite: false, fog: false });
      const pts = new THREE.Points(geo, mat);
      scene.add(pts);
      effects.push({ pts, geo, mat, vels: vel, count, life: 0, max: 0.95 });
    }

    function pickAt(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
      ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
      camera.updateMatrixWorld();
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(pickables, false);
      return hits.length ? hits[0].object.userData.ast : null;
    }

    function announce(target, wordMode) {
      if (wordMode) speak(`Shoot the first letter of ${target.word}.`, { rate: 0.88 });
      else speak(`Find the letter that says ${target.say || target.sound}. Like in ${target.word}.`, { rate: 0.86 });
    }

    function nextRound() {
      clearRound();
      locked = false;
      const wordMode = round % 2 === 1;
      const pool = wordMode ? WORD_POOL : LETTERS;
      let target = pick(pool);
      let guard = 0;
      while (lastTarget && target.l === lastTarget.l && guard++ < 14) target = pick(pool);
      lastTarget = target;
      const distractors = shuffle(LETTERS.filter((x) => x.l !== target.l && x.sound !== target.sound && x.l !== 'X')).slice(0, 3);
      const options = shuffle([target, ...distractors]);
      options.forEach((info, i) => {
        const anchor = anchors[i % anchors.length];
        const ast = createAsteroid(info, anchor, i);
        current.push(ast);
        pickables.push(ast.rock, ast.badge);
        scene.add(ast.group);
      });
      currentTarget = target;
      if (wordMode) {
        promptMain.textContent = `Shoot the first letter of ${target.cue} ${target.word}`;
        promptSub.textContent = 'Tap the asteroid with that letter';
      } else {
        promptMain.textContent = `Shoot the letter that says “${target.sound}”`;
        promptSub.textContent = `Like the ${target.sound} in ${target.word}`;
      }
      roundEl.textContent = `${round + 1}/${ROUNDS}`;
      later(() => { if (!locked && alive && started) announce(target, wordMode); }, 450);
    }

    function choose(ast) {
      if (!started || locked || !alive || !ast || ast.disabled || !ast.alive) return;
      if (ast.letter.l === currentTarget.l) {
        locked = true;
        ast.alive = false;
        score++;
        scoreEl.textContent = String(score);
        recordTry(currentTarget.l, true);
        sfx('shoot');
        sfx('correct');
        burst(ast);
        ast.group.visible = false;
        pickables = pickables.filter((p) => p.userData.ast !== ast);
        showMsg(praise(), 'good');
        speak(`${currentTarget.l} says ${currentTarget.say || currentTarget.sound}. ${currentTarget.l} for ${currentTarget.word}!`, { rate: 0.88 });
        round++;
        later(() => {
          if (round >= ROUNDS) finish(true);
          else nextRound();
        }, 1150);
      } else {
        ast.disabled = true;
        ast.alive = false;
        hearts = Math.max(0, hearts - 1);
        updateHearts();
        recordTry(currentTarget.l, false);
        sfx('wrong');
        ast.shake = 0.5;
        ast.rock.material.emissive.set('#FF2E2E');
        ast.rock.material.emissiveIntensity = 1.4;
        ast.badge.material.opacity = 0.32;
        pickables = pickables.filter((p) => p.userData.ast !== ast);
        showMsg('Almost! Try again', 'bad');
        if (hearts <= 0) {
          locked = true;
          later(() => finish(false), 900);
        }
      }
    }

    function finish(won) {
      locked = true;
      started = false;
      stopSpeech();
      if (opts.recordScore) opts.recordScore(score, ROUNDS);
      overlay = h('div', { class: 'g-layer' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, won ? '🏆' : '💫'),
          h('h3', { class: 'g-title' }, won ? 'Space ace!' : 'Good flight!'),
          h('p', { class: 'g-text' }, won
            ? `You blasted ${score} of ${ROUNDS} letters. Every sound found its rock!`
            : `You blasted ${score} of ${ROUNDS} letters before the rocks got away. Try again!`),
          h('div', { class: 'g-row' },
            h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: playAgain }, 'Play again'),
            h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => api.exit() }, 'Done'))));
      root.append(overlay);
      if (won) {
        sfx('win');
        confetti(stage, 90);
      } else {
        sfx('lose');
      }
    }

    function playAgain() {
      if (overlay) { overlay.remove(); overlay = null; }
      startGame();
    }

    function startGame() {
      clearRound();
      started = true;
      locked = false;
      round = 0;
      score = 0;
      hearts = 3;
      lastTarget = null;
      scoreEl.textContent = '0';
      updateHearts();
      roundEl.textContent = `1/${ROUNDS}`;
      sfx('whoosh');
      nextRound();
    }

    function showStart() {
      const layer = h('div', { class: 'g-layer' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🚀'),
          h('h3', { class: 'g-title' }, 'Star Letters'),
          h('p', { class: 'g-text' }, 'Blast the asteroid that shows the right letter. You have 3 hearts. Tap a rock, or press keys 1 to 4.'),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: () => { layer.remove(); startGame(); } }, 'Start')));
      root.append(layer);
      later(() => { const b = layer.querySelector('button'); if (b) { try { b.focus(); } catch (e) {} } }, 80);
    }

    // ---------- Input ----------
    const onDown = (e) => {
      if (!started || locked) return;
      const ast = pickAt(e.clientX, e.clientY);
      if (ast) choose(ast);
    };
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.tx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      pointer.ty = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      lastPointer.active = true;
    };
    const onLeave = () => { lastPointer.active = false; hovered = null; canvas.style.cursor = 'default'; };
    const onKey = (e) => {
      if (!started || locked) return;
      if (e.key >= '1' && e.key <= '4') {
        const ast = current[Number(e.key) - 1];
        if (ast && ast.alive && !ast.disabled) choose(ast);
      }
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('keydown', onKey);

    // ---------- Render loop ----------
    const clock = new THREE.Clock();
    let t = 0;
    const frame = () => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, clock.getDelta());
      if (document.hidden) return;
      t += dt;
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;
      camera.position.x = pointer.x * 0.35;
      camera.position.y = 0.2 - pointer.y * 0.22;
      camera.lookAt(0, 0, 0);

      stars.rotation.y = t * 0.012;
      dust.rotation.y = -t * 0.02;
      bgRocks.forEach((r) => {
        r.mesh.rotation.y += dt * r.spin;
        r.mesh.rotation.x += dt * r.spin * 0.4;
      });

      // Hover state (re-picked each frame because rocks bob)
      if (started && !locked && lastPointer.active) {
        hovered = pickAt(lastPointer.x, lastPointer.y);
        canvas.style.cursor = hovered && !hovered.disabled ? 'pointer' : 'default';
      } else if (!lastPointer.active) {
        hovered = null;
      }

      for (const ast of current) {
        const g = ast.group;
        if (!g.visible) continue;
        ast.age += dt;
        const a = Math.min(1, ast.age / 0.36);
        const pop = 1 - Math.pow(1 - a, 3);
        const over = a < 1 ? 1 + Math.sin(a * Math.PI) * 0.14 : 1;
        const wantHover = (ast === hovered && !ast.disabled) ? 1.09 : 1;
        ast.hoverAmt += (wantHover - ast.hoverAmt) * Math.min(1, dt * 10);
        const pulse = 1 + Math.sin(t * 2.2 + ast.phase) * 0.03;
        g.scale.setScalar(Math.max(0.001, ast.size * pop * over * ast.hoverAmt * pulse));
        g.position.y = ast.base.y + Math.sin(t * 1.15 + ast.phase) * 0.11;
        g.position.z = ast.base.z;
        if (ast.shake > 0) {
          ast.shake = Math.max(0, ast.shake - dt);
          g.position.x = ast.base.x + Math.sin(ast.shake * 55) * ast.shake * 0.9;
        } else {
          g.position.x = ast.base.x;
        }
        g.rotation.y = Math.sin(t * ast.spin + ast.phase) * 0.28;
        g.rotation.z = Math.sin(t * ast.spin * 0.8 + ast.phase) * 0.08;
        g.rotation.x = Math.cos(t * ast.spin * 0.6 + ast.phase) * 0.1;
        if (ast.disabled) {
          ast.rock.material.emissiveIntensity += (0.35 - ast.rock.material.emissiveIntensity) * Math.min(1, dt * 4);
        }
      }

      // Explosion particles
      for (let i = effects.length - 1; i >= 0; i--) {
        const fx = effects[i];
        fx.life += dt;
        const pos = fx.geo.attributes.position.array;
        for (let j = 0; j < fx.count; j++) {
          const k = j * 3;
          pos[k] += fx.vels[k] * dt;
          pos[k + 1] += (fx.vels[k + 1] - fx.life * 1.8) * dt;
          pos[k + 2] += fx.vels[k + 2] * dt;
          fx.vels[k] *= 0.985;
          fx.vels[k + 1] *= 0.985;
          fx.vels[k + 2] *= 0.985;
        }
        fx.geo.attributes.position.needsUpdate = true;
        fx.mat.opacity = Math.max(0, 1 - fx.life / fx.max);
        if (fx.life >= fx.max) {
          scene.remove(fx.pts);
          fx.geo.dispose();
          fx.mat.dispose();
          effects.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };
    frame();
    showStart();

    // ---------- Cleanup ----------
    return function cleanup() {
      alive = false;
      stopped = true;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      stopSpeech();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKey);
      if (ro) ro.disconnect();
      effects.forEach((fx) => { fx.geo.dispose(); fx.mat.dispose(); });
      effects = [];
      const shared = new Set([rockGeo, badgeGeo, bgGeo, starGeo, dustGeo]);
      scene.traverse((o) => {
        if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      shared.forEach((g) => g.dispose());
      starMat.dispose();
      dustMat.dispose();
      bgMat.dispose();
      renderer.dispose();
      style.remove();
    };
  },
};
