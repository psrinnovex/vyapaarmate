import { COLUMN, type Lang } from "./langs";
import { DICT } from "./dict";

/**
 * Live translation of whatever is on screen. Every screen is written in English; this swaps the
 * words in place as they appear, and back again, without a reload and without touching the screens'
 * code. It runs on the page after React has drawn it (never during hydration) and only changes text
 * nodes and a few attributes (placeholder, aria-label, title), keeping the English source of each so
 * React's own updates and a language change are both handled. Text marked translate="no" (names,
 * phone numbers, amounts typed by people) is left alone; numbers and amounts never change.
 *
 * Words come from three places, best first: the hand-checked dictionary (features/i18n/dict), the
 * shared translation cache (server/i18n, filled once per phrase for everyone) and, on desktop
 * Chrome, the browser's own on-device translator. Anything none of them has stays English.
 */

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "KBD", "SAMP", "svg", "SVG", "MATH", "TITLE"]);
/** Elements whose text is what someone typed: only their placeholder and labels change. */
const TYPED = new Set(["TEXTAREA", "INPUT"]);
const ATTRS = ["placeholder", "aria-label", "title"] as const;
const LETTERS = /[A-Za-z]{2}/;

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------- words

let lang: Lang = "en";
const exact = new Map<string, string>();
let patterns: { re: RegExp; to: string }[] = [];
/** Words from the cache or the on-device translator for the current language. */
const extra = new Map<string, string>();

function load(next: Lang) {
  exact.clear();
  patterns = [];
  extra.clear();
  if (next === "en") return;
  const col = COLUMN[next];
  for (const [en, row] of Object.entries(DICT)) {
    const to = row[col];
    if (!to) continue;
    if (en.includes("{0}")) {
      const re = new RegExp(`^${escapeRe(en).replace("\\{0\\}", "([₹#]?\\s?[0-9][0-9,.:]*)")}$`);
      patterns.push({ re, to });
    } else exact.set(en, to);
  }
}

export function lookup(key: string): string | null {
  const hit = exact.get(key) ?? extra.get(key);
  if (hit) return hit;
  for (const p of patterns) {
    const m = p.re.exec(key);
    if (m) return p.to.replace("{0}", m[1]);
  }
  return null;
}

// ---------------------------------------------------------------- the page

const source = new WeakMap<Text, string>();
const written = new WeakMap<Text, string>();
const attrSource = new WeakMap<Element, Record<string, string>>();
const attrWritten = new WeakMap<Element, Record<string, string>>();
let misses: ((key: string) => void) | null = null;

function blocked(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.getAttribute("translate") === "no" || e.classList.contains("notranslate") || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

/** The English behind a text node: what we replaced, or what React wrote since. */
function sourceOf(node: Text): string {
  const value = node.nodeValue ?? "";
  if (written.has(node) && written.get(node) === value) return source.get(node) ?? value;
  written.delete(node);
  source.delete(node);
  return value;
}

function write(node: Text, value: string, from: string) {
  if (node.nodeValue !== value) node.nodeValue = value;
  source.set(node, from);
  written.set(node, value);
}

/** Adjacent text nodes ("3" + " items") are read and replaced as one phrase. */
function runRun(run: Text[]) {
  const sources = run.map(sourceOf);
  const whole = sources.join("");
  const key = norm(whole);
  const target = lang === "en" || !key || !LETTERS.test(key) ? null : lookup(key);
  if (target === null) {
    run.forEach((n, i) => {
      if (written.has(n)) write(n, sources[i], sources[i]);
      written.delete(n);
      source.delete(n);
    });
    if (lang !== "en" && key && LETTERS.test(key) && key.length <= 160) misses?.(key);
    return;
  }
  const lead = /^\s*/.exec(whole)![0];
  const trail = /\s*$/.exec(whole)![0];
  run.forEach((n, i) => write(n, i === 0 ? `${lead}${target}${trail}` : "", sources[i]));
}

function doAttrs(el: Element) {
  for (const name of ATTRS) {
    if (!el.hasAttribute(name)) continue;
    const value = el.getAttribute(name) ?? "";
    const wrote = attrWritten.get(el)?.[name];
    const src = wrote !== undefined && wrote === value ? (attrSource.get(el)?.[name] ?? value) : value;
    const key = norm(src);
    const target = lang === "en" || !LETTERS.test(key) ? null : lookup(key);
    const next = target ?? src;
    if (target === null && lang !== "en" && LETTERS.test(key) && key.length <= 160) misses?.(key);
    if (next !== value) el.setAttribute(name, next);
    attrSource.set(el, { ...(attrSource.get(el) ?? {}), [name]: src });
    attrWritten.set(el, { ...(attrWritten.get(el) ?? {}), [name]: next });
  }
}

/** One element's own text (its direct text children) and attributes. */
function doElement(el: Element) {
  if (TYPED.has(el.tagName)) return doAttrs(el);
  let run: Text[] = [];
  for (let child = el.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 3) run.push(child as Text);
    else {
      if (run.length) runRun(run);
      run = [];
    }
  }
  if (run.length) runRun(run);
  doAttrs(el);
}

function doTree(root: Element) {
  if (blocked(root)) return;
  doElement(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      const e = n as Element;
      return SKIP.has(e.tagName) || e.getAttribute("translate") === "no" || e.classList.contains("notranslate") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) doElement(n as Element);
}

// ---------------------------------------------------------------- running

let observer: MutationObserver | null = null;

function handle(records: MutationRecord[]) {
  const elements = new Set<Element>();
  const trees = new Set<Element>();
  for (const r of records) {
    if (r.type === "characterData") {
      const p = (r.target as Text).parentElement;
      if (p) elements.add(p);
    } else if (r.type === "attributes") {
      elements.add(r.target as Element);
    } else {
      if (r.target.nodeType === 1) elements.add(r.target as Element);
      r.addedNodes.forEach((n) => {
        if (n.nodeType === 1) trees.add(n as Element);
      });
    }
  }
  for (const t of trees) if (t.isConnected) doTree(t);
  for (const e of elements) if (e.isConnected && !trees.has(e) && !blocked(e)) doElement(e);
  // Our own writes queue records too; they are no-ops and are dropped here.
  observer?.takeRecords();
}

/** Starts watching the page (once). Text changes are handled before the browser paints. */
export function start(onMiss: (key: string) => void) {
  misses = onMiss;
  if (observer || typeof MutationObserver === "undefined") return;
  observer = new MutationObserver(handle);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

/** Switches the page to a language now. */
export function apply(next: Lang) {
  lang = next;
  load(next);
  document.documentElement.lang = next;
  if (document.body) {
    observer?.disconnect();
    doTree(document.body);
    observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  }
}

/** Adds words learnt for the current language and redraws the page with them. */
export function learn(words: Record<string, string>, forLang: Lang) {
  if (forLang !== lang) return;
  let any = false;
  for (const [en, to] of Object.entries(words)) {
    if (to && !exact.has(en)) {
      extra.set(en, to);
      any = true;
    }
  }
  if (any && document.body) {
    observer?.disconnect();
    doTree(document.body);
    observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  }
}

export const currentLang = () => lang;
