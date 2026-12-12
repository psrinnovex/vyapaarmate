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
    } else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(path);
  }
};
roots.forEach(walk);

const found = new Set();
const keep = (raw) => {
  const text = raw.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 160) return;
  if (!/[A-Za-z]{2}/.test(text) || /^[(\d]/.test(text) || /[{}<>=;]|=>|\$\{|\bclassName\b|^[a-z]+[A-Z]|^[\w.-]+\/[\w./-]+$|^https?:|^#|^\w+\.\w+\(/.test(text)) return;
  found.add(text);
};
for (const file of files) {
  const src = readFileSync(file, "utf8");
  // JSX text between tags
  for (const m of src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) keep(m[1]);
  // Text props
  for (const m of src.matchAll(/\b(?:placeholder|label|title|aria-label|hint|sub|text|action|big)=\s*["']([^"'{}]+)["']/g)) keep(m[1]);
  for (const m of src.matchAll(/\b(?:placeholder|label|title|hint|sub|text|action|big|what|name):\s*"([^"{}]+)"/g)) keep(m[1]);
  // Messages
  for (const m of src.matchAll(/\b(?:toast|fail)\(\s*"([^"]+)"/g)) keep(m[1]);
}
const list = [...found].sort();
writeFileSync("features/i18n/catalog.json", JSON.stringify(list, null, 0) + "\n");
console.log(`${list.length} phrases in features/i18n/catalog.json`);
