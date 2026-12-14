import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DICT, type Row } from "./dict";
import { SITE_PARTS } from "./dict-site";
import { compile, KEEP } from "./engine";
import { COLUMN, LANGS } from "./langs";
import { wordsOf } from "./words";

const SCRIPTS: [number, RegExp][] = [
  [0, /[ऀ-ॿ]/], // Hindi
  [1, /[ఀ-౿]/], // Telugu
  [2, /[஀-௿]/], // Tamil
  [3, /[ಀ-೿]/], // Kannada
  [4, /[ഀ-ൿ]/], // Malayalam
  [5, /[ऀ-ॿ]/], // Marathi
  [6, /[ঀ-৿]/], // Bengali
  [7, /[઀-૿]/] // Gujarati
];
const ALL: [string, Record<string, Row>][] = [["DICT", DICT], ...Object.entries(SITE_PARTS)];
const holes = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();

test("every dictionary row has all eight Indian languages, in their own scripts", () => {
  assert.equal(LANGS.length, 9);
  for (const [, dict] of ALL) {
    for (const [en, row] of Object.entries(dict)) {
      assert.equal(row.length, 8, en);
      for (const [col, script] of SCRIPTS) assert.match(row[col], script, `${en} in column ${col}`);
    }
  }
});

test("numbers in a phrase ({0}, {1}) are kept in every language", () => {
  for (const [, dict] of ALL) {
    for (const [en, row] of Object.entries(dict)) for (const cell of row) assert.equal(holes(cell), holes(en), `${en}: ${cell}`);
  }
});

test("no phrase is written twice, and names that stay as they are have no row", () => {
  const seen = new Map<string, string>();
  for (const [part, dict] of ALL) {
    for (const en of Object.keys(dict)) {
      assert.ok(!seen.has(en), `${en} is in both ${seen.get(en)} and ${part}`);
      assert.ok(!KEEP.has(en), `${en} is a name that stays as it is`);
      seen.set(en, part);
    }
  }
});

test("phrases with numbers match what the screens show, with the numbers moved where each language puts them", () => {
  const check = (en: string, shown: string, values: string[]) => {
    const m = compile(en).re.exec(shown);
    assert.ok(m, `${en} should match ${shown}`);
    assert.deepEqual(m?.slice(1), values);
  };
  check("{0} to {1}", "140 to 160", ["140", "160"]);
  check("{0} today", "₹9,145 today", ["₹9,145"]);
  check("UPI for {0}", "UPI for #142", ["#142"]);
  check("About {0} each + GST", "About ₹0.12 each + GST", ["₹0.12"]);
  check("Founding 100: Pro free for three months. {0} places left in Bengaluru, {1} in Andhra Pradesh", "Founding 100: Pro free for three months. 37 places left in Bengaluru, 12 in Andhra Pradesh", ["37", "12"]);
  assert.equal(compile("{0} to {1}").re.exec("from 9 am"), null);
});

test("the per-language files the browser loads are up to date with the dictionaries", () => {
  for (const lang of Object.keys(COLUMN) as (keyof typeof COLUMN)[]) {
    const file = JSON.parse(readFileSync(new URL(`./words/${lang}.json`, import.meta.url), "utf8")) as Record<string, string>;
    assert.deepEqual(file, wordsOf(lang), `features/i18n/words/${lang}.json is stale: run npx tsx scripts/i18n/words.ts`);
  }
});
