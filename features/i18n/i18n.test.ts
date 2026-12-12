import { test } from "node:test";
import assert from "node:assert/strict";
import { DICT } from "./dict";
import { LANGS } from "./langs";

test("every dictionary row has all eight Indian languages, in their own scripts", () => {
  const scripts: [number, RegExp][] = [
    [0, /[ऀ-ॿ]/], // Hindi
    [1, /[ఀ-౿]/], // Telugu
    [2, /[஀-௿]/], // Tamil
    [3, /[ಀ-೿]/], // Kannada
    [4, /[ഀ-ൿ]/], // Malayalam
    [5, /[ऀ-ॿ]/], // Marathi
    [6, /[ঀ-৿]/], // Bengali
    [7, /[઀-૿]/] // Gujarati
  ];
  assert.equal(LANGS.length, 9);
  for (const [en, row] of Object.entries(DICT)) {
    assert.equal(row.length, 8, en);
    for (const [col, script] of scripts) assert.match(row[col], script, `${en} in column ${col}`);
    if (en.includes("{0}")) for (const cell of row) assert.ok(cell.includes("{0}"), `${en}: ${cell}`);
  }
});
