// Bubble Pop (2D) — pop the bubbles that match the letter or its sound.
import { h, pick, rand, clamp, fitCanvas, confetti, LETTERS, LETTER_BY_CHAR } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';
import { praise, recordTry } from '../learning.js';

const CSS = `
.bub-root { position: absolute; inset: 0; overflow: hidden; }
.bub-root.g-shake { animation: gShake .36s ease; }
.bub-canvas { position: absolute; inset: 0; display: block; touch-action: none; }
.bub-prompt { cursor: pointer; text-align: left; }
.bub-hud-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.bub-hearts { letter-spacing: 1px; font-size: 1rem; }
.bub-fade { animation: bubFade .8s ease both; }
@keyframes bubFade { 0% { opacity: 0; transform: scale(.8); } 100% { opacity: 1; transform: none; } }
@media (max-width: 520px) {
  .bub-hearts { letter-spacing: 0; font-size: .92rem; }
  .bub-hud-right { gap: 6px; }
}
`;

const FONT_STACK = '"Bricolage Grotesque", "Arial Rounded MT Bold", Arial, sans-serif';

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#FFFFFF');
  if (!m) return '255,255,255';
  return `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}`;
}

export default {
  id: 'bubbles',
  title: 'Bubble Pop',
  type: '2D',
  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);
    const root = h('div', { class: 'bub-root' });
    const canvas = h('canvas', { class: 'bub-canvas' });

    const promptMain = h('span', {}, 'Bubble Pop');
    const promptSub = h('small', {}, 'Pop the bubbles as they float up');
    const prompt = h('button', {
      class: 'g-prompt bub-prompt',
      type: 'button',
      title: 'Tap to hear the words again',
      onclick: () => { if (phase === 'playing') { sfx('click'); sayPrompt(); } },
    }, h('span', {}, promptMain, promptSub));

    const scoreEl = h('span', {}, '0');
    const heartsEl = h('span', { class: 'bub-hearts' }, '❤️❤️❤️');
    const hud = h('div', { class: 'g-hud' },
      prompt,
      h('div', { class: 'bub-hud-right' },
        h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl),
        h('div', { class: 'g-stat' }, heartsEl)
      )
    );
    const msg = h('div', { class: 'g-msg' });

    root.append(canvas, hud, msg);
    stage.append(style, root);

    const ctx = canvas.getContext('2d');
    const fit = fitCanvas(canvas, { maxDpr: 2 });
    const view = fit.state;

    const ROUNDS = 6;
    const POPS_NEEDED = 5;
    const MAX_BUBBLES = 6;

    let alive = true;
    let phase = 'start'; // 'start' | 'playing' | 'over'
    let score = 0;
    let hearts = 3;
    let completed = 0;
    let pops = 0;
    let target = null;
    let mode = 'letter';
    let transitioning = false;
    let spawnCd = 0;
    let flash = 0;
    let flashColor = '255,91,46';
    let time = 0;
    let last = performance.now();
    let raf = 0;

    let bubbles = [];
    let particles = [];
    let rings = [];
    let floats = [];
    let deco = [];

    const timers = [];
    const later = (fn, ms) => {
      const t = setTimeout(() => { if (alive) fn(); }, ms);
      timers.push(t);
    };

    function bubbleRadius() {
      return clamp(Math.min(view.w, view.h) * 0.085, 32, 62);
    }

    function seedDeco() {
      deco = [];
      const n = view.w < 560 ? 10 : 16;
      for (let i = 0; i < n; i++) {
        deco.push({
          x: rand(0, Math.max(1, view.w)),
          y: rand(0, Math.max(1, view.h)),
          r: rand(6, 24),
          sp: rand(16, 44),
          a: rand(0.05, 0.14),
          wob: rand(0, Math.PI * 2),
        });
      }
    }
    seedDeco();

    // ---------- HUD ----------
    function updatePrompt() {
      if (!target) {
        promptMain.textContent = 'Bubble Pop';
        promptSub.textContent = 'Pop the bubbles as they float up';
        return;
      }
      if (mode === 'letter') {
        promptMain.textContent = `Pop bubbles with the letter ${target.l}`;
      } else {
        promptMain.textContent = `Pop the bubbles that say /${target.sound}/`;
      }
      promptSub.textContent = `Round ${Math.min(completed + 1, ROUNDS)} of ${ROUNDS} · ${pops} of ${POPS_NEEDED} popped`;
    }

    function updateHud() {
      scoreEl.textContent = String(score);
      const full = Math.max(0, Math.min(3, hearts));
      heartsEl.textContent = '❤️'.repeat(full) + '🤍'.repeat(3 - full);
      updatePrompt();
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }

    function sayPrompt() {
      if (!target) return;
      if (mode === 'letter') {
        speak(`Pop bubbles with the letter ${target.l}. ${target.l} says ${target.say || target.sound}.`, { rate: 0.88 });
      } else {
        speak(`Pop the bubbles that make the sound ${target.say || target.sound}, as in ${target.word}.`, { rate: 0.86 });
      }
    }

    // ---------- Bubbles ----------
    function spawnBubble(letter, yStart) {
      if (!target) return;
      const r = bubbleRadius() * rand(0.9, 1.08);
      const minX = r + 10;
      const maxX = Math.max(minX + 1, view.w - r - 10);
      const x = rand(minX, maxX);
      bubbles.push({
        letter,
        base: (LETTER_BY_CHAR[letter] && LETTER_BY_CHAR[letter].color) || '#38BDF8',
        bx: x,
        x,
        y: yStart != null ? yStart : view.h + r,
        r,
        sp: view.h * rand(0.05, 0.088) * (letter === target.l ? 1.08 : 1),
        wob: rand(0, Math.PI * 2),
        amp: rand(8, 22),
        t: rand(0, 5),
        squish: rand(0, 6),
        alive: true,
      });
    }

    function newTarget() {
      if (!target) mode = 'letter';
      else mode = mode === 'letter' ? 'sound' : 'letter';
      let next = pick(LETTERS);
      let guard = 0;
      while (target && next.l === target.l && guard++ < 12) next = pick(LETTERS);
      target = next;
      pops = 0;
      transitioning = false;
      updateHud();
      sayPrompt();
      // Make sure a target bubble is in reach straight away.
      if (bubbles.filter(b => b.alive).length > MAX_BUBBLES - 2) {
        bubbles = bubbles.slice(-2);
      }
      spawnBubble(target.l, view.h * 0.62 + rand(-20, 30));
      const others = LETTERS.filter(l => l.l !== target.l);
      spawnBubble(pick(others).l, view.h * 0.5 + rand(0, 40));
    }

    function burst(b, withPlus) {
      const rgb = hexToRgb(b.base);
      rings.push({ x: b.x, y: b.y, r: b.r, max: b.r * 2.4, life: 0, dur: 0.45, color: rgb });
      const count = view.w < 520 ? 11 : 16;
      for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(70, 260);
        particles.push({
          x: b.x, y: b.y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          r: rand(2, 5.5),
          life: 0, dur: rand(0.4, 0.78),
          color: Math.random() < 0.35 ? '255,248,239' : rgb,
        });
      }
      if (withPlus) {
        floats.push({ x: b.x, y: b.y - b.r * 0.5, life: 0, dur: 0.85, text: '+1', color: '#FFC83D' });
      }
    }

    function roundClear() {
      completed++;
      transitioning = true;
      sfx('star');
      showMsg('Round clear!', 'good');
      confetti(stage, 26);
      if (completed >= ROUNDS) {
        later(() => { if (alive && phase === 'playing') finish(true); }, 750);
        return;
      }
      later(() => { if (alive && phase === 'playing') newTarget(); }, 1050);
    }

    function finish(won) {
      phase = 'over';
      transitioning = false;
      stopSpeech();
      if (opts.recordScore) opts.recordScore(score, 0);
      if (root.querySelector('.g-layer')) root.querySelector('.g-layer').remove();
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, won ? '🏆' : '💔'),
        h('h3', { class: 'g-title' }, won ? 'Bubble champion!' : 'Out of hearts!'),
        h('p', { class: 'g-text' }, won
          ? `You cleared all ${ROUNDS} letters and popped ${score} bubbles. Amazing!`
          : `You cleared ${completed} of ${ROUNDS} letters and popped ${score} bubbles. Try again!`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Play again')
      );
      root.append(h('div', { class: 'g-layer' }, panel));
      if (won) {
        sfx('win');
        confetti(stage, 95);
      } else {
        sfx('lose');
      }
    }

    function startGame() {
      const layer = root.querySelector('.g-layer');
      if (layer) layer.remove();
      score = 0;
      hearts = 3;
      completed = 0;
      pops = 0;
      target = null;
      transitioning = false;
      spawnCd = 0;
      flash = 0;
      bubbles = [];
      particles = [];
      rings = [];
      floats = [];
      timers.forEach(clearTimeout);
      timers.length = 0;
      phase = 'playing';
      updateHud();
      newTarget();
    }

    // ---------- Input ----------
    function onPointerDown(e) {
      if (phase !== 'playing' || transitioning) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      let hit = null;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        if (!b.alive) continue;
        const dx = px - b.x;
        const dy = py - b.y;
        if (dx * dx + dy * dy <= (b.r * 1.02) * (b.r * 1.02)) { hit = b; break; }
      }
      if (!hit) return;
      hit.alive = false;
      if (hit.letter === target.l) {
        score++;
        pops++;
        if (pops === 1) recordTry(target.l, true);
        sfx('pop');
        if (pops >= POPS_NEEDED) {
          burst(hit, true);
          updateHud();
          roundClear();
          return;
        }
        updateHud();
        burst(hit, true);
        showMsg(praise(), 'good');
        speak(`${target.l} says ${target.say || target.sound}. ${target.l} is for ${target.word}.`, { rate: 0.9 });
      } else {
        hearts--;
        recordTry(target.l, false);
        sfx('wrong');
        flash = 0.55;
        flashColor = '255,91,46';
        root.classList.remove('g-shake');
        void root.offsetWidth;
        root.classList.add('g-shake');
        later(() => root.classList.remove('g-shake'), 500);
        burst(hit, false);
        showMsg('Almost! Try again', 'bad');
        updateHud();
        if (hearts <= 0) {
          transitioning = true;
          later(() => { if (phase === 'playing') finish(false); }, 550);
        }
      }
    }
    canvas.addEventListener('pointerdown', onPointerDown);

    const onVisibility = () => { last = performance.now(); };
    document.addEventListener('visibilitychange', onVisibility);

    // ---------- Update ----------
    function update(dt) {
      time += dt;

      // Decorative bubbles always drift.
      for (const d of deco) {
        d.y -= d.sp * dt;
        d.x += Math.sin(time * 0.6 + d.wob) * 6 * dt;
        if (d.y < -d.r - 10) {
          d.y = view.h + d.r + rand(0, 40);
          d.x = rand(0, Math.max(1, view.w));
        }
      }

      if (flash > 0) flash = Math.max(0, flash - dt * 1.7);

      // Rings, particles, floats
      for (const r of rings) r.life += dt;
      rings = rings.filter(r => r.life < r.dur);
      for (const p of particles) {
        p.life += dt;
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      particles = particles.filter(p => p.life < p.dur);
      for (const f of floats) { f.life += dt; f.y -= 46 * dt; }
      floats = floats.filter(f => f.life < f.dur);

      if (phase !== 'playing') return;

      // Bubbles rise and wobble.
      for (const b of bubbles) {
        if (!b.alive) continue;
        b.t += dt;
        b.y -= b.sp * dt;
        b.x = b.bx + Math.sin(b.t * 1.5 + b.wob) * b.amp;
        if (b.y < -b.r * 1.6) b.alive = false;
      }
      bubbles = bubbles.filter(b => b.alive);

      // Spawn new bubbles up to the cap.
      if (!transitioning) {
        spawnCd -= dt;
        if (spawnCd <= 0 && bubbles.length < MAX_BUBBLES) {
          let ch;
          if (Math.random() < 0.42) {
            ch = target.l;
          } else {
            ch = pick(LETTERS.filter(l => l.l !== target.l)).l;
          }
          spawnBubble(ch);
          spawnCd = rand(0.5, 0.95) * (view.w < 520 ? 1.15 : 1);
        }
      }
    }

    // ---------- Draw ----------
    function drawBackground() {
      const w = view.w;
      const hgt = view.h;
      const g = ctx.createLinearGradient(0, 0, 0, hgt);
      g.addColorStop(0, '#0E5560');
      g.addColorStop(0.45, '#0B2D4E');
      g.addColorStop(1, '#09102B');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, hgt);

      // Soft light rays from the surface.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const rx = w * (0.12 + i * 0.25);
        const ang = -0.45 + i * 0.3 + Math.sin(time * 0.22 + i * 1.7) * 0.05;
        ctx.save();
        ctx.translate(rx, -30);
        ctx.rotate(ang);
        const rg = ctx.createLinearGradient(0, 0, 0, hgt * 1.1);
        rg.addColorStop(0, 'rgba(120, 230, 255, 0.11)');
        rg.addColorStop(1, 'rgba(120, 230, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(24, 0);
        ctx.lineTo(160, hgt * 1.2);
        ctx.lineTo(-160, hgt * 1.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawDeco() {
      for (const d of deco) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(170, 235, 255, ${d.a * 0.55})`;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = `rgba(255, 255, 255, ${d.a})`;
        ctx.stroke();
      }
    }

    function drawBubble(b) {
      const rad = b.r;
      const rgb = hexToRgb(b.base);
      const squish = 1 + Math.sin(time * 2.6 + b.squish) * 0.028;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1 / squish, squish);

      // Glow + body
      ctx.shadowColor = `rgba(${rgb}, 0.55)`;
      ctx.shadowBlur = rad * 0.5;
      const grad = ctx.createRadialGradient(-rad * 0.35, -rad * 0.4, rad * 0.08, 0, 0, rad);
      grad.addColorStop(0, 'rgba(255,255,255,0.62)');
      grad.addColorStop(0.35, `rgba(${rgb}, 0.42)`);
      grad.addColorStop(0.82, `rgba(${rgb}, 0.26)`);
      grad.addColorStop(1, 'rgba(255,255,255,0.30)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Rim
      const rim = Math.max(2, rad * 0.07);
      ctx.lineWidth = rim;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, rad - rim / 2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.5, rad * 0.045);
      ctx.strokeStyle = `rgba(${rgb}, 0.85)`;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      // Highlights
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(-rad * 0.38, -rad * 0.42, rad * 0.22, rad * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-rad * 0.56, -rad * 0.12, rad * 0.055, 0, Math.PI * 2);
      ctx.fill();

      // Letter
      ctx.font = `800 ${Math.round(rad * 1.02)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, rad * 0.13);
      ctx.strokeStyle = '#1C0F3A';
      ctx.strokeText(b.letter, 0, rad * 0.05);
      ctx.fillStyle = '#FFF8EF';
      ctx.fillText(b.letter, 0, rad * 0.05);

      ctx.restore();
    }

    function draw() {
      const w = view.w;
      const hgt = view.h;
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      drawBackground();
      drawDeco();

      // Burst rings
      for (const r of rings) {
        const k = r.life / r.dur;
        const rad = r.r + (r.max - r.r) * (1 - Math.pow(1 - k, 2));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(2, 7 * (1 - k));
        ctx.strokeStyle = `rgba(${r.color}, ${(1 - k) * 0.85})`;
        ctx.stroke();
      }

      // Bubbles
      for (const b of bubbles) drawBubble(b);

      // Droplet particles
      for (const p of particles) {
        const k = 1 - p.life / p.dur;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.5 + 0.5 * k), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color}, ${Math.max(0, k)})`;
        ctx.fill();
      }

      // Floating "+1"
      for (const f of floats) {
        const k = 1 - f.life / f.dur;
        ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.6));
        ctx.font = `800 ${Math.round(clamp(hgt * 0.045, 22, 40))}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#1C0F3A';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.globalAlpha = 1;
      }

      // Screen tint pulse on a wrong pop
      if (flash > 0) {
        ctx.fillStyle = `rgba(${flashColor}, ${flash * 0.42})`;
        ctx.fillRect(0, 0, w, hgt);
      }
    }

    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      let dt = (now - last) / 1000;
      last = now;
      if (document.hidden) dt = 0;
      dt = clamp(dt, 0, 0.05);
      update(dt);
      draw();
    }

    // ---------- Start screen ----------
    function showStart() {
      phase = 'start';
      updateHud();
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji g-float' }, '🫧'),
        h('h3', { class: 'g-title' }, 'Bubble Pop'),
        h('p', { class: 'g-text' }, 'Pop the bubbles that match the letter or the sound before they float away. You have three hearts and six letters to clear.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start popping')
      );
      root.append(h('div', { class: 'g-layer' }, panel));
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    showStart();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      timers.length = 0;
      canvas.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
      fit.dispose();
      stopSpeech();
      style.remove();
    };
  },
};
