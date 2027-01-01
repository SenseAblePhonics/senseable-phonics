// Checks that every inline <script> in the root HTML pages has its sha256 hash in _headers CSP.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

// Pass a folder to check built pages, e.g. `node scripts/check-csp.mjs dist`.
const root = resolve(process.argv[2] || process.cwd());
const headers = readFileSync(join(root, '_headers'), 'utf8');
const cspLine = headers.split('\n').find((l) => /Content-Security-Policy:/i.test(l)) || '';
const scriptSrc = (cspLine.match(/script-src([^;]*)/) || ['', ''])[1];
const listed = new Set([...scriptSrc.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]));

const missing = [];
const used = new Set();
function htmlPages(dir, prefix = '') {
  const out = [];
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    if (f.isDirectory()) {
      if (prefix === '' && f.name === 'blog') out.push(...htmlPages(join(dir, f.name), 'blog/'));
      continue;
    }
    if (f.name.endsWith('.html')) out.push(prefix + f.name);
  }
  return out;
}
const pages = htmlPages(root);
for (const page of pages) {
  const html = readFileSync(join(root, page), 'utf8');
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const hash = createHash('sha256').update(m[2], 'utf8').digest('base64');
    used.add(hash);
    if (!listed.has(hash)) missing.push(`${page}: sha256-${hash}`);
  }
}

if (missing.length) {
  console.error('CSP hashes missing from _headers:\n' + missing.join('\n'));
  process.exit(1);
}
const unused = [...listed].filter((h) => !used.has(h));
if (unused.length) {
  console.error('CSP hashes in _headers with no matching inline script:\n' + unused.map((h) => 'sha256-' + h).join('\n'));
  process.exit(1);
}
console.log(`CSP hashes OK (${listed.size} hashes match ${pages.length} pages).`);
