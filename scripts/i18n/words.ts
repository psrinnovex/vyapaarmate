// Writes features/i18n/words/<lang>.json from the hand-checked dictionaries (features/i18n/dict and
// dict-site). Run after changing them: npx tsx scripts/i18n/words.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { COLUMN } from "../../features/i18n/langs";
import { wordsOf } from "../../features/i18n/words";

mkdirSync("features/i18n/words", { recursive: true });
for (const lang of Object.keys(COLUMN) as (keyof typeof COLUMN)[]) {
  const words = wordsOf(lang);
  writeFileSync(`features/i18n/words/${lang}.json`, `${JSON.stringify(words, null, 1)}\n`);
  console.log(`${lang}: ${Object.keys(words).length} phrases`);
}
