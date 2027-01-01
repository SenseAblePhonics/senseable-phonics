// Trace & Race (2D canvas) — trace the giant letter with a finger or the mouse.
// Fill the letter to 80% to win the round. No images, no audio files: all drawn in code.
import { h, rand, clamp, fitCanvas, starPath, confetti, LETTERS } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

const CSS = `
.trc-bg { position:absolute; inset:0; overflow:hidden; background: radial-gradient(70% 62% at 50% 46%, #2C175E 0%, #170B38 62%, #0F0726 100%); }
.trc-bg::before { content:''; position:absolute; inset:-18%;
  background: radial-gradient(circle at 18% 28%, rgba(255,91,46,.22), transparent 40%), radial-gradient(circle at 84% 70%, rgba(0,191,166,.22), transparent 42%), radial-gradient(circle at 62% 8%, rgba(255,200,61,.14), transparent 36%);
  animation: trcDrift 18s ease-in-out infinite alternate; }
@keyframes trcDrift { from { transform: translate(-2.5%, -1.5%) scale(1); } to { transform: translate(2.5%, 1.5%) scale(1.06); } }
.trc-canvas { position:absolute; inset:0; z-index:1; display:block; touch-action:none; cursor:crosshair; }
.trc-hud-left { display:flex; flex-direction:column; align-items:flex-start; gap:8px; max-width: calc(100% - 104px); }
.trc-ptitle { font-family: var(--font-display); font-weight: 700; }
.trc-ch { font-weight: 800; font-size: 1.25em; }
.trc-meter { display:flex; align-items:center; gap:8px; width:min(320px, 100%); padding-left:4px; }
.trc-meter-bar { flex:1; height:12px; border-radius:999px; background:rgba(255,248,239,.14); border:2px solid rgba(255,248,239,.38); overflow:hidden; }
.trc-meter-bar span { display:block; height:100%; width:0%; border-radius:999px; background: var(--teal); transition: width .12s linear; }
.trc-meter em { font-style:normal; font-family:var(--font-display); font-weight:700; font-size:.82rem; color: var(--cream); white-space:nowrap; }
.trc-tools { position:absolute; left:50%; bottom:16px; transform:translateX(-50%); z-index:6; display:flex; gap:10px; flex-wrap:nowrap; }
@media (max-width: 480px) {
  .trc-tools { gap:8px; }
  .trc-tools .g-btn { padding:10px 14px; font-size:.84rem; }
  .trc-meter { width:100%; }
  .trc-hud-left { max-width: calc(100% - 86px); }
}
@media (prefers-reduced-motion: reduce) { .trc-bg::before { animation:none; } }
`;

const TAU = Math.PI * 2;
const SESSION = 6;
const GOAL = 0.8;
const FONT_STACK = '"Bricolage Grotesque", "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';

function hexA(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return `rgba(255,200,61,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export default {
  id: 'trace',
  title: 'Trace & Race',
  type: '2D',
  mount(stage, api) {
    const reduce = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const opts = (api && api.opts) || {};

    // ---------- DOM ----------
    const style = h('style', {}, CSS);
    const bg = h('div', { class: 'trc-bg', 'aria-hidden': 'true' });
    const canvas = h('canvas', { class: 'trc-canvas', 'aria-label': 'Tracing area' });

    const promptTitle = h('span', { class: 'trc-ptitle' }, 'Trace the letter ', h('b', { class: 'trc-ch' }, 'A'));
    const promptSub = h('small', {}, 'A says "ă", like 🍎 apple');
    const prompt = h('div', { class: 'g-prompt' }, h('div', {}, promptTitle, promptSub));
    const meterFill = h('span');
    const meterPct = h('em', {}, '0% traced');
    const meter = h('div', { class: 'trc-meter' }, h('div', { class: 'trc-meter-bar' }, meterFill), meterPct);
    const hudLeft = h('div', { class: 'trc-hud-left' }, prompt, meter);
    const scoreEl = h('span', {}, '0/' + SESSION);
    const stat = h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl);
    const hud = h('div', { class: 'g-hud' }, hudLeft, stat);

    const hearBtn = h('button', { class: 'g-btn g-btn--sm', type: 'button' }, '🔊 Hear it');
    const clearBtn = h('button', { class: 'g-btn g-btn--sm g-btn--ink', type: 'button' }, 'Clear');
    const skipBtn = h('button', { class: 'g-btn g-btn--sm g-btn--ink', type: 'button' }, 'Skip');
    const tools = h('div', { class: 'trc-tools' }, hearBtn, clearBtn, skipBtn);

    const msg = h('div', { class: 'g-msg' }, 'Perfect!');

    stage.append(style, bg, canvas, hud, tools, msg);

    // ---------- State ----------
    let alive = true;
    let started = false;
    let finished = false;
    let completed = false;
    let drawing = false;
    let pointer = null;
    let lastPt = null;
    let activeId = null;
    let lastCovAt = 0;
    let lastPct = -1;
    let dirtyFill = true;
    let raf = 0;
    let lastT = 0;
    let layerRef = null;
    let particles = [];
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };

    // Session: start on opts.letter, then the next letters of the alphabet.
    const sequence = (() => {
      const wanted = opts.letter && LETTERS.find((x) => x.l === opts.letter.l);
      const startIdx = wanted ? LETTERS.indexOf(wanted) : Math.floor(Math.random() * LETTERS.length);
      const list = [];
      for (let i = 0; i < SESSION; i++) list.push(LETTERS[(startIdx + i) % LETTERS.length]);
      return list;
    })();
    let idx = 0;
    let score = 0;
    let item = sequence[idx];
    let announcedIdx = -1;

    // ---------- Canvas geometry ----------
    const ctx = canvas.getContext('2d');
    const fit = fitCanvas(canvas);
    let geo = null;
    let geoW = 0;
    let geoH = 0;
    let guideCanvas = null;
    let fillCanvas = null;
    let glyphCanvas = null;
    let paintCanvas = null;
    let guideCtx = null;
    let fillCtx = null;
    let glyphCtx = null;
    let paintCtx = null;
    let mw = 0;
    let mh = 0;
    let k = 0.3;
    let samples = null;
    let sampleTotal = 0;
    let bbox = null;
    let startPt = null;
    let brushR = 28;

    function updateMeter(pct) {
      const p = Math.round(clamp(pct, 0, 1) * 100);
      meterFill.style.width = p + '%';
      meterPct.textContent = p + '% traced';
    }

    function resetPaint() {
      if (!paintCtx) return;
      paintCtx.save();
      paintCtx.setTransform(1, 0, 0, 1, 0, 0);
      paintCtx.clearRect(0, 0, mw, mh);
      paintCtx.restore();
      dirtyFill = true;
      lastPct = -1;
      updateMeter(0);
    }

    function layout() {
      fit.resize();
      const { w: W, h: H, dpr } = fit.state;
      if (W < 4 || H < 4 || !item) return;
      geoW = W;
      geoH = H;

      const topPad = clamp(H * 0.2, 104, 158);
      const botPad = 86;
      const availH = Math.max(90, H - topPad - botPad);
      const G = Math.max(80, Math.min(availH, W * 0.72));
      const cx = W / 2;
      const cy = topPad + availH / 2;
      const font = `800 ${G}px ${FONT_STACK}`;

      ctx.save();
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const m = ctx.measureText(item.l);
      ctx.restore();
      const asc = m.actualBoundingBoxAscent || G * 0.72;
      const desc = m.actualBoundingBoxDescent || G * 0.02;
      const halfW = m.width ? m.width / 2 : G * 0.3;
      const left = m.actualBoundingBoxLeft || halfW;
      const right = m.actualBoundingBoxRight || halfW;
      const anchorX = cx + (left - right) / 2;
      const baseline = cy + (asc - desc) / 2;
      const color = item.color || '#FFC83D';

      geo = { W, H, dpr, G, font, anchorX, baseline, cx, cy, color };
      brushR = Math.max(11, G * 0.088);

      // Full-size guide and fill layers
      if (!guideCanvas) {
        guideCanvas = document.createElement('canvas');
        fillCanvas = document.createElement('canvas');
      }
      [guideCanvas, fillCanvas].forEach((c) => { c.width = canvas.width; c.height = canvas.height; });
      guideCtx = guideCanvas.getContext('2d');
      fillCtx = fillCanvas.getContext('2d');

      guideCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      guideCtx.clearRect(0, 0, W, H);
      guideCtx.font = font;
      guideCtx.textAlign = 'center';
      guideCtx.textBaseline = 'alphabetic';
      guideCtx.fillStyle = hexA(color, 0.1);
      guideCtx.fillText(item.l, anchorX, baseline);
      guideCtx.strokeStyle = hexA(color, 0.72);
      guideCtx.lineWidth = Math.max(2, G * 0.016);
      guideCtx.lineJoin = 'round';
      const dash = Math.max(6, G * 0.045);
      guideCtx.setLineDash([dash, dash * 0.8]);
      guideCtx.strokeText(item.l, anchorX, baseline);
      guideCtx.setLineDash([]);

      fillCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fillCtx.clearRect(0, 0, W, H);
      dirtyFill = false;

      // Low-res glyph mask (for coverage) and paint mask
      k = Math.min(0.3, 380 / W, 320 / H);
      mw = Math.max(32, Math.round(W * k));
      mh = Math.max(32, Math.round(H * k));
      if (!glyphCanvas) glyphCanvas = document.createElement('canvas');
      glyphCanvas.width = mw;
      glyphCanvas.height = mh;
      glyphCtx = glyphCanvas.getContext('2d', { willReadFrequently: true });
      glyphCtx.setTransform(k, 0, 0, k, 0, 0);
      glyphCtx.clearRect(0, 0, W, H);
      glyphCtx.font = font;
      glyphCtx.textAlign = 'center';
      glyphCtx.textBaseline = 'alphabetic';
      glyphCtx.fillStyle = '#fff';
      glyphCtx.fillText(item.l, anchorX, baseline);

      if (!paintCanvas) paintCanvas = document.createElement('canvas');
      paintCanvas.width = mw;
      paintCanvas.height = mh;
      paintCtx = paintCanvas.getContext('2d', { willReadFrequently: true });
      paintCtx.setTransform(k, 0, 0, k, 0, 0);
      paintCtx.lineCap = 'round';
      paintCtx.lineJoin = 'round';
      paintCtx.fillStyle = '#fff';
      paintCtx.strokeStyle = '#fff';
      resetPaint();

      // Glyph samples, bounds and the "start here" dot
      const gd = glyphCtx.getImageData(0, 0, mw, mh).data;
      let x0 = mw, x1 = -1, y0 = mh, y1 = -1;
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          if (gd[(y * mw + x) * 4 + 3] > 128) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) {
        samples = null;
        sampleTotal = 0;
        bbox = null;
        startPt = null;
      } else {
        const bw = x1 - x0 + 1;
        const bh = y1 - y0 + 1;
        const rel = [];
        let bestScore = Infinity;
        let bestX = x0;
        let bestY = y0;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (gd[(y * mw + x) * 4 + 3] > 128) {
              rel.push((y - y0) * bw + (x - x0));
              const sc = y + x * 0.002;
              if (sc < bestScore) { bestScore = sc; bestX = x; bestY = y; }
            }
          }
        }
        samples = Int32Array.from(rel);
        sampleTotal = samples.length;
        bbox = { x: x0, y: y0, w: bw, h: bh };
        startPt = { x: (bestX + 0.5) / k, y: (bestY + 0.5) / k };
      }
      lastPct = -1;
      updateMeter(0);
      dirtyFill = true;
    }

    function rebuildFill() {
      if (!geo || !fillCtx || !paintCanvas || !item) return;
      const { W, H, dpr, font, anchorX, baseline, color } = geo;
      fillCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fillCtx.globalCompositeOperation = 'source-over';
      fillCtx.clearRect(0, 0, W, H);
      fillCtx.font = font;
      fillCtx.textAlign = 'center';
      fillCtx.textBaseline = 'alphabetic';
      fillCtx.fillStyle = color;
      fillCtx.fillText(item.l, anchorX, baseline);
      // Keep only the part that has been traced.
      fillCtx.globalCompositeOperation = 'destination-in';
      fillCtx.imageSmoothingEnabled = true;
      fillCtx.drawImage(paintCanvas, 0, 0, mw, mh, 0, 0, W, H);
      fillCtx.globalCompositeOperation = 'source-over';
      dirtyFill = false;
    }

    function evaluateCoverage() {
      if (!samples || !bbox || !paintCtx || completed) return;
      const bd = paintCtx.getImageData(bbox.x, bbox.y, bbox.w, bbox.h).data;
      let cov = 0;
      for (let i = 0; i < samples.length; i++) {
        if (bd[samples[i] * 4 + 3] > 24) cov++;
      }
      const pct = sampleTotal ? cov / sampleTotal : 0;
      if (pct !== lastPct) {
        lastPct = pct;
        updateMeter(pct);
        dirtyFill = true;
      }
      if (pct >= GOAL) complete();
    }

    // ---------- Tracing ----------
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    function paintAt(p) {
      if (!paintCtx) return;
      paintCtx.beginPath();
      paintCtx.arc(p.x, p.y, brushR, 0, TAU);
      paintCtx.fill();
      dirtyFill = true;
    }

    function paintLine(a, b) {
      if (!paintCtx) return;
      paintCtx.lineWidth = brushR * 2;
      paintCtx.beginPath();
      paintCtx.moveTo(a.x, a.y);
      paintCtx.lineTo(b.x, b.y);
      paintCtx.stroke();
      dirtyFill = true;
    }

    function onDown(e) {
      if (!started || completed || finished || !geo || drawing) return;
      e.preventDefault();
      const p = getPos(e);
      pointer = p;
      lastPt = p;
      drawing = true;
      activeId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      paintAt(p);
      lastCovAt = performance.now();
    }

    function onMove(e) {
      if (!started || !geo) return;
      const p = getPos(e);
      pointer = p;
      if (!drawing || e.pointerId !== activeId) return;
      e.preventDefault();
      paintLine(lastPt || p, p);
      lastPt = p;
      const now = performance.now();
      if (now - lastCovAt > 140) {
        lastCovAt = now;
        evaluateCoverage();
      }
    }

    function onUp(e) {
      if (!drawing || (e && e.pointerId !== activeId)) return;
      drawing = false;
      activeId = null;
      if (e) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) {} }
      evaluateCoverage();
    }

    function onLeave() {
      if (!drawing) pointer = null;
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);

    // ---------- Round flow ----------
    function announce() {
      if (!item || !started) return;
      announcedIdx = idx;
      speak(`Trace the letter ${item.l}. ${item.l} says ${item.say || item.sound}, like ${item.word}.`, { rate: 0.86 });
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 1300);
    }

    function spawnBurst() {
      if (!geo) return;
      const cols = [geo.color, '#FFC83D', '#00BFA6', '#FFF8EF', '#F472B6'];
      for (let i = 0; i < 34; i++) {
        const a = rand(0, TAU);
        const sp = rand(90, 420);
        const life = rand(0.55, 1.05);
        particles.push({
          x: geo.cx + rand(-geo.G * 0.18, geo.G * 0.18),
          y: geo.cy + rand(-geo.G * 0.22, geo.G * 0.22),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 70,
          life,
          max: life,
          size: rand(4, 9),
          rot: rand(0, TAU),
          vr: rand(-6, 6),
          color: cols[i % cols.length],
        });
      }
    }

    function complete() {
      if (completed || finished) return;
      completed = true;
      drawing = false;
      activeId = null;
      lastPct = GOAL;
      updateMeter(1);
      score++;
      scoreEl.textContent = `${score}/${SESSION}`;
      sfx('correct');
      later(() => sfx('star'), 220);
      showMsg('Perfect ' + item.l + '!', 'good');
      speak(`${item.l}. ${item.l} says ${item.say || item.sound}. ${item.word}.`, { rate: 0.84 });
      confetti(stage, 55);
      spawnBurst();
      later(nextLetter, 1700);
    }

    function nextLetter() {
      idx++;
      if (idx >= sequence.length) { finish(); return; }
      startRound();
    }

    function startRound() {
      item = sequence[idx];
      completed = false;
      finished = false;
      drawing = false;
      activeId = null;
      pointer = null;
      particles = [];
      if (promptTitle.lastChild) {
        promptTitle.lastChild.textContent = item.l;
        promptTitle.lastChild.style.color = item.color || '#FFC83D';
      }
      promptSub.textContent = `${item.l} says "${item.sound}", like ${item.cue} ${item.word}`;
      layout();
      later(announce, 300);
    }

    function finish() {
      finished = true;
      completed = false;
      drawing = false;
      if (opts.recordScore) opts.recordScore(score, SESSION);
      sfx('win');
      confetti(stage, 90);
      speak(`You traced ${score} letters. Great job!`, { rate: 0.88 });
      const layer = h('div', { class: 'g-layer' },
        h('div', { class: 'g-panel' },
          h('div', { class: 'g-panel-emoji' }, '🏆'),
          h('h3', { class: 'g-title' }, score >= 5 ? 'Handwriting hero!' : 'Nice tracing!'),
          h('p', { class: 'g-text' }, `You traced ${score} of ${SESSION} letters all the way to the end.`),
          h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: playAgain }, 'Play again')
        )
      );
      layerRef = layer;
      stage.append(layer);
    }

    function playAgain() {
      if (layerRef) { layerRef.remove(); layerRef = null; }
      finished = false;
      completed = false;
      score = 0;
      idx = 0;
      scoreEl.textContent = `0/${SESSION}`;
      sfx('click');
      startRound();
    }

    function startGame() {
      if (layerRef) { layerRef.remove(); layerRef = null; }
      started = true;
      sfx('click');
      layout();
      announce();
    }

    hearBtn.addEventListener('click', () => { sfx('click'); announce(); });
    clearBtn.addEventListener('click', () => {
      if (!started || finished || completed) return;
      sfx('click');
      resetPaint();
    });
    skipBtn.addEventListener('click', () => {
      if (!started || finished || completed) return;
      sfx('whoosh');
      pointer = null;
      nextLetter();
    });

    // Intro overlay
    const intro = h('div', { class: 'g-layer' },
      h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji g-float' }, '✍️'),
        h('h3', { class: 'g-title' }, 'Trace & Race'),
        h('p', { class: 'g-text' }, 'Drag your finger or mouse over the big letter. Fill it to win the round. Six letters to go!'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startGame }, 'Start tracing')
      )
    );
    layerRef = intro;
    stage.append(intro);

    // ---------- Render loop ----------
    function updateParticles(dt) {
      if (!particles.length) return;
      for (const p of particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 330 * dt;
        p.vx *= 0.985;
        p.rot += p.vr * dt;
      }
      particles = particles.filter((p) => p.life > 0);
    }

    function draw(now) {
      if (!canvas.width || !geo) return;
      const { dpr } = fit.state;
      const t = now / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (dirtyFill) rebuildFill();
      if (guideCanvas && fillCanvas) {
        ctx.drawImage(guideCanvas, 0, 0);
        ctx.drawImage(fillCanvas, 0, 0);
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Pulsing "start here" dot, shown until the child begins tracing
      if (started && !completed && !finished && lastPct < 0.06 && startPt) {
        const pulse = reduce ? 1 : 1 + Math.sin(t * 4.2) * 0.16;
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, 24 * pulse, 0, TAU);
        ctx.fillStyle = 'rgba(255,200,61,.24)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, 10, 0, TAU);
        ctx.fillStyle = '#FFC83D';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1C0F3A';
        ctx.stroke();
      }

      // Brush ring and sparkle at the pointer while drawing
      if (drawing && pointer) {
        const pr = (reduce ? 1 : 1 + Math.sin(t * 9) * 0.12) * brushR * 0.85;
        ctx.save();
        ctx.translate(pointer.x, pointer.y);
        ctx.rotate(reduce ? 0.4 : t * 1.6);
        ctx.fillStyle = 'rgba(255,248,239,.92)';
        starPath(ctx, 0, 0, Math.max(8, pr * 0.62), 0.42, 4);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, brushR, 0, TAU);
        ctx.strokeStyle = hexA(geo.color, 0.55);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Celebration stars
      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        starPath(ctx, 0, 0, p.size, 0.45, 5);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function loop(now) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
      lastT = now;
      if (document.hidden) return;
      if (fit.state.w !== geoW || fit.state.h !== geoH || !geo) layout();
      updateParticles(dt);
      draw(now);
    }

    // Set up the first round (prompt text, slots, guide letter), then wait for the display font.
    startRound();
    raf = requestAnimationFrame(loop);
    if (document.fonts && document.fonts.load) {
      document.fonts.load('800 100px "Bricolage Grotesque"').then(() => {
        if (!alive) return;
        layout();
        if (started && announcedIdx !== idx) later(announce, 300);
      }).catch(() => {});
    }

    // ---------- Cleanup ----------
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      fit.dispose();
      stopSpeech();
      style.remove();
    };
  },
};
