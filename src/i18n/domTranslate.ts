/**
 * Whole-page Hindi translation.
 *
 * Most screens were written with English text inline. Rather than threading
 * t() through every component, this module translates the rendered page: it
 * walks text nodes and a few attributes, swaps known English phrases for the
 * Hindi in `HI` (exact match) or `HI_PATTERNS` (regex with captures), and
 * keeps watching the DOM so text React renders later is translated too.
 * Switching back to English restores every original string.
 *
 * Content inside an element marked `data-no-translate` (and form field values)
 * is never touched, so names, prices typed by users and similar data stay as-is.
 */
import type { HI as HiDict, HI_PATTERNS as HiPatterns } from './hi';

// The Hindi dictionary is large, so it is downloaded only when Hindi is first chosen.
let HI: typeof HiDict = {};
let HI_PATTERNS: typeof HiPatterns = [];
let HI_LC: Record<string, string> = {};
let loading: Promise<void> | null = null;
export const hindiReady = () => Object.keys(HI).length > 0;
export function loadHindi(): Promise<void> {
  loading ??= import('./hi').then((m) => {
    HI = m.HI; HI_PATTERNS = m.HI_PATTERNS;
    HI_LC = Object.fromEntries(Object.entries(HI).map(([k, v]) => [k.toLowerCase(), v]));
  });
  return loading;
}
/** Adds the Hindi of the dashboards, which the public website does not need to download. */
let office: Promise<void> | null = null;
export function loadOfficeHindi(): Promise<void> {
  office ??= Promise.all([loadHindi(), import('./hiOffice')]).then(([, m]) => {
    HI = { ...m.HI_OFFICE, ...HI };
    HI_LC = { ...Object.fromEntries(Object.entries(m.HI_OFFICE).map(([k, v]) => [k.toLowerCase(), v])), ...HI_LC };
    if (observer) walk(document.body);
  });
  return office;
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

/** English originals of nodes/attributes we changed, so English can be restored. */
const textOrig = new Map<Text, string>();
const textMine = new WeakMap<Text, string>();
const attrOrig = new Map<Element, Map<string, string>>();
const attrMine = new WeakMap<Element, Map<string, string>>();
const missing = new Set<string>();

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function matchPattern(s: string): string | null {
  for (const [re, rep] of HI_PATTERNS) {
    const m = s.match(re);
    if (m) return typeof rep === 'function' ? rep(m) : s.replace(re, rep);
  }
  return null;
}

export function translatePhrase(raw: string): string | null {
  if (!hindiReady()) return null;
  const s = norm(raw);
  if (!s || !/[A-Za-z]/.test(s)) return null;
  if (/[\u0900-\u097F]/.test(s) && !/[A-Za-z]{4,}/.test(s.replace(/\b(OTP|Google|3D|EMI|JCB|SMS|API|CSV|SBI|HDFC|PNB|BOB)\b/g, ''))) return null; // already Hindi
  const hit = HI[s] ?? HI_LC[s.toLowerCase()];
  if (hit !== undefined) return hit;
  // "A · B · C" — translate each known part
  if (s.includes(' · ')) {
    const parts = s.split(' · ');
    const tr = parts.map((p) => HI[p] ?? HI_LC[p.toLowerCase()] ?? matchPattern(p));
    if (tr.some((x) => x != null)) return parts.map((p, i) => tr[i] ?? p).join(' · ');
  }
  // "Label: value"
  const colon = s.match(/^([^:]{2,40}): (.+)$/);
  if (colon && (HI[colon[1]] ?? HI_LC[colon[1].toLowerCase()])) return `${HI[colon[1]] ?? HI_LC[colon[1].toLowerCase()]}: ${colon[2]}`;
  const pat = matchPattern(s);
  if (pat !== null) return pat;
  if (import.meta.env.DEV || (window as unknown as { __lwI18nDebug?: boolean }).__lwI18nDebug) missing.add(s);
  return null;
}

/** Keep the original leading/trailing spaces around the translated words. */
function withSpacing(raw: string, tr: string) {
  const lead = raw.match(/^\s*/)?.[0] ?? '';
  const trail = raw.match(/\s*$/)?.[0] ?? '';
  return lead + tr + trail;
}

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName) || e.hasAttribute('data-no-translate') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function doText(node: Text) {
  const cur = node.nodeValue ?? '';
  if (textMine.get(node) === cur) return; // our own write
  if (skipped(node.parentElement)) return;
  const tr = translatePhrase(cur);
  if (tr === null) { textOrig.delete(node); return; }
  textOrig.set(node, cur);
  if (textOrig.size > 4000) textOrig.forEach((_, n) => { if (!n.isConnected) textOrig.delete(n); });
  const next = withSpacing(cur, tr);
  textMine.set(node, next);
  node.nodeValue = next;
}

function doAttrs(el: Element) {
  // what is typed in a text box stays as it is, but its placeholder is translated
  if (el.tagName === 'TEXTAREA' ? el.hasAttribute('data-no-translate') || skipped(el.parentElement) : skipped(el)) return;
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur === null) continue;
    if (attrMine.get(el)?.get(a) === cur) continue;
    const tr = translatePhrase(cur);
    if (tr === null) continue;
    if (!attrOrig.has(el)) attrOrig.set(el, new Map());
    attrOrig.get(el)!.set(a, cur);
    if (!attrMine.has(el)) attrMine.set(el, new Map());
    attrMine.get(el)!.set(a, tr);
    el.setAttribute(a, tr);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { doText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (el.tagName === 'TEXTAREA') { doAttrs(el); return; }
  if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-no-translate')) return;
  doAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = tw.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text); else doAttrs(n as Element);
    n = tw.nextNode();
  }
}

let observer: MutationObserver | null = null;

let wanted = false;
export function startHindi() {
  wanted = true;
  if (observer) return;
  if (!hindiReady()) { void loadHindi().then(() => { if (wanted) startHindi(); }); return; }
  walk(document.body);
  observer = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') doText(m.target as Text);
      else if (m.type === 'attributes') doAttrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

export function stopHindi() {
  wanted = false;
  observer?.disconnect();
  observer = null;
  textOrig.forEach((orig, node) => { if (node.isConnected && textMine.get(node) === node.nodeValue) node.nodeValue = orig; });
  attrOrig.forEach((m, el) => { if (el.isConnected) m.forEach((orig, a) => { if (attrMine.get(el)?.get(a) === el.getAttribute(a)) el.setAttribute(a, orig); }); });
  textOrig.clear();
  attrOrig.clear();
}

/** Untranslated English seen while Hindi was on (development aid). */
export const missingPhrases = () => [...missing].sort();
(window as unknown as { __lwMissing?: () => string[] }).__lwMissing = missingPhrases;
