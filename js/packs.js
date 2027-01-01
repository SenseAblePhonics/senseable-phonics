// SenseAble Phonics — printable packs page.
// Four skill packs. Each pack has a free sample you can view and print.
// The full pack opens to print after a one-time payment on Stripe.
import { $, h } from './kit.js';
import { PACKS, packById } from './pack-data.js';

const view = $('#packsView');
const printArea = $('#packPrint');
const STORE_KEY = 'sa_packs_v1';
const params = new URLSearchParams(location.search);
const state = { owned: loadOwned(), busy: '', notice: null };

function loadOwned() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    return new Set(Array.isArray(list) ? list : []);
  } catch (e) {
    return new Set();
  }
}

function saveOwned() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...state.owned])); } catch (e) {}
}

function money(cents) {
  return '$' + (cents / 100).toFixed(2);
}

function printSheets(sheets) {
  printArea.replaceChildren(...sheets);
  document.body.classList.add('pack-printing');
  const clean = () => {
    document.body.classList.remove('pack-printing');
    printArea.replaceChildren();
    window.removeEventListener('afterprint', clean);
  };
  window.addEventListener('afterprint', clean);
  window.print();
  setTimeout(() => { if (document.body.classList.contains('pack-printing')) clean(); }, 1500);
}

async function api(path, opts = {}) {
  try {
    const res = await fetch('/api/' + path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, status: res.status, data: data || {} };
  } catch (e) {
    return { ok: false, status: 0, data: {} };
  }
}

async function buy(pack) {
  if (state.busy) return;
  state.busy = pack.id;
  render();
  const res = await api('pack-checkout', { method: 'POST', body: { pack: pack.id } });
  if (res.ok && res.data.url) {
    window.location.assign(res.data.url);
    return;
  }
  state.busy = '';
  state.notice = { type: 'err', text: res.data.error || 'Could not open the payment page. Please try again.' };
  render();
}

async function checkThanks() {
  const packId = params.get('pack') || '';
  const sid = params.get('session_id') || '';
  if (!params.get('thanks') || !sid) return;
  const res = await api('pack-session?session_id=' + encodeURIComponent(sid));
  if (res.ok && res.data.paid) {
    const id = res.data.pack || packId;
    const pack = packById(id);
    if (pack) {
      state.owned.add(id);
      saveOwned();
      state.notice = { type: 'ok', text: `Thank you! Your ${pack.name} is open. Tap “Print the full pack” to print it or save it as a PDF.` };
      cleanUrl();
      render();
      return;
    }
  }
  state.notice = { type: 'err', text: 'We could not see your payment yet. If you paid, wait a minute and reload this page, or email info@senseable.com and we will help.' };
  render();
}

function cleanUrl() {
  try { history.replaceState(null, '', location.pathname + '#packs'); } catch (e) {}
}

function packCard(pack) {
  const owned = state.owned.has(pack.id);
  const count = pack.sheets.length;
  const buyLabel = state.busy === pack.id ? 'Opening the payment page…' : `Buy pack · ${money(pack.price)}`;
  const actions = h('div', { class: 'pack-actions' },
    owned
      ? h('button', { class: 'btn btn--coral', type: 'button', onclick: () => printSheets(pack.sheets) }, '🖨️ Print the full pack')
      : h('button', {
          class: 'btn btn--coral', type: 'button', disabled: Boolean(state.busy),
          onclick: () => buy(pack),
        }, buyLabel),
    h('button', {
      class: 'btn btn--white', type: 'button',
      onclick: () => printSheets([pack.sample]),
    }, '🖨️ Print free sample')
  );
  return h('article', { class: 'pack-card' + (owned ? ' is-owned' : ''), style: `--tint:${pack.tint};--ink-c:${pack.ink}` },
    owned ? h('span', { class: 'pack-owned' }, '✓ Your pack') : null,
    h('span', { class: 'pack-emoji', 'aria-hidden': 'true' }, pack.emoji),
    h('h2', null, pack.name),
    h('p', { class: 'pack-meta' }, `${count} printable sheets · one-time ${money(pack.price)}`),
    h('p', { class: 'pack-blurb' }, pack.blurb),
    h('ul', { class: 'pack-list' }, ...pack.inside.map((x) => h('li', null, x))),
    h('p', { class: 'pack-sample-note' }, `Free sample: ${pack.sampleTitle}`),
    actions,
    h('details', { class: 'pack-preview' },
      h('summary', null, '👀 Look at the free sample'),
      h('div', { class: 'pack-preview-sheet' }, pack.sample)
    )
  );
}

function render() {
  view.classList.remove('mb-loading');
  const nodes = [];

  if (state.notice) {
    nodes.push(h('p', { class: 'pack-notice pack-notice--' + state.notice.type, role: 'status' }, state.notice.text));
  }

  nodes.push(h('div', { class: 'pack-grid' }, ...PACKS.map(packCard)));

  nodes.push(h('div', { class: 'pack-help mb-card' },
    h('h2', null, 'How packs work'),
    h('ul', null,
      h('li', null, 'Every pack is a set of printable one-page sheets, made for A4 or Letter paper.'),
      h('li', null, 'Look at the free sample and print it before you buy. Tap a pack to see what is inside.'),
      h('li', null, 'The buy button opens Stripe’s secure payment page. It is a one-time payment. No plan. No renewals.'),
      h('li', null, 'After you pay, you come back here. Tap “Print the full pack”. You can also save it as a PDF in your print box.'),
      h('li', null, 'Print as often as you like for your own children or your own class. Please do not share the files with others.'),
      h('li', null, 'Need help? Email info@senseable.com.')
    )
  ));

  view.replaceChildren(...nodes);
}

(async () => {
  if (params.get('cancel')) {
    state.notice = { type: 'err', text: 'Payment was cancelled. No money was taken. Your free samples are still here.' };
  }
  render();
  await checkThanks();
})();
