// Fill lesson counts and lesson names in the built pages from the lesson data,
// plus the section, game, program and letter counts.
// Source of truth: db/lessons.sql, grouped by the same code the site uses
// (js/manual-data.js for programs, units and the placement guide,
// js/learn-data.js for Learn sections, js/kit.js for letters and clue words,
// js/games/*.js for the arcade games).
//
// It replaces {{...}} tokens in index.html, learn.html and teacher.html,
// then rewrites the inline-script hashes in <outDir>/_headers, because a count in
// JSON-LD changes the script hash when the lesson list changes.
//
// Usage: node scripts/sync-lessons.mjs [dist]   (default: dist)
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.argv[2] || join(root, 'dist'));
const PAGES = ['index.html', 'learn.html', 'teacher.html'];

if (!existsSync(outDir)) throw new Error(`sync-lessons: output folder not found: ${outDir}`);

// Load the site's own lesson-grouping modules in Node. They are plain browser
// modules with no imports, so a temporary .mjs copy is enough to import them.
const tmp = mkdtempSync(join(tmpdir(), 'senseable-lessons-'));
try {
  for (const rel of ['js/kit.js', 'js/manual-data.js', 'js/learn-data.js']) {
    copyFileSync(join(root, rel), join(tmp, rel.split('/').pop().replace(/\.js$/, '.mjs')));
  }
  var { LETTERS, LETTER_BY_CHAR } = await import(pathToFileURL(join(tmp, 'kit.mjs')).href);
  var { PROGRAMS, programForLesson, unitsWithLessons, lessonsForProgram, placementGuideNames } = await import(pathToFileURL(join(tmp, 'manual-data.mjs')).href);
  var { LEARN_SECTIONS, sectionForLesson } = await import(pathToFileURL(join(tmp, 'learn-data.mjs')).href);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// ---- Read db/lessons.sql ----------------------------------------------------
function unescapeSql(s) {
  return s.replace(/''/g, "'").replace(/\\(.)/g, '$1');
}
const sql = readFileSync(join(root, 'db/lessons.sql'), 'utf8');
const lessons = [];
for (const line of sql.split('\n')) {
  const m = line.match(/INSERT INTO lessons \(wp_id, title, sort, section\) VALUES \((\d+),'((?:[^'\\]|\\.|'')*)',(\d+),'((?:[^'\\]|\\.|'')*)'\);/);
  if (!m) continue;
  lessons.push({ id: Number(m[1]), title: unescapeSql(m[2]), sort: Number(m[3]), section: unescapeSql(m[4]) });
}
lessons.sort((a, b) => a.sort - b.sort);
if (!lessons.length) throw new Error('sync-lessons: no lesson rows found in db/lessons.sql');

const programLessons = lessons.filter((l) => programForLesson(l));
if (!programLessons.length) throw new Error('sync-lessons: db/lessons.sql has no program lessons');

// ---- Helpers ---------------------------------------------------------------
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escJson = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const joinAnd = (items) => (items.length <= 1 ? items.join('') : items.length === 2 ? `${items[0]} and ${items[1]}` : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

// ---- Build the token values ------------------------------------------------
const tokens = {};
const count = (id) => lessonsForProgram(lessons, id).length;
const byProgram = {};
for (const p of PROGRAMS) byProgram[p.id] = lessonsForProgram(lessons, p.id);

tokens.LESSON_TOTAL = String(programLessons.length);
tokens.LESSON_BASIC = String(count('basic'));
tokens.LESSON_MID = String(count('mid'));
tokens.LESSON_ADV = String(count('advanced'));
const placementNames = placementGuideNames(lessons);
tokens.LESSON_BASIC_FIRST = placementNames.basicFirst;
tokens.LESSON_BASIC_VOWELS = placementNames.basicVowels;
tokens.LESSON_MID_FIRST = placementNames.midFirst;
tokens.LESSON_ADV_FIRST = placementNames.advFirst;

// Counts for the home, Learn and Teacher pages, from the same data the site uses.
const numWord = (n) => (['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'][n] || String(n));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const gameCount = readdirSync(join(root, 'js/games')).filter((f) => f.endsWith('.js')).length;
const sectionCount = LEARN_SECTIONS.length;
const programCount = PROGRAMS.length;
const letterCount = LETTERS.length;
tokens.COUNT_SECTIONS = String(sectionCount);
tokens.WORD_SECTIONS_CAP = cap(numWord(sectionCount));
tokens.COUNT_GAMES = String(gameCount);
tokens.WORD_GAMES_CAP = cap(numWord(gameCount));
tokens.COUNT_PROGRAMS = String(programCount);
tokens.WORD_PROGRAMS = numWord(programCount);
tokens.WORD_PROGRAMS_CAP = cap(numWord(programCount));
tokens.COUNT_LETTERS = String(letterCount);

// Learn-path sections: titles and the lesson names inside each section.
for (const s of LEARN_SECTIONS) {
  const key = s.id.toUpperCase();
  const secLessons = programLessons.filter((l) => sectionForLesson(l) === s.id);
  tokens[`LESSON_SECTION_${key}_TITLE`] = escHtml(s.title);
  tokens[`LESSON_SECTION_${key}_JSON`] = escJson(s.title);
  // The Big Review section has no lessons of its own, so it has no name list.
  if (secLessons.length) tokens[`LESSON_LEARN_${key}_NAMES`] = escHtml(joinAnd(secLessons.map((l) => l.title)));
}

// Teacher manual scope-and-sequence chips, from PROGRAMS units.
const chipLabel = (lesson) => {
  const m = /^Letter ([A-Z])$/.exec(lesson.title || '');
  const clue = m && LETTER_BY_CHAR[m[1]];
  return clue ? `${lesson.title} · ${clue.word}` : lesson.title;
};
for (const p of PROGRAMS) {
  const groups = unitsWithLessons(p, byProgram[p.id]);
  const extra = groups.find((g) => g.name === 'More practice');
  if (extra) {
    throw new Error(`sync-lessons: ${p.name} has ${extra.lessons.length} lesson(s) not in a manual unit (${extra.lessons.map((l) => l.title).join(', ')}). Add them to a unit in js/manual-data.js.`);
  }
  groups.forEach((g, i) => {
    tokens[`LESSON_CHIPS_${p.id.toUpperCase()}_${i}`] = g.lessons.map((l) => `<span>${escHtml(chipLabel(l))}</span>`).join('');
  });
}

// ---- Fill the pages --------------------------------------------------------
const used = new Set();
for (const page of PAGES) {
  const file = join(outDir, page);
  if (!existsSync(file)) throw new Error(`sync-lessons: missing page ${page} in ${outDir}`);
  const before = readFileSync(file, 'utf8');
  const after = before.replace(/\{\{([A-Z][A-Z0-9_]+)\}\}/g, (all, name) => {
    if (!(name in tokens)) throw new Error(`${page}: unknown token {{${name}}}`);
    used.add(name);
    return tokens[name];
  });
  if (/\{\{[A-Z][A-Z0-9_]+\}\}/.test(after)) throw new Error(`${page}: a token was left unfilled`);
  writeFileSync(file, after);
}
const unused = Object.keys(tokens).filter((k) => !used.has(k));
if (unused.length) throw new Error(`sync-lessons: tokens not used in any page: ${unused.map((k) => '{{' + k + '}}').join(', ')}`);

// ---- Keep CSP inline-script hashes in step with the pages ------------------
const headersPath = join(outDir, '_headers');
if (!existsSync(headersPath)) throw new Error(`sync-lessons: missing _headers in ${outDir}`);
let headers = readFileSync(headersPath, 'utf8');
const hashes = new Set();
function builtPages(dir, prefix = '') {
  const out = [];
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    if (f.isDirectory()) {
      if (prefix === '' && f.name === 'blog') out.push(...builtPages(join(dir, f.name), 'blog/'));
      continue;
    }
    if (f.name.endsWith('.html')) out.push(prefix + f.name);
  }
  return out;
}
for (const page of builtPages(outDir)) {
  const html = readFileSync(join(outDir, page), 'utf8');
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) hashes.add(createHash('sha256').update(m[2], 'utf8').digest('base64'));
}
if (!hashes.size) throw new Error('sync-lessons: no inline scripts found to hash');
let changed = false;
headers = headers.replace(/(script-src\s+)([^;\n]*)/, (all, lead, body) => {
  const keep = body.split(/\s+/).filter((t) => t && !/^'sha256-/.test(t));
  const next = [...[...hashes].sort().map((h) => `'sha256-${h}'`), ...keep].join(' ');
  if (next !== body.trim()) changed = true;
  return lead + next;
});
if (changed) writeFileSync(headersPath, headers);

console.log(`Lessons synced: ${tokens.LESSON_TOTAL} total (${tokens.LESSON_BASIC} Basic, ${tokens.LESSON_MID} Mid-Level, ${tokens.LESSON_ADV} Advanced), ${tokens.COUNT_SECTIONS} sections, ${tokens.COUNT_GAMES} games, ${tokens.COUNT_PROGRAMS} programs, ${tokens.COUNT_LETTERS} letters into ${PAGES.join(', ')}${changed ? '; CSP hashes updated' : ''}.`);
