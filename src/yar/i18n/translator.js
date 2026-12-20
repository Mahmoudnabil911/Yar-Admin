// DOM-level UI translator: when English is active, Arabic interface strings found in the
// EN table are swapped for English (text nodes + placeholder/aria-label/title/alt).
// Originals are kept so switching back to Arabic restores them exactly. Form values and
// user-entered content are never touched.
import { EN } from './en';

const norm = s => s.replace(/\s+/g, ' ').trim();
const exact = new Map();
const patterns = [];
for (const [ar, en] of Object.entries(EN)) {
  if (ar.includes('{0}')) {
    const esc = norm(ar)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\\\{(\d+)\\\}/g, '(.+?)');
    patterns.push([new RegExp(`^${esc}$`), en]);
  } else exact.set(norm(ar), en);
}
// JSX frequently places a dynamic value in the same text node as its Arabic label
// (for example, "آخر نشاط: {date}"). Exact-only lookup misses the entire node.
// Keep a longest-first list of complete multiword labels so those labels can be
// translated in mixed text without translating arbitrary short substrings.
const partial = [...exact.entries()]
  .filter(([ar]) => (ar.length >= 7 && /\s/.test(ar)) || (ar.length >= 3 && /[^\u0600-\u06FF\s]/.test(ar)))
  .sort(([a], [b]) => b.length - a.length)
  .map(([ar, en]) => {
    const source = ar.split(' ').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    return [new RegExp(`(?<![\\u0600-\\u06FF])${source}(?![\\u0600-\\u06FF])`, 'g'), en];
  });
const partialPatterns = patterns.map(([re, en]) => [new RegExp(re.source.replace(/^\^|\$$/g, ''), 'g'), en]);
const AR = /[\u0600-\u06FF]/;

export function translateString(value) {
  if (!value || !AR.test(value)) return null;
  const key = norm(value);
  let hit = exact.get(key);
  if (hit === undefined) {
    const mPunc = key.match(/^(.+?)\s*([·:،,\.\-\–\—])\s*$/);
    if (mPunc) {
      const baseHit = exact.get(mPunc[1]);
      if (baseHit !== undefined) {
        const sep = mPunc[2] === '،' ? ',' : (mPunc[2] === '·' ? '·' : mPunc[2]);
        hit = `${baseHit} ${sep}`;
      }
    }
  }
  if (hit !== undefined) {
    const lead = value.match(/^\s*/)[0];
    const trail = value.match(/\s*$/)[0];
    return lead + hit + trail;
  }
  for (const [re, en] of patterns) {
    const m = key.match(re);
    if (m) {
      let res = en;
      for (let i = 1; i < m.length; i++) {
        const arg = m[i];
        const transArg = exact.get(norm(arg)) ?? arg;
        res = res.replace(new RegExp(`\\{${i - 1}\\}`, 'g'), transArg);
      }
      const lead = value.match(/^\s*/)[0];
      const trail = value.match(/\s*$/)[0];
      return lead + res + trail;
    }
  }
  let result = value;
  for (const [re, en] of partial) result = result.replace(re, en);
  for (const [re, en] of partialPatterns) {
    result = result.replace(re, (...args) => {
      const captures = args.slice(1, -2);
      return captures.reduce((text, arg, i) => text.replace(new RegExp(`\\{${i}\\}`, 'g'), exact.get(norm(arg)) ?? arg), en);
    });
  }
  return result === value ? null : result;
}

/** Programmatic helper for strings we render ourselves (toasts, errors). */
export function tr(value, lang) {
  if (typeof value !== 'string') return value;
  if (lang !== 'en') return value;
  return translateString(value) ?? value;
}

/**
 * Resolve a value stored before render (toast / confirm dialog) in the
 * language current at display time. Accepts an { ar, en } pair or a plain
 * string (Arabic strings go through the dictionary in English).
 */
export function localized(value, lang) {
  if (value && typeof value === 'object') {
    return (lang === 'ar' ? value.ar : value.en) || value.ar || value.en || '';
  }
  return tr(value ?? '', lang);
}

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
// Hardening (phase 1): `data-no-translate` is respected on every path
// (initial walk, added nodes, characterData, attributes); originals are
// stored together with the exact translated output we produced, so a node
// React later reuses for different content is never "restored" to stale
// Arabic, and our own mutations are recognised and ignored.
const origText = new WeakMap(); // node -> { orig, translated }
const origAttr = new WeakMap(); // el -> { [attr]: { orig, translated } }
let observer = null;
let active = false;

const DEV = typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV);
const warned = new Set();
function warnMissing(value) {
  if (!DEV) return;
  const key = norm(value);
  if (!key || !AR.test(key) || warned.has(key) || warned.size >= 200) return;
  warned.add(key);
  console.warn(`[i18n] No English translation for: ${key}`);
}

function isProtected(node) {
  const el = node.nodeType === 3 ? node.parentElement : node;
  if (!el) return true;
  if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEXTAREA') return true;
  return Boolean(el.closest?.('[data-no-translate]'));
}

function doText(node) {
  if (isProtected(node)) return;
  const current = node.nodeValue;
  const saved = origText.get(node);
  if (saved && current === saved.translated) return; // our own mutation
  const t = translateString(current);
  if (t !== null && t !== current) {
    origText.set(node, { orig: current, translated: t });
    node.nodeValue = t;
  } else {
    // React changed this node to content we do not translate: forget the
    // old original so switching back cannot resurrect stale Arabic.
    if (saved) origText.delete(node);
    warnMissing(current);
  }
}
function doEl(el) {
  if (isProtected(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute?.(a);
    if (!v) continue;
    const m = origAttr.get(el) || {};
    if (m[a] && v === m[a].translated) continue; // our own mutation
    const t = translateString(v);
    if (t !== null && t !== v) {
      m[a] = { orig: v, translated: t };
      origAttr.set(el, m);
      el.setAttribute(a, t);
    } else if (m[a]) {
      delete m[a];
      if (Object.keys(m).length) origAttr.set(el, m); else origAttr.delete(el);
      warnMissing(v);
    }
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || isProtected(root)) return;
  doEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) doText(n);
    else doEl(n);
  }
}
function restore(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) {
      const saved = origText.get(n);
      // Only restore nodes still showing exactly what we wrote; anything
      // React changed since then keeps its current content.
      if (saved && n.nodeValue === saved.translated) n.nodeValue = saved.orig;
      if (saved) origText.delete(n);
    } else if (origAttr.has(n)) {
      for (const [a, saved] of Object.entries(origAttr.get(n))) {
        if (n.getAttribute(a) === saved.translated) n.setAttribute(a, saved.orig);
      }
      origAttr.delete(n);
    }
  }
}

export function setTranslation(lang) {
  if (typeof document === 'undefined') return;
  const root = document.body;
  if (lang === 'en') {
    // Re-walk even when already active: content rendered while the
    // observer was off (or before it attached) must still be translated.
    walk(root);
    if (!active) {
      active = true;
      observer = new MutationObserver(muts => {
        for (const m of muts) {
          if (m.type === 'characterData') doText(m.target);
          else if (m.type === 'attributes') doEl(m.target);
          else m.addedNodes.forEach(walk);
        }
      });
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
  } else if (active) {
    active = false;
    observer?.disconnect();
    observer = null;
    restore(root);
  }
}
