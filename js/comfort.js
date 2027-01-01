// SenseAble Phonics — Reading comfort tools for every page.
// Bigger text, an easier font, calm mode (less motion) and read aloud.
// Choices are saved on this device, so they stay on the next page.
(function () {
  'use strict';
  var KEY = 'sa_comfort_v1';
  var root = document.documentElement;
  var prefs = { size: 'md', easy: false, calm: false };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved && typeof saved === 'object') {
      if (saved.size === 'lg' || saved.size === 'xl') prefs.size = saved.size;
      prefs.easy = Boolean(saved.easy);
      prefs.calm = Boolean(saved.calm);
    }
  } catch (e) {}

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {}
  }
  function apply() {
    root.setAttribute('data-comfort-size', prefs.size);
    root.classList.toggle('comfort-easy', prefs.easy);
    root.classList.toggle('comfort-calm', prefs.calm);
  }
  apply();

  var speaking = false;
  var queue = [];
  var timer = null;

  function stopReading() {
    speaking = false;
    queue = [];
    if (timer) { clearTimeout(timer); timer = null; }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    var b = document.getElementById('comfortRead');
    if (b) { b.textContent = '🔊 Read the page aloud'; b.setAttribute('aria-pressed', 'false'); }
  }

  function pickVoice() {
    try {
      var voices = window.speechSynthesis.getVoices() || [];
      return voices.find(function (v) { return /en-GB/i.test(v.lang) && /female|google|serena|kate/i.test(v.name); })
        || voices.find(function (v) { return /en-GB/i.test(v.lang); })
        || voices.find(function (v) { return /^en/i.test(v.lang); })
        || null;
    } catch (e) { return null; }
  }

  function nextChunk() {
    if (!speaking) return;
    var text = queue.shift();
    if (!text) { stopReading(); return; }
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      u.rate = 0.9;
      u.pitch = 1;
      var v = pickVoice();
      if (v) u.voice = v;
      u.onend = function () { timer = setTimeout(nextChunk, 260); };
      u.onerror = function () { timer = setTimeout(nextChunk, 260); };
      window.speechSynthesis.speak(u);
    } catch (e) { stopReading(); }
  }

  function readPage() {
    if (!window.speechSynthesis) return;
    if (speaking) { stopReading(); return; }
    var main = document.querySelector('main') || document.body;
    var nodes = main.querySelectorAll('h1, h2, h3, p, li, .ws-title, .ls-title');
    var text = '';
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.closest('.no-print') || n.closest('.game-modal') || n.closest('#comfortPanel')) continue;
      var t = (n.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      text += (text ? '. ' : '') + t;
    }
    if (!text) return;
    // Split into short chunks so speech starts at once and pauses feel natural.
    var chunks = [];
    var cur = '';
    var words = text.split(' ');
    for (var j = 0; j < words.length; j++) {
      if ((cur + ' ' + words[j]).length > 220 && cur) { chunks.push(cur); cur = words[j]; }
      else { cur = cur ? cur + ' ' + words[j] : words[j]; }
    }
    if (cur) chunks.push(cur);
    queue = chunks;
    speaking = true;
    var b = document.getElementById('comfortRead');
    if (b) { b.textContent = '⏹️ Stop reading'; b.setAttribute('aria-pressed', 'true'); }
    try { window.speechSynthesis.cancel(); } catch (e) {}
    nextChunk();
  }

  function makeButton(label, pressed, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'comfort-btn';
    b.textContent = label;
    if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', onClick);
    return b;
  }

  function build() {
    var openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.id = 'comfortOpen';
    openBtn.className = 'comfort-open';
    openBtn.setAttribute('aria-label', 'Reading comfort options');
    openBtn.setAttribute('aria-expanded', 'false');
    openBtn.innerHTML = '<b aria-hidden="true">Aa</b><span>Comfort</span>';

    var panel = document.createElement('div');
    panel.id = 'comfortPanel';
    panel.className = 'comfort-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Reading comfort options');

    var title = document.createElement('h2');
    title.textContent = 'Reading comfort';
    panel.appendChild(title);

    var sizeRow = document.createElement('div');
    sizeRow.className = 'comfort-row';
    var sizeLabel = document.createElement('span');
    sizeLabel.className = 'comfort-label';
    sizeLabel.textContent = 'Text size';
    sizeRow.appendChild(sizeLabel);
    var sizeBtns = document.createElement('div');
    sizeBtns.className = 'comfort-opts';
    var sizeVals = ['md', 'lg', 'xl'];
    var sizeNames = ['Normal', 'Big', 'Biggest'];
    sizeVals.forEach(function (val, i) {
      var btn = makeButton(sizeNames[i], prefs.size === val, function () {
        prefs.size = val; save(); apply();
        Array.prototype.forEach.call(sizeBtns.children, function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
      });
      sizeBtns.appendChild(btn);
    });
    sizeRow.appendChild(sizeBtns);
    panel.appendChild(sizeRow);

    var easyBtn = makeButton('Easy font', prefs.easy, function () {
      prefs.easy = !prefs.easy; save(); apply();
      easyBtn.setAttribute('aria-pressed', String(prefs.easy));
    });
    var calmBtn = makeButton('Calm mode', prefs.calm, function () {
      prefs.calm = !prefs.calm; save(); apply();
      calmBtn.setAttribute('aria-pressed', String(prefs.calm));
    });
    calmBtn.title = 'Calm mode turns off most motion and animation.';
    easyBtn.title = 'Easy font uses wide, clear letters with more space between them.';

    var toggles = document.createElement('div');
    toggles.className = 'comfort-row comfort-row--toggles';
    toggles.appendChild(easyBtn);
    toggles.appendChild(calmBtn);
    panel.appendChild(toggles);

    var readBtn = document.createElement('button');
    readBtn.type = 'button';
    readBtn.id = 'comfortRead';
    readBtn.className = 'comfort-btn comfort-btn--wide';
    readBtn.textContent = '🔊 Read the page aloud';
    readBtn.setAttribute('aria-pressed', 'false');
    readBtn.addEventListener('click', function () {
      if (speaking) { stopReading(); return; }
      readBtn.textContent = '⏹️ Stop reading';
      readBtn.setAttribute('aria-pressed', 'true');
      readPage();
    });
    panel.appendChild(readBtn);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'comfort-btn comfort-btn--wide comfort-close';
    closeBtn.textContent = 'Close';
    panel.appendChild(closeBtn);

    var note = document.createElement('p');
    note.className = 'comfort-note';
    note.textContent = 'Saved on this device. Made for readers who need a little extra help.';
    panel.appendChild(note);

    function setOpen(open) {
      panel.hidden = !open;
      openBtn.setAttribute('aria-expanded', String(open));
    }
    openBtn.addEventListener('click', function () { setOpen(panel.hidden); });
    closeBtn.addEventListener('click', function () { setOpen(false); openBtn.focus(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) { setOpen(false); openBtn.focus(); }
    });

    document.body.appendChild(openBtn);
    document.body.appendChild(panel);

    // Stop reading when the page is left or hidden.
    window.addEventListener('pagehide', stopReading);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopReading(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
