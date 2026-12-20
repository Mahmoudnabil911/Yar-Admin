// i18n coverage guard (phase 0). Static scan, no dependencies:
//   node scripts/i18n-audit.mjs [--list]
// Reports duplicate dictionary keys (fails), and counts Arabic UI strings
// covered by the EN dictionary / t(ar,en) pairs / {ar,en} pairs vs partial
// or uncovered. Counts are approximate (strings built by concatenation are
// not seen whole); the trend is what matters — uncovered must not grow.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const AR = /[\u0600-\u06FF]/;
const norm = s => s.replace(/\s+/g, ' ').trim();
const unescape = s => s.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');

// --- dictionary ---
const enSrc = readFileSync(join(ROOT, 'src/yar/i18n/en.js'), 'utf8');
const entryRe = /^[ \t]*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*:\s*\n?[ \t]*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/gm;
const entries = [];
for (const m of enSrc.matchAll(entryRe)) entries.push([unescape(m[1] ?? m[2] ?? ''), unescape(m[3] ?? m[4] ?? '')]);
const seenKeys = new Map();
for (const [k] of entries) seenKeys.set(k, (seenKeys.get(k) || 0) + 1);
const duplicates = [...seenKeys].filter(([, c]) => c > 1).map(([k]) => k);
const EN = new Map(entries.map(([k, v]) => [norm(k), v])); // last wins, like JS
const patterns = [...EN.keys()].filter(k => k.includes('{0}'));
const partialKeys = [...EN.keys()]
  .filter(k => !k.includes('{0}') && ((k.length >= 7 && k.includes(' ')) || (k.length >= 3 && /[^\u0600-\u06FF\s]/.test(k))))
  .sort((a, b) => b.length - a.length);

function classify(s) {
  const n = norm(s);
  if (EN.has(n)) return 'covered';
  const m = n.match(/^(.+?)\s*([·:،,.\-–—])\s*$/);
  if (m && EN.has(m[1])) return 'covered';
  for (const p of patterns) {
    const rx = new RegExp('^' + norm(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\d+)\\\}/g, '(.+?)') + '$');
    if (rx.test(n)) return 'covered';
  }
  for (const k of partialKeys) if (n.includes(k)) return 'partial';
  return 'uncovered';
}

// --- source scan ---
const strRe = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/gs;
const jsxRe = />([^<>{}]+)</g;
const stats = {};
const perFile = new Map();
const uncovered = new Map();
function bump(scope, c) { stats[`${scope}:${c}`] = (stats[`${scope}:${c}`] || 0) + 1; }

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    if (!/\.(js|jsx|ts|tsx)$/.test(name)) continue;
    const rel = relative(ROOT, path);
    if (rel === 'src/yar/i18n/en.js' || rel.includes('routeTree.gen') || rel.startsWith('src/test/')) continue;
    const src = readFileSync(path, 'utf8');
    const seen = new Map();
    for (const m of src.matchAll(strRe)) {
      const raw = m[1] ?? m[2] ?? m[3] ?? '';
      if (!AR.test(raw)) continue;
      const s = unescape(raw).replace(/\$\{[^}]*\}/g, '{0}');
      if (!AR.test(s)) continue;
      const before = src.slice(Math.max(0, m.index - 12), m.index);
      const isPair = /(?:^|[^\w$])t\(\s*$/.test(before) || /\bar:\s*$/.test(before);
      const key = norm(s);
      if (isPair || !seen.has(key)) seen.set(key, isPair ? 't' : seen.get(key) ?? null);
    }
    for (const m of src.matchAll(jsxRe)) {
      if (!AR.test(m[1])) continue;
      const s = norm(m[1]);
      if (s.length >= 2 && !seen.has(s)) seen.set(s, null);
    }
    const scope = rel.startsWith('src/yar/services/') ? 'services'
      : rel.startsWith('src/yar/') ? 'yar' : 'other';
    const fc = {};
    for (const [s, kind] of seen) {
      const c = kind === 't' ? 't' : classify(s);
      fc[c] = (fc[c] || 0) + 1;
      bump(scope, c);
      if (c === 'uncovered') {
        if (!uncovered.has(s)) uncovered.set(s, new Set());
        uncovered.get(s).add(rel);
      }
    }
    if (Object.keys(fc).length) perFile.set(rel, fc);
  }
}
walk(join(ROOT, 'src'));

console.log(`en.js entries=${entries.length} unique=${seenKeys.size} duplicate_keys=${duplicates.length} pattern_keys=${patterns.length}`);
for (const scope of ['yar', 'services', 'other']) {
  console.log(`${scope}: covered=${stats[`${scope}:covered`] || 0} partial=${stats[`${scope}:partial`] || 0} uncovered=${stats[`${scope}:uncovered`] || 0} t-pairs=${stats[`${scope}:t`] || 0}`);
}
console.log('\nTop files by uncovered:');
for (const [rel, fc] of [...perFile].sort((a, b) => (b[1].uncovered || 0) - (a[1].uncovered || 0)).slice(0, 15)) {
  if (!fc.uncovered) continue;
  console.log(`  ${fc.uncovered} uncovered, ${fc.partial || 0} partial  ${rel}`);
}
if (process.argv.includes('--list')) {
  console.log('\nUncovered strings (by file count):');
  for (const [s, files] of [...uncovered].sort((a, b) => b[1].size - a[1].size || a[0].length - b[0].length)) {
    console.log(`${files.size}\t${s}`);
  }
}
if (duplicates.length) {
  console.error(`\nFAIL: ${duplicates.length} duplicate dictionary keys (last one silently wins):`);
  for (const k of duplicates.slice(0, 20)) console.error(`  ${k}`);
  process.exit(1);
}
