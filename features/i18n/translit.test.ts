import { test } from "node:test";
import assert from "node:assert/strict";
import { transliterate } from "./translit";

test("shop names come out in their signboard script", () => {
  assert.equal(transliterate("Sri Sai Tiffins", "te"), "శ్రీ సాయి టిఫిన్స్");
  assert.equal(transliterate("Sri Sai Tiffins", "kn"), "ಶ್ರೀ ಸಾಯಿ ಟಿಫಿನ್ಸ್");
  assert.equal(transliterate("Sri Sai Tiffins", "hi"), "श्री साई टिफिन्स");
  assert.equal(transliterate("Ganesh Kirana Stores", "te"), "గణేష్ కిరాణా స్టోర్స్");
  assert.equal(transliterate("Venkat Tiffin Centre", "te"), "వెంకట్ టిఫిన్ సెంటర్");
  assert.equal(transliterate("Ramesh General Stores", "hi"), "रमेश जनरल स्टोर्स");
  assert.equal(transliterate("Krishna Sweets", "kn"), "ಕೃಷ್ಣ ಸ್ವೀಟ್ಸ್");
});

test("digits and marks stay as they are", () => {
  assert.equal(transliterate("Tea Point 2", "te"), "టీ పాయింట్ 2");
  assert.equal(transliterate("  ", "te"), "");
});
