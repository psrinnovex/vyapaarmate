import { DICT } from "./dict";
import { SITE } from "./dict-site";
import { COLUMN, type Lang } from "./langs";

/**
 * One language's hand-checked words (the apps' dictionary and the website's), keyed by the English.
 * scripts/i18n/words.ts writes these to features/i18n/words/<lang>.json, the small file a browser
 * loads only when someone picks that language; i18n.test.ts checks the files are up to date.
 */
export function wordsOf(lang: Exclude<Lang, "en">): Record<string, string> {
  const col = COLUMN[lang];
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries({ ...DICT, ...SITE }).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) if (row[col]) out[en] = row[col];
  return out;
}
