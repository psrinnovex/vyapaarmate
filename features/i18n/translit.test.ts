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

test("initials are read out letter by letter, the way signboards write them", () => {
  assert.equal(transliterate("PSHR INNOVEX", "te"), "పీఎస్‌హెచ్ఆర్ ఇన్నోవెక్స్");
  assert.equal(transliterate("Pshr Innovex", "te"), "పీఎస్‌హెచ్ఆర్ ఇన్నోవెక్స్", "a word with no vowel is initials whatever its case");
  assert.equal(transliterate("PSHR INNOVEX", "kn"), "ಪೀಎಸ್‌ಹೆಚ್ಆರ್ ಇನ್ನೋವೆಕ್ಸ್");
  assert.equal(transliterate("PSHR", "hi"), "पीएसएचआर");
  assert.equal(transliterate("S.V. Stores", "te"), "ఎస్.వీ. స్టోర్స్");
  assert.equal(transliterate("ABC Stores", "te"), "ఏబీసీ స్టోర్స్", "short capitals in a mixed-case name");
  assert.equal(transliterate("KFC", "te"), "కేఎఫ్‌సీ");
  assert.equal(transliterate("SRI SAI TIFFINS", "te"), "శ్రీ సాయి టిఫిన్స్", "a name typed in capitals still reads as words");
  assert.equal(transliterate("Dr. Reddy Clinic", "te"), "డా. రెడ్డి క్లినిక్");
  assert.equal(transliterate("Sampath Tiffins", "te"), "సంపత్ టిఫిన్స్", "th is the soft t");
});
