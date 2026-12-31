// Procedural sound effects and speech.
// Sound effects are made in code with Web Audio.
// Speech uses the Google UK English Female voice through /api/tts.

let ctx = null;

function getCtx() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch (e) {
    return null;
  }
}

export function unlockAudio() {
  getCtx();
}

export function tone(freq, dur = 0.12, opts = {}) {
  const { type = 'sine', vol = 0.16, delay = 0, slideTo = null } = opts;
  const a = getCtx();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.04);
}

export function noise(dur = 0.2, opts = {}) {
  const { vol = 0.12, delay = 0, freq = 1200 } = opts;
  const a = getCtx();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

const SFX = {
  click: () => tone(620, 0.06, { type: 'triangle', vol: 0.12 }),
  pop: () => { tone(420, 0.09, { type: 'sine', vol: 0.2, slideTo: 900 }); noise(0.07, { vol: 0.05, freq: 2200 }); },
  correct: () => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.15, delay: i * 0.07 })); },
  wrong: () => { tone(196, 0.2, { type: 'sawtooth', vol: 0.09, slideTo: 130 }); tone(155, 0.24, { type: 'sawtooth', vol: 0.07, delay: 0.1, slideTo: 110 }); },
  shoot: () => { tone(880, 0.12, { type: 'square', vol: 0.06, slideTo: 180 }); noise(0.1, { vol: 0.07, freq: 1500 }); },
  bounce: () => tone(540, 0.05, { type: 'square', vol: 0.07 }),
  whoosh: () => noise(0.35, { vol: 0.06, freq: 600 }),
  win: () => { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.16, delay: i * 0.1 })); },
  lose: () => { [392, 329.6, 261.6, 196].forEach((f, i) => tone(f, 0.28, { type: 'sawtooth', vol: 0.08, delay: i * 0.14 })); },
  tick: () => tone(1200, 0.03, { type: 'square', vol: 0.05 }),
  star: () => { tone(1318.5, 0.1, { type: 'sine', vol: 0.12 }); tone(1760, 0.16, { type: 'sine', vol: 0.1, delay: 0.06 }); },
};

export function sfx(name) {
  const fn = SFX[name];
  if (!fn) return;
  try { fn(); } catch (e) {}
}

// ---- Speech: the Google UK English Female voice ---------------------------
// Every line is spoken with the en-GB Google voice. The audio comes from our
// own /api/tts route (cached at the edge), so the voice is the same on every
// browser and phone. If that route is not reachable, we fall back to the
// browser's own UK female voice.
let speakToken = 0;
const ttsCache = new Map();
let ttsSource = null;

function stopTts() {
  if (ttsSource) {
    try { ttsSource.onended = null; ttsSource.stop(); } catch (e) {}
    try { ttsSource.disconnect(); } catch (e) {}
    ttsSource = null;
  }
}

function loadTts(text) {
  if (ttsCache.has(text)) return ttsCache.get(text);
  const job = (async () => {
    try {
      const a = getCtx();
      if (!a) return null;
      const res = await fetch('/api/tts?text=' + encodeURIComponent(text));
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      return await new Promise((resolve) => {
        try { a.decodeAudioData(buf, resolve, () => resolve(null)); } catch (e) { resolve(null); }
      });
    } catch (e) {
      return null;
    }
  })();
  ttsCache.set(text, job);
  if (ttsCache.size > 80) ttsCache.delete(ttsCache.keys().next().value);
  return job;
}

// Fallback only: the browser's own speech with a UK female voice.
let voice = null;
const UK_FEMALE = [
  /Google UK English Female/i,
  /Microsoft (Libby|Sonia|Hazel|Maisie|Susan)/i,
  /^Serena/i,
  /^Kate/i,
  /^Stephanie/i,
  /^Martha/i,
  /^(Flo|Sandy|Shelley|Grandma) \(English \(United Kingdom\)\)/i,
  /English \(United Kingdom\)/i,
];
const MALE_VOICE = /^(Daniel|Eddy|Reed|Rocko|Grandpa|Oliver|Arthur|Thomas|Ryan|Google UK English Male|Microsoft (Ryan|George|Thomas))/i;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  try {
    const all = window.speechSynthesis.getVoices() || [];
    if (!all.length) return null;
    const google = all.find(v => /Google UK English Female/i.test(v.name || ''));
    if (google) { voice = google; return voice; }
    const uk = all.filter(v => /^en[-_]GB/i.test(v.lang || ''));
    const pool = uk.length ? uk : all.filter(v => (v.lang || '').toLowerCase().startsWith('en'));
    const female = pool.filter(v => !MALE_VOICE.test(v.name || ''));
    for (const re of UK_FEMALE) {
      const found = female.find(v => re.test(v.name || ''));
      if (found) { voice = found; return voice; }
    }
    voice = female[0] || pool[0] || null;
    return voice;
  } catch (e) {
    return null;
  }
}
function browserSpeak(text, rate, pitch) {
  if (!('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    u.lang = v && /^en/i.test(v.lang || '') ? v.lang : 'en-GB';
    u.rate = rate;
    u.pitch = pitch;
    u.volume = 1;
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

export function speak(text, opts = {}) {
  const { rate = 0.92, pitch = 1.1 } = opts;
  const line = String(text).replace(/\s+/g, ' ').trim();
  if (!line) return;
  const token = ++speakToken;
  stopTts();
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
  loadTts(line).then((buffer) => {
    if (token !== speakToken) return;
    const a = getCtx();
    if (buffer && a) {
      try {
        const src = a.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = Math.max(0.72, Math.min(1.2, rate));
        src.connect(a.destination);
        src.onended = () => { if (ttsSource === src) ttsSource = null; };
        ttsSource = src;
        src.start();
        return;
      } catch (e) {}
    }
    browserSpeak(line, rate, pitch);
  });
}

export function stopSpeech() {
  speakToken++;
  stopTts();
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try { window.speechSynthesis.addEventListener('voiceschanged', () => { voice = null; }); } catch (e) {}
}
