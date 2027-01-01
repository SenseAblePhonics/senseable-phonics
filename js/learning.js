// Small learning helpers shared by the games and the member area.
// - praise(): varied growth-mindset cheers (praise the effort, not just "smart").
// - recordTry() / trickyLetters(): remember which letters a child finds hard,
//   so practice can focus on them (spaced, focused review).
// Evidence: process praise, gentle error feedback, explicit sound-letter links
// and short, repeated practice are the moves that help early readers most.

import { pick } from './kit.js';

export const PRAISE = [
  'Yay!', 'Super!', 'Hooray!', 'You got it!', 'High five!', 'Well done!',
  'You worked hard!', 'Great trying!', 'You found it!', 'Brilliant!',
  'Look at you go!', 'You are a reading star!', 'Nice listening!', 'So clever!',
];

export const ENCOURAGE = [
  'Almost! Listen again.', 'Good try! Listen again.', 'Nearly! You can do it.', 'Let us try again together.',
];

export function praise() { return pick(PRAISE); }
export function encourage() { return pick(ENCOURAGE); }

const KEY = 'sa_mastery_v1';

function readAll() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (e) { return {}; }
}

function writeAll(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
}

// Count a try for a letter. `ok` is true for a right answer, false for a miss.
// `weight` lets a game score harder moments (e.g. a first-try answer) more.
export function recordTry(letter, ok, weight = 1) {
  const l = String(letter || '').toUpperCase();
  if (!/^[A-Z]$/.test(l)) return;
  const all = readAll();
  const row = all[l] && typeof all[l] === 'object' ? all[l] : { ok: 0, miss: 0 };
  if (ok) row.ok = (Number(row.ok) || 0) + weight;
  else row.miss = (Number(row.miss) || 0) + weight;
  all[l] = row;
  writeAll(all);
}

// Letters to practice next: most misses first, then letters with fewest wins.
export function trickyLetters(n = 3) {
  const all = readAll();
  const rows = Object.entries(all)
    .map(([l, r]) => ({ l, ok: Number(r && r.ok) || 0, miss: Number(r && r.miss) || 0 }))
    .filter((r) => /^[A-Z]$/.test(r.l));
  if (!rows.length) return [];
  rows.sort((a, b) => (b.miss - a.miss) || (a.ok - b.ok) || a.l.localeCompare(b.l));
  const withMiss = rows.filter((r) => r.miss > 0);
  return (withMiss.length ? withMiss : rows.slice().reverse()).slice(0, n).map((r) => r.l);
}

// Clear saved tries (used by the Letter Lab reset, so the two stay in step).
export function resetMastery() { writeAll({}); }
