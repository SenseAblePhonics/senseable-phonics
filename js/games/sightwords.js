// Sight Word Flyer (2D) — high-frequency words float past on kites.
// Tap the word you hear before it flies off the screen.
// Original art drawn in code. Sound from audio.js. No external assets.
import { h, shuffle, pick, rand, clamp, fitCanvas, roundRect, starPath, confetti } from '../kit.js';
import { sfx, speak, stopSpeech } from '../audio.js';

const WORDS = [
  'a', 'and', 'away', 'big', 'blue', 'can', 'come', 'down', 'find', 'for',
  'funny', 'go', 'help', 'here', 'in', 'is', 'it', 'jump', 'little', 'look',
  'make', 'me', 'my', 'not', 'one', 'play', 'red', 'run', 'said', 'see',
  'the', 'three', 'to', 'two', 'up', 'we', 'where', 'yellow', 'you',
];

const TAG_COLORS = [
  { bg: '#FF5B2E', fg: '#1C0F3A' },
  { bg: '#00BFA6', fg: '#1C0F3A' },
  { bg: '#FFC83D', fg: '#1C0F3A' },
  { bg: '#8B5CF6', fg: '#FFF8EF' },
  { bg: '#38BDF8', fg: '#1C0F3A' },
  { bg: '#F472B6', fg: '#1C0F3A' },
];

const CSS = `
.swf-canvas { position: absolute; inset: 0; display: block; touch-action: none; }
.swf-prompt { font-size: clamp(1rem, 2.2vw, 1.3rem); }
.swf-target {
  display: inline-block; background: var(--tangerine); color: var(--ink); border: 2px solid var(--ink);
  border-radius: 10px; padding: 0 10px; line-height: 1.3; font-size: 1.12em; letter-spacing: 0.01em;
}
.swf-hear {
  width: 40px; height: 40px; flex: none; border-radius: 50%; border: 2px solid var(--ink);
  background: var(--teal); color: var(--ink); font-size: 1.05rem; line-height: 1; cursor: pointer;
  box-shadow: 2px 2px 0 var(--ink); display: grid; place-items: center; margin-left: 4px;
  transition: transform .12s ease;
}
.swf-hear:hover { transform: scale(1.08); }
.swf-hear:active { transform: translate(2px, 2px); box-shadow: none; }
.swf-hud-right { display: flex; gap: 8px; align-items: flex-start; flex: none; }
.swf-lessons { display: inline-flex; align-items: center; gap: 4px; background: #fff; color: #1F2A57; font-weight: 800; font-size: .8rem; padding: 6px 12px; border-radius: 999px; text-decoration: none; box-shadow: 0 3px 8px rgba(31,42,87,.15); }
.swf-lessons:hover { background: #FFF4C2; }
.swf-intro-title { letter-spacing: -0.03em; }
@media (max-width: 520px) {
  .swf-hud-right { flex-direction: column; align-items: flex-end; gap: 6px; }
  .swf-hud-right .g-stat { padding: 6px 11px; font-size: .84rem; }
}
`;

export default {
  id: 'sightwords',
  title: 'Sight Word Flyer',
  type: '2D',

  mount(stage, api) {
    const opts = (api && api.opts) || {};
    const style = h('style', {}, CSS);

    // ---- Canvas + HUD ----
    const canvas = h('canvas', { class: 'swf-canvas', 'aria-label': 'Sky with flying sight words' });

    const promptWord = h('span', { class: 'swf-target' }, '');
    const hearBtn = h('button', { class: 'swf-hear', type: 'button', 'aria-label': 'Hear the word again' }, '🔊');
    const prompt = h('div', { class: 'g-prompt swf-prompt' },
      h('span', {}, 'Grab the word: ', promptWord),
      hearBtn
    );
    const scoreEl = h('span', {}, '0');
    const heartsEl = h('span', { class: 'g-hearts' }, '❤️❤️❤️');
    const scoreStat = h('div', { class: 'g-stat g-stat--sun' }, '★ ', scoreEl);
    const heartsStat = h('div', { class: 'g-stat' }, heartsEl);
    const lessonsLink = h('a', { class: 'swf-lessons', href: '/lesson?l=sw-pre-primer-1', title: 'Open the sight-word lessons' }, '📚 Lessons');
    const hud = h('div', { class: 'g-hud' }, prompt, h('div', { class: 'swf-hud-right' }, scoreStat, heartsStat, lessonsLink));

    const msg = h('div', { class: 'g-msg' }, 'Got it!');

    stage.append(style, canvas, hud, msg);
    const fit = fitCanvas(canvas);
    const ctx = canvas.getContext('2d');

    // ---- State ----
    const TOTAL_ROUNDS = 8;
    const MAX_HEARTS = 3;
    let phase = 'intro'; // intro | play | wait | over
    let rounds = 0;
    let score = 0;
    let hearts = MAX_HEARTS;
    let target = '';
    let wrongThisRound = 0;
    let deck = [];
    let deckIdx = 0;
    let tags = [];
    let particles = [];
    let clouds = [];
    let birds = [];
    let t = 0;
    let alive = true;
    let layer = null;
    let raf = 0;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); timers.push(id); };

    // ---- Backdrop pieces ----
    function buildSky() {
      const { w, h } = fit.state;
      clouds = [];
      for (let i = 0; i < 4; i++) {
        const cw = rand(w * 0.14, w * 0.26);
        clouds.push({
          x: rand(-cw, w), y: rand(h * 0.08, h * 0.42),
          w: cw, speed: rand(4, 11), puffs: Math.round(rand(3, 5)), seed: rand(0, 6),
        });
      }
      birds = [];
      for (let i = 0; i < 3; i++) {
        birds.push({ x: rand(0, w), y: rand(h * 0.14, h * 0.4), speed: rand(16, 30), phase: rand(0, 6), s: rand(7, 11) });
      }
    }
    buildSky();

    // ---- Round setup ----
    function shuffleDeck() {
      deck = shuffle(WORDS);
      deckIdx = 0;
    }
    shuffleDeck();

    function nextTarget() {
      if (deckIdx >= deck.length) shuffleDeck();
      let w = deck[deckIdx++];
      if (w === target && deck.length > 1) {
        if (deckIdx >= deck.length) shuffleDeck();
        w = deck[deckIdx++];
      }
      return w;
    }

    function makeTag(word, isTarget, p0) {
      const col = pick(TAG_COLORS);
      return {
        word, isTarget,
        dir: Math.random() < 0.5 ? 1 : -1,
        p: p0 != null ? p0 : 0,
        dur: 6.4, // set per round below
        yFrac: rand(0.04, 0.8),
        color: col,
        phase: rand(0, Math.PI * 2),
        state: 'fly', // fly | wrong | caught
        t: 0,
        _x: 0, _y: 0, _bw: 0, _bh: 0,
      };
    }

    function roundDuration() {
      return clamp(rand(6.6, 8.6) - rounds * 0.22, 4.8, 8.6);
    }

    function makeDistractor(exclude, p0) {
      let w = pick(WORDS);
      let guard = 0;
      while ((w === exclude || w === target) && guard++ < 30) w = pick(WORDS);
      const tag = makeTag(w, false, p0);
      tag.dur = roundDuration();
      return tag;
    }

    function startRound() {
      if (!alive) return;
      phase = 'play';
      wrongThisRound = 0;
      target = nextTarget();
      promptWord.textContent = target;
      const dur = roundDuration();
      // The target gets a slower, longer flight so young kids have time to find it.
      const targetDur = clamp(rand(9.5, 11.5) - rounds * 0.25, 7, 11.5);
      tags = [];
      // Target starts already on screen with plenty of flight time left.
      const targetTag = makeTag(target, true, rand(0.05, 0.24));
      targetTag.dur = targetDur;
      targetTag.color = pick(TAG_COLORS);
      tags.push(targetTag);
      // Distractors: some already on screen, some about to enter.
      const used = new Set([target]);
      const ySlots = shuffle([0.05, 0.22, 0.4, 0.58, 0.76]);
      for (let i = 0; i < 4; i++) {
        let d = makeDistractor(target, i < 2 ? rand(0.15, 0.75) : 0);
        let guard = 0;
        while (used.has(d.word) && guard++ < 30) d = makeDistractor(target, i < 2 ? rand(0.15, 0.75) : 0);
        used.add(d.word);
        d.yFrac = ySlots[i % ySlots.length] + rand(-0.03, 0.03);
        d.dur = dur * rand(0.85, 1.15);
        tags.push(d);
      }
      // Keep target above hills, inside the play band.
      targetTag.yFrac = clamp(targetTag.yFrac, 0.04, 0.62);
      updateHud();
      later(announce, 380);
    }

    function announce() {
      if (!alive || !target) return;
      speak(`Grab the word: ${target}.`, { rate: 0.85 });
    }

    function updateHud() {
      scoreEl.textContent = String(score);
      heartsEl.textContent = '❤️'.repeat(Math.max(0, hearts)) || '💔';
      scoreStat.classList.remove('g-shake');
      void scoreStat.offsetWidth;
    }

    function showMsg(text, kind) {
      msg.textContent = text;
      msg.className = 'g-msg show ' + (kind === 'good' ? 'g-msg--good' : kind === 'bad' ? 'g-msg--bad' : '');
      later(() => { msg.className = 'g-msg'; }, 950);
    }

    function shakeStage() {
      canvas.classList.remove('g-shake');
      void canvas.offsetWidth;
      canvas.classList.add('g-shake');
      later(() => canvas.classList.remove('g-shake'), 420);
    }

    function burst(x, y, color) {
      for (let i = 0; i < 26; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(60, 300);
        particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
          rot: rand(0, 6), vr: rand(-8, 8), size: rand(4, 9),
          color: Math.random() < 0.5 ? color : pick(['#FF5B2E', '#00BFA6', '#FFC83D', '#8B5CF6', '#38BDF8', '#F472B6', '#FFF8EF']),
          life: 0, max: rand(0.5, 0.9), shape: Math.random() < 0.35 ? 'star' : 'rect',
        });
      }
    }

    // ---- Events ----
    function onPointer(e) {
      if (phase !== 'play') return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      // Topmost (last drawn) first.
      for (let i = tags.length - 1; i >= 0; i--) {
        const tg = tags[i];
        if (tg.state !== 'fly') continue;
        if (Math.abs(px - tg._x) <= tg._bw / 2 + 8 && Math.abs(py - tg._y) <= tg._bh / 2 + 10) {
          tapTag(tg);
          return;
        }
      }
    }
    canvas.addEventListener('pointerdown', onPointer);

    hearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx('click');
      announce();
    });

    // ---- Tap handling ----
    function tapTag(tg) {
      if (phase !== 'play' || tg.state !== 'fly') return;
      if (tg.isTarget) {
        tg.state = 'caught';
        tg.t = 0;
        phase = 'wait';
        score += wrongThisRound === 0 ? 2 : 1;
        updateHud();
        scoreStat.classList.add('g-shake');
        sfx('correct');
        speak(`${target}!`, { rate: 0.88 });
        burst(tg._x, tg._y, tg.color.bg);
        confetti(stage, 26);
        showMsg(wrongThisRound === 0 ? 'Got it!' : 'Yes!', 'good');
        later(() => finishRound(true), 850);
      } else {
        tg.state = 'wrong';
        tg.t = 0;
        wrongThisRound++;
        hearts = Math.max(0, hearts - 1);
        updateHud();
        sfx('wrong');
        shakeStage();
        burst(tg._x, tg._y, '#9CA3AF');
        if (hearts <= 0) {
          phase = 'wait';
          showMsg("Out of hearts", 'bad');
          later(() => endGame(false), 900);
        } else {
          showMsg('Look again', 'bad');
          later(announce, 500);
        }
      }
    }

    function finishRound(caught) {
      if (!alive || phase === 'over') return;
      tags = [];
      phase = 'wait';
      rounds++;
      if (rounds >= TOTAL_ROUNDS) { endGame(true); return; }
      later(startRound, caught ? 120 : 650);
    }

    // ---- End screens ----
    function showPanel(won) {
      if (layer) layer.remove();
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, won ? '🪁' : '🌤️'),
        h('h3', { class: 'g-title' }, won ? 'Sky-high reader!' : 'Good flying!'),
        h('p', { class: 'g-text' }, won
          ? `You caught ${score} points of sight words. ${TOTAL_ROUNDS} rounds done!`
          : `You caught ${score} points before your hearts ran out.`),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: playAgain }, 'Play again')
      );
      layer = h('div', { class: 'g-layer' }, panel);
      stage.append(layer);
    }

    function endGame(won) {
      phase = 'over';
      if (opts.recordScore) opts.recordScore(score, TOTAL_ROUNDS);
      if (layer) layer.remove();
      layer = null;
      if (won) {
        sfx('win');
        confetti(stage, 90);
        speak('Great reading!', { rate: 0.9 });
      } else {
        sfx('lose');
      }
      showPanel(won);
    }

    function playAgain() {
      if (!alive) return;
      if (layer) { layer.remove(); layer = null; }
      rounds = 0; score = 0; hearts = MAX_HEARTS; wrongThisRound = 0;
      tags = []; particles = []; target = ''; promptWord.textContent = '';
      shuffleDeck();
      updateHud();
      sfx('click');
      startRound();
    }

    function showIntro() {
      const panel = h('div', { class: 'g-panel' },
        h('div', { class: 'g-panel-emoji' }, '🪁'),
        h('h3', { class: 'g-title swf-intro-title' }, 'Sight Word Flyer'),
        h('p', { class: 'g-text' }, 'Listen for the word. Tap the flying word tag that matches it. Catch 8 rounds to win. You have 3 hearts.'),
        h('button', { class: 'g-btn g-btn--tangerine', type: 'button', onclick: startFromIntro }, "Let's fly")
      );
      layer = h('div', { class: 'g-layer' }, panel);
      stage.append(layer);
    }

    function startFromIntro() {
      if (!alive) return;
      if (layer) { layer.remove(); layer = null; }
      sfx('click');
      startRound();
    }

    // ---- Update ----
    function update(dt) {
      if (phase === 'play') {
        for (const tg of tags) {
          if (tg.state === 'fly') {
            tg.p += dt / tg.dur;
            if (!tg.isTarget && tg.p > 1) {
              // Swap in a fresh distractor from the same edge.
              const fresh = makeDistractor(target, 0);
              fresh.yFrac = rand(0.04, 0.8);
              fresh.dir = tg.dir;
              fresh.dur = roundDuration();
              Object.assign(tg, fresh);
            }
          }
        }
        const tgt = tags.find((x) => x.isTarget);
        if (tgt && tgt.state === 'fly' && tgt.p > 1) {
          // The target flew off the edge.
          tgt.state = 'gone';
          hearts = Math.max(0, hearts - 1);
          updateHud();
          sfx('lose');
          showMsg('It got away!', 'bad');
          phase = 'wait';
          if (hearts <= 0) {
            later(() => endGame(false), 850);
          } else {
            later(() => finishRound(false), 850);
          }
        }
      } else if (phase === 'wait' || phase === 'over') {
        // Keep only cosmetic motion; tags stand still except bobbing.
      }
      for (const tg of tags) if (tg.state === 'caught' || tg.state === 'wrong') tg.t += dt;

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        p.vy += 620 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.life >= p.max) particles.splice(i, 1);
      }

      // Sky motion
      const { w } = fit.state;
      for (const c of clouds) {
        c.x += c.speed * dt;
        if (c.x - c.w > w + 40) c.x = -c.w - 20;
      }
      for (const b of birds) {
        b.x += b.speed * dt;
        if (b.x > w + 30) { b.x = -30; b.y = rand(fit.state.h * 0.12, fit.state.h * 0.42); }
      }
    }

    // ---- Draw ----
    function drawCloud(c) {
      const x = c.x, y = c.y, cw = c.w, base = cw * 0.22;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.ellipse(x, y, cw * 0.5, base, 0, 0, Math.PI * 2);
      for (let i = 0; i < c.puffs; i++) {
        const px = x - cw * 0.32 + (i / Math.max(1, c.puffs - 1)) * cw * 0.64;
        const r = base * (0.75 + 0.35 * Math.sin(i * 1.7 + c.seed));
        ctx.moveTo(px + r, y - base * 0.45);
        ctx.arc(px, y - base * 0.45, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }

    function drawSky() {
      const { w, h } = fit.state;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2F9BF0');
      g.addColorStop(0.5, '#9FD9FB');
      g.addColorStop(0.82, '#FFE9B8');
      g.addColorStop(1, '#FFD98F');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Sun with slow rays
      const sx = w * 0.84, sy = h * 0.18, sr = Math.max(30, Math.min(w, h) * 0.085);
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 3.1);
      glow.addColorStop(0, 'rgba(255,236,150,0.85)');
      glow.addColorStop(1, 'rgba(255,236,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.07);
      ctx.fillStyle = 'rgba(255,210,74,0.45)';
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(sr + 8, -5);
        ctx.lineTo(sr + 30 + (i % 2) * 10, 0);
        ctx.lineTo(sr + 8, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#FFD24A';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,15,58,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (const c of clouds) drawCloud(c);

      // Birds
      ctx.strokeStyle = 'rgba(28,15,58,0.55)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (const b of birds) {
        const flap = Math.sin(t * 6 + b.phase) * 0.5 + 0.5;
        const s = b.s;
        ctx.beginPath();
        ctx.moveTo(b.x - s, b.y - s * flap * 0.6);
        ctx.quadraticCurveTo(b.x - s * 0.4, b.y - s * 0.5, b.x, b.y);
        ctx.quadraticCurveTo(b.x + s * 0.4, b.y - s * 0.5, b.x + s, b.y - s * flap * 0.6);
        ctx.stroke();
      }

      // Back hill
      ctx.fillStyle = '#86D957';
      ctx.beginPath();
      ctx.moveTo(0, h);
      const hb = h * 0.8;
      for (let x = 0; x <= w + 18; x += 18) {
        ctx.lineTo(x, hb + Math.sin(x * 0.006 + 1.3) * h * 0.035 + Math.sin(x * 0.013) * h * 0.02);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      // Front hill
      ctx.fillStyle = '#4FBB48';
      ctx.beginPath();
      ctx.moveTo(0, h);
      const hb2 = h * 0.885;
      for (let x = 0; x <= w + 18; x += 18) {
        ctx.lineTo(x, hb2 + Math.sin(x * 0.008 + 0.4) * h * 0.028);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    function drawTag(tg) {
      const { w, h } = fit.state;
      const fs = clamp(w * 0.034, 18, 31);
      const font = `800 ${fs}px "Bricolage Grotesque", "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif`;
      ctx.font = font;
      const tw = ctx.measureText(tg.word).width;
      const padX = fs * 0.72;
      const bw = tw + padX * 2;
      const bh = fs * 1.9;
      const bandTop = Math.min(100, h * 0.18);
      const bandBot = Math.max(bandTop + 60, h * 0.74);
      const bob = Math.sin(t * 1.7 + tg.phase) * fs * 0.32;
      const y = bandTop + tg.yFrac * (bandBot - bandTop) + bob;
      const travel = w + bw + 70;
      const x = tg.dir > 0 ? (-bw / 2 - 35 + tg.p * travel) : (w + bw / 2 + 35 - tg.p * travel);
      tg._x = x; tg._y = y; tg._bw = bw; tg._bh = bh;

      if (tg.state === 'fly' && (x < -bw || x > w + bw)) return;

      let alpha = 1;
      let scale = 1;
      let rot = Math.sin(t * 2 + tg.phase) * 0.04;
      let bg = tg.color.bg;
      let fg = tg.color.fg;

      if (tg.state === 'wrong') {
        bg = '#9CA3AF';
        fg = '#1F2937';
        rot += Math.sin(tg.t * 34) * 0.09 * Math.max(0, 1 - tg.t * 1.6);
      }
      if (tg.state === 'caught') {
        const k = Math.min(1, tg.t / 0.28);
        scale = 1 + k * 0.3;
        alpha = Math.max(0, 1 - Math.max(0, tg.t - 0.2) / 0.35);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      // Kite tail with two bows
      ctx.strokeStyle = 'rgba(28,15,58,0.75)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, bh / 2 + 2);
      ctx.quadraticCurveTo(8 * Math.sin(t * 3 + tg.phase), bh / 2 + 16, 2, bh / 2 + 30);
      ctx.stroke();
      const bowY = bh / 2 + 30;
      ctx.fillStyle = tg.state === 'wrong' ? '#9CA3AF' : tg.color.bg;
      ctx.strokeStyle = '#1C0F3A';
      ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2, bowY);
        ctx.lineTo(2 + s * 10, bowY - 6);
        ctx.lineTo(2 + s * 10, bowY + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Hard shadow
      ctx.fillStyle = 'rgba(28,15,58,0.9)';
      roundRect(ctx, -bw / 2 + 5, -bh / 2 + 5, bw, bh, bh * 0.42);
      ctx.fill();
      // Tag body
      ctx.fillStyle = bg;
      roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh * 0.42);
      ctx.fill();
      ctx.strokeStyle = '#1C0F3A';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Word
      ctx.fillStyle = fg;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tg.word, 0, 1.5);

      // Small highlight glint on the tag
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, -bw / 2 + 9, -bh / 2 + 5, bw * 0.42, bh * 0.22, bh * 0.11);
      ctx.fill();

      ctx.restore();
    }

    function drawParticles() {
      for (const p of particles) {
        const a = Math.max(0, 1 - p.life / p.max);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'star') {
          starPath(ctx, 0, 0, p.size * 1.25);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
        }
        ctx.restore();
      }
    }

    function draw() {
      const { w, h, dpr } = fit.state;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawSky();
      // Distractors first, target on top, then finished tags so the caught pop is visible.
      const order = [...tags].sort((a, b) => Number(a.isTarget) - Number(b.isTarget));
      for (const tg of order) drawTag(tg);
      drawParticles();
    }

    // ---- Loop ----
    let last = 0;
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      t += dt;
      update(dt);
      draw();
    }

    showIntro();
    updateHud();
    raf = requestAnimationFrame(frame);

    // ---- Cleanup ----
    return function cleanup() {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      timers.length = 0;
      canvas.removeEventListener('pointerdown', onPointer);
      fit.dispose();
      stopSpeech();
      if (layer) { layer.remove(); layer = null; }
      style.remove();
    };
  },
};
