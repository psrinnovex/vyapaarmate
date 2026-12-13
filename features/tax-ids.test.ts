import { test } from "node:test";
import assert from "node:assert/strict";
import { fssaiError, gstinCheckDigit, gstinError, gstinPlaceError, gstStatesOfPincode, panLegalError, panOfGstin } from "./tax-ids";

// A GSTIN whose last character is computed by the GST check-digit rule.
const body = "29AAACP1234Q1Z";
const valid = body + gstinCheckDigit(body);

test("a GSTIN passes only with its check digit", () => {
  assert.equal(gstinError(valid), null);
  assert.equal(gstinError(` ${valid.toLowerCase()} `), null);
  const wrong = body + (valid.endsWith("0") ? "1" : "0");
  assert.match(gstinError(wrong) ?? "", /last character/);
  // The official GST example number
  assert.equal(gstinError("27AAPFU0939F1ZV"), null);
});

test("a GSTIN's length, state and shape are checked first", () => {
  assert.match(gstinError("29AAACP1234Q1Z") ?? "", /15 characters/);
  assert.match(gstinError("99AAACP1234Q1Z5") ?? "", /state code/);
  assert.match(gstinError("29AAACP12345QZ5") ?? "", /doesn't look like a GSTIN/);
  assert.match(gstinError("") ?? "", /Enter your GSTIN/);
});

test("characters 3 to 12 of a GSTIN are the PAN", () => {
  assert.equal(panOfGstin(valid), "AAACP1234Q");
});

test("a company or LLP's PAN has the matching holder letter", () => {
  assert.equal(panLegalError("AAACP1234Q", "PSHR INNOVEX PRIVATE LIMITED"), null);
  assert.match(panLegalError("ABCPD1234E", "PSHR Innovex Pvt Ltd") ?? "", /company/);
  assert.match(panLegalError("ABCPD1234E", "Sai Foods Limited") ?? "", /company/);
  assert.equal(panLegalError("AAPFU0939F", "Green Leaf LLP"), null);
  assert.match(panLegalError("AAACP1234Q", "Green Leaf LLP") ?? "", /LLP/);
  // A proprietor's shop uses the owner's own PAN
  assert.equal(panLegalError("ABCPD1234E", "Sri Sai Tiffins (Proprietor: Venkata Ramana)"), null);
  // Nothing to compare yet
  assert.equal(panLegalError("", "Sai Foods Limited"), null);
  assert.equal(panLegalError("ABC", "Sai Foods Limited"), null);
});

test("an FSSAI number has 14 digits and starts with 1 or 2", () => {
  assert.equal(fssaiError("11221999000123"), null);
  assert.equal(fssaiError("2 1221 999 000123"), null);
  assert.match(fssaiError("31221999000123") ?? "", /starts with 1/);
  assert.match(fssaiError("1122199900012") ?? "", /14 digits/);
  assert.match(fssaiError("") ?? "", /FSSAI licence or registration/);
});

test("a pincode gives the GST states its first two digits can be in", () => {
  assert.deepEqual(gstStatesOfPincode("560001"), ["29"]);
  assert.deepEqual(gstStatesOfPincode("500081"), ["36"]);
  assert.deepEqual(gstStatesOfPincode("520001"), ["37"]);
  assert.deepEqual(gstStatesOfPincode("110001"), ["07"]);
  assert.deepEqual(gstStatesOfPincode("600001"), ["33", "34"]);
  assert.deepEqual(gstStatesOfPincode("403001"), ["27", "30"]);
  assert.equal(gstStatesOfPincode("56000"), null);
  assert.equal(gstStatesOfPincode("990001"), null);
});

test("a GSTIN from another state than the shop is caught", () => {
  assert.equal(gstinPlaceError(valid, "560001"), null);
  assert.match(gstinPlaceError("37" + valid.slice(2), "Shop 4, MG Road, Bengaluru 560001") ?? "", /Andhra Pradesh.*Karnataka/);
  assert.match(gstinPlaceError("37" + valid.slice(2), "Chennai 600001") ?? "", /Tamil Nadu or Puducherry/);
  assert.equal(gstinPlaceError("34" + valid.slice(2), "Puducherry 605001"), null);
  // Diu (362xxx) and Daman or Silvassa (396xxx) share pincode ranges with Gujarat
  assert.equal(gstinPlaceError("26" + valid.slice(2), "Fort Road, Diu 362520"), null);
  assert.equal(gstinPlaceError("26" + valid.slice(2), "Silvassa 396230"), null);
  assert.equal(gstinPlaceError(valid, ""), null);
  assert.equal(gstinPlaceError("", "560001"), null);
});
