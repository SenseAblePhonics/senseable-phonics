// Letter Breaker (2D) — breakout with phonics bricks.
// Smash the bright letter bricks, keep the ball alive and hear each letter.
import { h, shuffle, pick, rand, clamp, fitCanvas, roundRect, confetti, LETTERS } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

const CSS = `
.brk-canvas { position:absolute; inset:0; display:block; touch-action:none; cursor:pointer; }
.brk-stats { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
.brk-hud-prompt { min-width:0; }
@media (max-width: 520px) {
  .brk-stats { flex-direction:column; align-items:flex-end; gap:6px; }
  .brk-stats .g-stat { padding:6px 10px; font-size:.82rem; }
}
`;

const FOCUS_COUNT = 3;
const FOCUS_BRICKS = 6;
const DISPLAY_FONT = '"Bricolage Grotesque", "Arial Rounded MT Bold", Arial, sans-serif';

function inkFor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#1C0F3A';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.5 ? '#1C0F3A' : '#FFF8EF';
}

export default {
  id: 'breaker',
  title: 'Letter Breaker',
  type: '2D',
  mount(stage, api) {
    const opts = api.opts || {};
    const style = h('style', {}, CSS);
    const canvas = h('canvas', { class: 'brk-canvas', 'aria-label': 'Letter Breaker game. Move the paddle to bounce the ball into the letter bricks.' });
    const promptMain = h('span', {}, 'Letter Breaker');
    const promptSub = h('small', {}, 'Break the letter bricks');
    const promptEl = h('div', { class: 'g-prompt brk-hud-prompt' }, h('div', {}, promptMain, promptSub));
    const scoreEl = h('span', {}, '0');
    const heartsEl = h('span', { class: 'g-hearts' }, '❤️❤️❤️');
    const stats = h('div', { class: 'brk-stats' },
      h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl),
      h('div', { class: 'g-stat' }, heartsEl)
    );
    const hud = h('div', { class: 'g-hud' }, promptEl, stats);
    const msgEl = h('div', { class: 'g-msg' }, '');
    stage.append(style, canvas, hud, msgEl);

    const ctx = canvas.getContext('2d');
    const fit = fitCanvas(canvas);
    const st = fit.state; // w, h, dpr (logical CSS px)

    let alive = true;
    let raf = 0;
    let last = 0;
    let time = 0;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    // ---------- Game state ----------
    let phase = 'intro'; // intro | serve | play | clear | over | win
    let score = 0;
    let hearts = 3;
    let cleared = 0;
    let letterIdx = 0;
    let speedMul = 1;
    let ghostHits = 0;
    let lastSay = 0;
    let focusQueue = [];
    let focus = null;
    let bricks = [];
    let cols = 7;
    let rows = 4;
    let popParticles = [];
    let floats = [];
    let trail = [];
    let shakeT = 0;
    let flash = 0;
    let flashColor = '#FF5B2E';
    let squash = 0;
    let pointerX = null;
    const keys = { left: false, right: false };
    let overlay = null;

    const paddle = { x: 0, w: 120, h: 16, y: 0 };
    const ball = { x: 0, y: 0, vx: 0, vy: 0, r: 9 };
    const stars = Array.from({ length: 34 }, () => ({
      x: Math.random(), y: Math.random(), r: rand(0.7, 1.8), p: rand(0, Math.PI * 2),
    }));

    const topPad = () => (st.w < 560 ? 118 : 96);
    const ceiling = () => (st.w < 560 ? 98 : 76);
    const ballRadius = () => clamp(st.w * 0.011, 7, 11);
    const baseSpeed = () => clamp(Math.min(st.w, st.h) * 0.62, 250, 380);
    const curSpeed = () => baseSpeed() * speedMul;

    // ---------- Queue of focus letters ----------
    function buildQueue() {
      let start = 0;
      if (opts.letter && opts.letter.l) {
        const i = LETTERS.findIndex((x) => x.l === opts.letter.l);
        if (i >= 0) start = i;
      } else {
        start = Math.floor(Math.random() * LETTERS.length);
      }
      focusQueue = [0, 1, 2].map((k) => LETTERS[(start + k) % LETTERS.length]);
    }

    // ---------- Wall ----------
    function wallSpec() {
      const mobile = st.w < 560;
      const c = mobile ? 5 : 7;
      const r = mobile ? 5 : 4;
      const side = clamp(st.w * 0.03, 10, 24);
      const gap = mobile ? 6 : 8;
      const areaW = st.w - side * 2;
      const bw = (areaW - gap * (c - 1)) / c;
      const bh = clamp(bw * 0.5, 30, 54);
      return { c, r, side, gap, bw, bh, top: topPad() + 20 };
    }

    function buildWall(f) {
      const spec = wallSpec();
      cols = spec.c;
      rows = spec.r;
      const total = cols * rows;
      const focusCells = new Set(shuffle(Array.from({ length: total }, (_, i) => i)).slice(0, Math.min(FOCUS_BRICKS, total - 2)));
      const pool = shuffle(LETTERS.filter((x) => x.l !== f.l));
      bricks = [];
      let gi = 0;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const idx = row * cols + col;
          const isFocus = focusCells.has(idx);
          const letter = isFocus ? f : pool[gi++ % pool.length];
          bricks.push({ col, row, letter, focus: isFocus, alive: true, pop: 0, popDur: 0.2, x: 0, y: 0, bw: spec.bw, bh: spec.bh });
        }
      }
      placeBricks();
    }

    function placeBricks() {
      const spec = wallSpec();
      bricks.forEach((b) => {
        b.bw = spec.bw;
        b.bh = spec.bh;
        b.x = spec.side + b.col * (spec.bw + spec.gap);
        b.y = spec.top + b.row * (spec.bh + spec.gap);
      });
    }

    // ---------- Layout ----------
    function layout() {
      fit.resize();
      const w = st.w, hgt = st.h;
      paddle.w = clamp(w * 0.2, 86, 170);
      paddle.h = 16;
      paddle.y = hgt - clamp(hgt * 0.085, 34, 56);
      ball.r = ballRadius();
      if (phase === 'intro') return;
      if (paddle.x === 0) paddle.x = w / 2;
      if (pointerX != null) paddle.x = pointerX;
      paddle.x = clamp(paddle.x, paddle.w / 2, w - paddle.w / 2);
      if (bricks.length) placeBricks();
      if (ball.held) {
        ball.x = paddle.x;
        ball.y = paddle.y - ball.r - 2;
      } else {
        ball.x = clamp(ball.x, ball.r + 2, w - ball.r - 2);
        ball.y = clamp(ball.y, ceiling() + ball.r, hgt - ball.r - 2);
      }
    }
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(layout);
      ro.observe(stage);
    }

    // ---------- HUD ----------
    function updateHud() {
      scoreEl.textContent = String(score);
      heartsEl.textContent = '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(Math.max(0, 3 - hearts));
    }

    function updatePrompt() {
      if (!focus) return;
      const left = bricks.filter((b) => b.focus && b.alive).length;
      promptMain.textContent = `Smash the ${focus.l} bricks`;
      promptSub.textContent = `Letter ${letterIdx + 1} of ${FOCUS_COUNT} · ${left} left · ${focus.cue} ${focus.word}`;
    }

    function showMsg(text, kind) {
      msgEl.textContent = text;
      msgEl.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msgEl.className = 'g-msg'; }, 1000);
    }

    function sayThrottled(text) {
      const now = performance.now();
      if (now - lastSay < 750) return;
      lastSay = now;
      speak(text, { rate: 1.04 });
    }

    // ---------- Round flow ----------
    function serveBall() {
      ball.held = true;
      ball.vx = 0;
      ball.vy = 0;
      ball.x = paddle.x;
      ball.y = paddle.y - ball.r - 2;
      trail = [];
    }

    function setupLetter() {
      focus = focusQueue[letterIdx];
      speedMul = 1;
      ghostHits = 0;
      buildWall(focus);
      serveBall();
      phase = 'serve';
      updatePrompt();
      updateHud();
      const first = letterIdx === 0 && cleared === 0;
      speak(first
        ? `Smash every brick with the letter ${focus.l}. ${focus.l} is for ${focus.word}.`
        : `Now smash the letter ${focus.l}! ${focus.l} is for ${focus.word}.`, { rate: 0.9 });
    }

    function startGame() {
      if (overlay) { overlay.remove(); overlay = null; }
      score = 0; hearts = 3; cleared = 0; letterIdx = 0;
      popParticles = []; floats = [];
      paddle.x = st.w / 2;
      pointerX = null;
      updateHud();
      setupLetter();
    }

    function launch() {
      if (phase !== 'serve') return;
      const ang = rand(-0.5, 0.5);
      const sp = curSpeed();
      ball.vx = Math.sin(ang) * sp;
      ball.vy = -Math.cos(ang) * sp;
      ball.held = false;
      phase = 'play';
      sfx('whoosh');
      trail = [];
    }

    function loseHeart() {
      hearts--;
      updateHud();
      sfx('wrong');
      shakeT = 0.35;
      flash = 0.5;
      flashColor = '#FF5B2E';
      popParticles.push(...burst(ball.x, st.h - 10, '#FF5B2E', 10));
      if (hearts <= 0) {
        gameOver();
      } else {
        serveBall();
        phase = 'serve';
      }
    }

    function gameOver() {
      phase = 'over';
      if (opts.recordScore) opts.recordScore(score, 0);
      sfx('lose');
      showMsg('Game over', 'bad');
      overlay = h('div', { class: 'g-layer' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '💥'),
          h('h3', { class: 'g-title' }, 'Good try!'),
          h('p', { class: 'g-text' }, `You cleared ${cleared} of ${FOCUS_COUNT} letters and scored ${score} points.`),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Play again')
        )
      );
      stage.append(overlay);
    }

    function winGame() {
      phase = 'win';
      if (opts.recordScore) opts.recordScore(score, 0);
      sfx('win');
      confetti(stage, 90);
      overlay = h('div', { class: 'g-layer' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🏆'),
          h('h3', { class: 'g-title' }, 'Letter Breaker!'),
          h('p', { class: 'g-text' }, `You smashed ${cleared} letters and scored ${score} points.`),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Play again')
        )
      );
      stage.append(overlay);
    }

    function letterCleared(f) {
      phase = 'clear';
      cleared++;
      sfx('win');
      confetti(stage, 55);
      flash = 0.4;
      flashColor = f.color;
      showMsg(`${f.l} is for ${f.word}!`, 'good');
      speak(`${f.l} says ${f.say || f.sound}. ${f.l} is for ${f.word}.`, { rate: 0.86 });
      later(() => {
        letterIdx++;
        if (letterIdx >= FOCUS_COUNT) {
          winGame();
        } else {
          setupLetter();
        }
      }, 1750);
    }

    // ---------- Effects ----------
    function burst(x, y, color, n) {
      const out = [];
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(60, 300);
        out.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
          life: rand(0.35, 0.7), max: 0.7, color, size: rand(2.5, 5.5),
        });
      }
      return out;
    }

    function addFloat(x, y, text, color) {
      floats.push({ x, y, text, color, life: 0.9, max: 0.9 });
    }

    // ---------- Physics ----------
    function reflectOnBrick(b) {
      const nx = clamp(ball.x, b.x, b.x + b.bw);
      const ny = clamp(ball.y, b.y, b.y + b.bh);
      const dx = ball.x - nx;
      const dy = ball.y - ny;
      if (dx * dx + dy * dy > ball.r * ball.r) return false;
      if (dx === 0 && dy === 0) {
        ball.vy = -ball.vy;
      } else if (Math.abs(dx) > Math.abs(dy)) {
        ball.vx = (dx >= 0 ? 1 : -1) * Math.abs(ball.vx || 1);
      } else {
        ball.vy = (dy >= 0 ? 1 : -1) * Math.abs(ball.vy || 1);
      }
      return true;
    }

    function hitBrick(b) {
      const f = focus;
      b.alive = false;
      b.pop = b.popDur;
      speedMul = Math.min(1.45, speedMul * 1.035);
      const cx = b.x + b.bw / 2;
      const cy = b.y + b.bh / 2;
      if (b.focus) {
        score += 5;
        sfx('star');
        popParticles.push(...burst(cx, cy, b.letter.color, 16));
        addFloat(cx, cy, '+5', '#FFC83D');
        flash = 0.16;
        flashColor = b.letter.color;
        const left = bricks.filter((x) => x.focus && x.alive).length;
        updatePrompt();
        updateHud();
        if (left === 0) {
          letterCleared(f);
        }
      } else {
        score += 1;
        ghostHits++;
        sfx('pop');
        popParticles.push(...burst(cx, cy, 'rgba(255,248,239,0.55)', 6));
        addFloat(cx, cy, '+1', '#FFF8EF');
        updateHud();
        if (ghostHits % 2 === 0) sayThrottled(`${b.letter.l} says ${b.letter.say || b.letter.sound}`);
      }
    }

    function moveBall(sdt) {
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;

      // walls
      if (ball.x - ball.r < 0) {
        ball.x = ball.r;
        ball.vx = Math.abs(ball.vx);
        sfx('bounce');
      } else if (ball.x + ball.r > st.w) {
        ball.x = st.w - ball.r;
        ball.vx = -Math.abs(ball.vx);
        sfx('bounce');
      }
      if (ball.y - ball.r < ceiling()) {
        ball.y = ceiling() + ball.r;
        ball.vy = Math.abs(ball.vy);
        sfx('bounce');
      }

      // paddle
      if (ball.vy > 0) {
        const top = paddle.y;
        const withinX = Math.abs(ball.x - paddle.x) <= paddle.w / 2 + ball.r;
        if (withinX && ball.y + ball.r >= top && ball.y - ball.r <= top + paddle.h + 6) {
          const rel = clamp((ball.x - paddle.x) / (paddle.w / 2), -1, 1);
          const ang = rel * 1.02; // up to ~58 degrees
          const sp = curSpeed();
          ball.vx = Math.sin(ang) * sp;
          ball.vy = -Math.cos(ang) * sp;
          ball.y = top - ball.r - 0.5;
          squash = 0.16;
          sfx('bounce');
        }
      }

      // bricks
      for (let i = 0; i < bricks.length; i++) {
        const b = bricks[i];
        if (!b.alive) continue;
        if (ball.x + ball.r < b.x || ball.x - ball.r > b.x + b.bw || ball.y + ball.r < b.y || ball.y - ball.r > b.y + b.bh) continue;
        if (reflectOnBrick(b)) {
          hitBrick(b);
          break;
        }
      }

      // normalise speed (keeps direction, applies ramp)
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > 0.001) {
        const want = curSpeed();
        ball.vx = (ball.vx / sp) * want;
        ball.vy = (ball.vy / sp) * want;
      }

      // fell off the bottom
      if (ball.y - ball.r > st.h + 4) {
        loseHeart();
      }
    }

    function update(dt) {
      time += dt;

      // paddle motion
      if (phase !== 'intro' && phase !== 'over' && phase !== 'win') {
        let moved = false;
        if (keys.left) { paddle.x -= 680 * dt; moved = true; }
        if (keys.right) { paddle.x += 680 * dt; moved = true; }
        if (moved) pointerX = null;
        if (pointerX != null) {
          const k = Math.min(1, dt * 20);
          paddle.x += (pointerX - paddle.x) * k;
        }
        paddle.x = clamp(paddle.x, paddle.w / 2, st.w - paddle.w / 2);
        if (ball.held) {
          ball.x = paddle.x;
          ball.y = paddle.y - ball.r - 2;
        }
      }

      if (phase === 'play') {
        const steps = Math.max(1, Math.ceil(dt / 0.008));
        const sdt = dt / steps;
        for (let s = 0; s < steps; s++) {
          if (phase !== 'play') break;
          moveBall(sdt);
        }
        trail.push({ x: ball.x, y: ball.y });
        if (trail.length > 12) trail.shift();
      }

      // brick pop timers
      for (const b of bricks) {
        if (!b.alive && b.pop > 0) b.pop = Math.max(0, b.pop - dt);
      }
      // particles
      for (const p of popParticles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 520 * dt;
        p.vx *= 0.99;
      }
      popParticles = popParticles.filter((p) => p.life > 0);
      // floating score texts
      for (const f of floats) {
        f.life -= dt;
        f.y -= 46 * dt;
      }
      floats = floats.filter((f) => f.life > 0);
      // misc fx
      if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
      if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
      if (squash > 0) squash = Math.max(0, squash - dt);
    }

    // ---------- Drawing ----------
    function drawBrick(b) {
      let scale = 1, alpha = 1;
      if (!b.alive) {
        if (b.pop <= 0) return;
        const p = clamp(b.pop / b.popDur, 0, 1);
        scale = 1 + (1 - p) * 0.18;
        alpha = p;
      }
      const cx = b.x + b.bw / 2;
      const cy = b.y + b.bh / 2;
      const rad = Math.min(12, b.bh * 0.28);
      const ltr = b.letter;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      if (b.focus) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 3 + b.col * 0.7 + b.row);
        ctx.shadowColor = ltr.color;
        ctx.shadowBlur = 10 + pulse * 12;
        ctx.fillStyle = ltr.color;
        roundRect(ctx, -b.bw / 2, -b.bh / 2, b.bw, b.bh, rad);
        ctx.fill();
        ctx.shadowBlur = 0;
        // top shine
        const shine = ctx.createLinearGradient(0, -b.bh / 2, 0, b.bh / 2);
        shine.addColorStop(0, 'rgba(255,255,255,0.34)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0)');
        ctx.fillStyle = shine;
        roundRect(ctx, -b.bw / 2, -b.bh / 2, b.bw, b.bh, rad);
        ctx.fill();
        // ink outline
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#1C0F3A';
        roundRect(ctx, -b.bw / 2, -b.bh / 2, b.bw, b.bh, rad);
        ctx.stroke();
        // letter
        ctx.fillStyle = inkFor(ltr.color);
        ctx.font = `800 ${Math.round(b.bh * 0.64)}px ${DISPLAY_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ltr.l, 0, b.bh * 0.03);
      } else {
        ctx.fillStyle = 'rgba(255,248,239,0.065)';
        roundRect(ctx, -b.bw / 2, -b.bh / 2, b.bw, b.bh, rad);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255,248,239,0.2)';
        roundRect(ctx, -b.bw / 2, -b.bh / 2, b.bw, b.bh, rad);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,248,239,0.52)';
        ctx.font = `800 ${Math.round(b.bh * 0.6)}px ${DISPLAY_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ltr.l, 0, b.bh * 0.03);
      }
      ctx.restore();
    }

    function draw() {
      const w = st.w, hgt = st.h;
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);

      // background
      const bg = ctx.createLinearGradient(0, 0, 0, hgt);
      bg.addColorStop(0, '#0D1030');
      bg.addColorStop(0.55, '#160B36');
      bg.addColorStop(1, '#1C0F3A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, hgt);

      // faint grid
      ctx.strokeStyle = 'rgba(255,248,239,0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < w; x += 48) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, hgt); }
      for (let y = 0; y < hgt; y += 48) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
      ctx.stroke();

      // twinkling stars
      const starH = Math.max(120, paddle.y - 24);
      for (const s of stars) {
        ctx.globalAlpha = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(time * 1.3 + s.p));
        ctx.fillStyle = '#FFF8EF';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * starH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // floor glow
      const fg = ctx.createLinearGradient(0, hgt - 70, 0, hgt - 26);
      fg.addColorStop(0, 'rgba(0,191,166,0)');
      fg.addColorStop(1, 'rgba(0,191,166,0.16)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, hgt - 70, w, 44);

      ctx.save();
      if (shakeT > 0) {
        const m = shakeT * 12;
        ctx.translate(rand(-m, m), rand(-m, m));
      }

      // bricks
      if (phase !== 'intro') {
        for (const b of bricks) drawBrick(b);
      }

      // particles
      for (const p of popParticles) {
        ctx.globalAlpha = clamp(p.life / p.max * 0.95, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // paddle + ball + trail (not during intro)
      if (phase !== 'intro') {
        // paddle
        const py = paddle.y;
        const pw = paddle.w;
        const px = paddle.x;
        const sq = squash > 0 ? 1 - (squash / 0.16) * 0.25 : 1;
        ctx.save();
        ctx.translate(px, py + paddle.h / 2);
        ctx.scale(1, sq);
        ctx.shadowColor = 'rgba(0,191,166,0.7)';
        ctx.shadowBlur = 18;
        const pg = ctx.createLinearGradient(0, -paddle.h / 2, 0, paddle.h / 2);
        pg.addColorStop(0, '#FFF8EF');
        pg.addColorStop(1, '#FFE3A8');
        ctx.fillStyle = pg;
        roundRect(ctx, -pw / 2, -paddle.h / 2, pw, paddle.h, 9);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#1C0F3A';
        roundRect(ctx, -pw / 2, -paddle.h / 2, pw, paddle.h, 9);
        ctx.stroke();
        // grip dots
        ctx.fillStyle = 'rgba(28,15,58,0.35)';
        for (const dx of [-pw * 0.22, 0, pw * 0.22]) {
          ctx.beginPath();
          ctx.arc(dx, 0, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // ball trail
        for (let i = 0; i < trail.length; i++) {
          const t = trail[i];
          const k = (i + 1) / trail.length;
          ctx.globalAlpha = 0.22 * k;
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(t.x, t.y, ball.r * (0.35 + 0.6 * k), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // ball
        if (phase !== 'over' && phase !== 'win') {
          const bgr = ctx.createRadialGradient(ball.x - ball.r * 0.35, ball.y - ball.r * 0.35, 1, ball.x, ball.y, ball.r);
          bgr.addColorStop(0, '#FFF8EF');
          bgr.addColorStop(0.6, '#FFC83D');
          bgr.addColorStop(1, '#FF9F1C');
          ctx.shadowColor = 'rgba(255,200,61,0.85)';
          ctx.shadowBlur = 16;
          ctx.fillStyle = bgr;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }

        // launch hint
        if (phase === 'serve') {
          const a = 0.55 + 0.35 * Math.sin(time * 4);
          ctx.globalAlpha = clamp(a, 0, 1);
          ctx.fillStyle = '#FFF8EF';
          ctx.font = `800 ${clamp(w * 0.022, 13, 17)}px "Nunito", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Tap the screen or press Space to launch', w / 2, paddle.y - 44);
          ctx.globalAlpha = 1;
        }
      }

      // floating score texts
      for (const f of floats) {
        ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
        ctx.fillStyle = f.color;
        ctx.font = `800 ${clamp(w * 0.027, 16, 24)}px ${DISPLAY_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // screen flash
      if (flash > 0) {
        ctx.globalAlpha = clamp(flash * 0.36, 0, 0.4);
        ctx.fillStyle = flashColor || '#FF5B2E';
        ctx.fillRect(0, 0, w, hgt);
        ctx.globalAlpha = 1;
      }
    }

    // ---------- Loop ----------
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) {
        last = now;
        return;
      }
      if (!last) last = now;
      const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;
      update(dt);
      draw();
    }

    // ---------- Input ----------
    function pointerPos(e) {
      const r = canvas.getBoundingClientRect();
      return e.clientX - r.left;
    }

    const onPointerMove = (e) => {
      if (phase === 'intro' || phase === 'over' || phase === 'win') return;
      pointerX = pointerPos(e);
    };
    const onPointerDown = (e) => {
      if (phase === 'intro' || phase === 'over' || phase === 'win') return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pointerX = pointerPos(e);
      if (phase === 'serve') launch();
    };

    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keys.left = true;
        e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keys.right = true;
        e.preventDefault();
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (phase === 'serve' || phase === 'play') e.preventDefault();
        if (phase === 'serve') launch();
      }
    };
    const onKeyUp = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    };
    const onVis = () => { last = 0; };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVis);

    // ---------- Setup ----------
    buildQueue();
    layout();
    updateHud();

    overlay = h('div', { class: 'g-layer' },
      h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🧱'),
        h('h3', { class: 'g-title' }, 'Letter Breaker'),
        h('p', { class: 'g-text' }, 'Move the paddle. Keep the ball alive. Break all the bright letter bricks.'),
        h('div', { class: 'g-row' },
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start')
        ),
        h('p', { class: 'g-text' }, 'Move with your mouse, your finger or the arrow keys. Tap or press Space to launch.')
      )
    );
    stage.append(overlay);

    raf = requestAnimationFrame(frame);

    // ---------- Cleanup ----------
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVis);
      if (ro) ro.disconnect();
      fit.dispose();
      stopSpeech();
      style.remove();
    };
  },
};
