import type { Lang } from "./langs";

/**
 * Live translation of whatever is on screen. Every screen is written in English; this swaps the
 * words in place as they appear, and back again, without a reload and without touching the screens'
 * code. It runs on the page after React has drawn it (never during hydration) and only changes text
 * nodes and a few attributes (placeholder, aria-label, title), keeping the English source of each so
 * React's own updates and a language change are both handled. Text marked translate="no" (names,
 * phone numbers, amounts typed by people) is left alone; numbers and amounts never change.
 *
 * Words come from three places, best first: the hand-checked dictionaries (features/i18n/dict and
 * dict-site, shipped as one small file per language in features/i18n/words and loaded only when
 * someone picks that language), the shared translation cache (server/i18n, filled once per phrase
 * for everyone) and, on desktop Chrome, the browser's own on-device translator. Anything none of
 * them has stays English.
 */

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "KBD", "SAMP", "svg", "SVG", "MATH", "TITLE"]);
/** Elements whose text is what someone typed: only their placeholder and labels change. */
const TYPED = new Set(["TEXTAREA", "INPUT"]);
const ATTRS = ["placeholder", "aria-label", "title"] as const;
const LETTERS = /[A-Za-z]{2}/;
/** Names that stay as they are in every language (and are never sent to be translated). */
export const KEEP = new Set(["VyapaarMate", "VyapaarMate Business", "VyapaarMate team", "PSHR INNOVEX PRIVATE LIMITED", "PSHR INNOVEX PRIVATE LIMITED.", "Sri Sai Tiffins", "WhatsApp", "UPI", "Cashfree", "Meta"]);

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A number, amount, token or time inside a sentence: "₹185", "#142", "1,500", "4:30". */
const NUMBER = "([₹#]?\\s?[0-9][0-9,.:]*)";

// ---------------------------------------------------------------- words

type Words = Record<string, string>;
const LOADERS: Record<Exclude<Lang, "en">, () => Promise<{ default: Words }>> = {
  hi: () => import("./words/hi.json"),
  te: () => import("./words/te.json"),
  ta: () => import("./words/ta.json"),
  kn: () => import("./words/kn.json"),
  ml: () => import("./words/ml.json"),
  mr: () => import("./words/mr.json"),
  bn: () => import("./words/bn.json"),
  gu: () => import("./words/gu.json")
};
const loaded = new Map<Lang, Words>();

/** The hand-checked words for a language, fetched once (a few kilobytes) and kept. */
async function wordsFor(next: Lang): Promise<Words> {
  if (next === "en") return {};
  const have = loaded.get(next);
  if (have) return have;
  const words = await LOADERS[next]()
    .then((m) => m.default)
    .catch(() => ({}) as Words);
  loaded.set(next, words);
  return words;
}

let lang: Lang = "en";
const exact = new Map<string, string>();
let patterns: { re: RegExp; order: number[]; to: string }[] = [];
/** Words from the cache or the on-device translator for the current language. */
const extra = new Map<string, string>();

/** "{0} to {1}" matches "60 to 70"; each {n} is a number, and the translation may put them in another order. */
export function compile(en: string) {
  const order: number[] = [];
  const src = escapeRe(en).replace(/\\\{(\d)\\\}/g, (_, d: string) => {
    order.push(Number(d));
    return NUMBER;
  });
  return { re: new RegExp(`^${src}$`), order };
}

function setWords(words: Words) {
  exact.clear();
  patterns = [];
  extra.clear();
  for (const [en, to] of Object.entries(words)) {
    if (!to) continue;
    if (/\{\d\}/.test(en)) patterns.push({ ...compile(en), to });
    else exact.set(en, to);
  }
}

export function lookup(key: string): string | null {
  const hit = exact.get(key) ?? extra.get(key);
  if (hit) return hit;
  for (const p of patterns) {
    const m = p.re.exec(key);
    if (m) return p.to.replace(/\{(\d)\}/g, (all, d: string) => m[p.order.indexOf(Number(d)) + 1] ?? all);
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
  const target = lang === "en" || !key || !LETTERS.test(key) || KEEP.has(key) ? null : lookup(key);
  if (target === null) {
    run.forEach((n, i) => {
      if (written.has(n)) write(n, sources[i], sources[i]);
      written.delete(n);
      source.delete(n);
    });
    if (lang !== "en" && key && LETTERS.test(key) && !KEEP.has(key) && key.length <= 160) misses?.(key);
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
    const target = lang === "en" || !LETTERS.test(key) || KEEP.has(key) ? null : lookup(key);
    const next = target ?? src;
    if (target === null && lang !== "en" && LETTERS.test(key) && !KEEP.has(key) && key.length <= 160) misses?.(key);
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

let applying = 0;

/** Switches the page to a language as soon as its words are in (at once for English and after the first time). */
export async function apply(next: Lang) {
  const mine = ++applying;
  const words = await wordsFor(next);
  // Someone picked another language while these words were on their way.
  if (mine !== applying) return false;
  lang = next;
  setWords(words);
  document.documentElement.lang = next;
  if (document.body) {
    observer?.disconnect();
    doTree(document.body);
    observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  }
  return true;
}

/** Adds words learnt for the current language and redraws the page with them. */
export function learn(words: Record<string, string>, forLang: Lang) {
  if (forLang !== lang) return;
  let any = false;
  for (const [en, to] of Object.entries(words)) {
    if (to && !exact.has(en) && !KEEP.has(en)) {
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
