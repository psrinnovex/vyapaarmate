// Collects the English UI text of the web screens into features/i18n/catalog.json: the only phrases
// the shared translation cache (server/i18n) will translate, so people's names, notes and numbers
// never leave the app. Run after changing screens: node scripts/i18n/catalog.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const roots = ["screens", "features", "ui", "app"];
const skipDirs = new Set(["node_modules", ".next", "api", "legacy", "i18n", "landing"]);
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!skipDirs.has(name)) walk(path);
    // The demo's sample data (seed.ts) is shop content, like a real shop's own names: never sent.
    } else if (/\.tsx?$/.test(name) && !/\.test\./.test(name) && name !== "seed.ts") files.push(path);
  }
};
roots.forEach(walk);

/** Bits of code the text patterns can catch between tags: never sent to be translated. */
const CODE = /[{}<>=;`\\]|=>|&&|\|\||\$\{|\bclassName\b|^[a-z]+[A-Z]|^[\w.-]+\/[\w./-]+$|^https?:|^#|^\w+\.\w+\(|^["'),.:;\]]|[(\[]\s*["']|["']\s*[)\],]|\)\s*[:?]|[?:]\s*\(/;
/** Style values in object literals ("opacity 200ms ease", "0 auto"). */
const STYLE = /\b(bg|text|border|hover|ring|focus|shadow)-[a-z]|\b\d+(px|ms|s|rem|em|vw|vh|dvh|%)\b|\b(rgba?|var|cubic-bezier|translate[XY]?|minmax|repeat)\(|^(auto|none|flex|grid|block|inline|center|left|right|solid|bold|normal|nowrap|hidden|relative|absolute|fixed|sticky)\b/;

/** Object keys whose strings are code (class names, kinds, links), never words on screen. */
const NOT_WORDS = new Set(["className", "class", "cls", "tone", "kind", "variant", "icon", "id", "key", "href", "src", "type", "mode", "role", "area", "slug", "tbl", "op", "by", "lang", "art", "accent", "tint", "color", "background", "font", "fontFamily", "transition", "animation", "display", "position", "match", "keys", "path", "route", "event", "method", "pay", "status_code", "words", "alert", "done", "info", "pending", "ink", "neutral", "counter"]);

const found = new Set();
const keep = (raw, prose = false) => {
  const text = raw.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\\'/g, "'").replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 160) return;
  if (!/[A-Za-z]{2}/.test(text) || /^[(\d]/.test(text) || CODE.test(text)) return;
  // A string in an object literal counts only when it reads like words a person sees.
  if (prose && (STYLE.test(text) || !(/^[A-Z]/.test(text) || /^[a-z][a-z'-]* [a-z]/.test(text)) || /^[a-z0-9_.:-]+$/.test(text))) return;
  found.add(text);
};
for (const file of files) {
  const src = readFileSync(file, "utf8");
  // JSX text between tags
  for (const m of src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) keep(m[1]);
  // Text props
  for (const m of src.matchAll(/\b(?:placeholder|label|title|aria-label|hint|sub|text|action|big)=\s*["']([^"'{}]+)["']/g)) keep(m[1]);
  // Words in data: { title: "…", text: "…", q: "…", status: "…" } and the like
  for (const m of src.matchAll(/\b([A-Za-z]\w*):\s*"((?:[^"\\]|\\.){2,160})"/g)) if (!NOT_WORDS.has(m[1])) keep(m[2], true);
  // Messages
  for (const m of src.matchAll(/\b(?:toast|fail)\(\s*"([^"]+)"/g)) keep(m[1]);
}
const list = [...found].sort();
writeFileSync("features/i18n/catalog.json", JSON.stringify(list, null, 0) + "\n");
console.log(`${list.length} phrases in features/i18n/catalog.json`);
