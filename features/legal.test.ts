import { test } from "node:test";
import assert from "node:assert/strict";
import { FOUNDING } from "./billing/plans";
import { legalText, type LegalDoc } from "./legal";

const DOCS: LegalDoc[] = ["privacy", "terms", "seller", "refunds"];
const words = (doc: LegalDoc) =>
  legalText(doc)
    .sections.flatMap((s) => [s.heading, ...s.paras, ...(s.list ?? []), ...(s.after ?? [])])
    .join("\n");

test("every legal page has headed sections with words, and anchors in order", () => {
  for (const doc of DOCS) {
    const page = legalText(doc);
    assert.ok(page.title && page.lead, doc);
    page.sections.forEach((s, i) => {
      assert.equal(s.id, `s${i}`);
      assert.ok(s.heading.trim(), `${doc} ${s.id}`);
      assert.ok(s.paras.length + (s.list?.length ?? 0) > 0, `${doc} ${s.heading}`);
    });
  }
});

test("the free period and complaint times match the product", () => {
  assert.equal(FOUNDING.months, 3);
  assert.match(words("seller"), /Pro plan free for 3 calendar months/);
  assert.match(words("seller"), /invoice for ₹0/);
  for (const doc of DOCS) assert.doesNotMatch(words(doc), /six months|180 days/, doc);
  for (const doc of ["privacy", "terms", "refunds"] as const) assert.match(words(doc), /reply within 24 hours and resolve the complaint within 15 days/);
  assert.match(words("privacy"), /within the 90 days the rules allow/);
});

test("the terms carry the rules the IT Rules ask every platform to publish, and the consumer law escape hatch", () => {
  const terms = words("terms");
  for (const rule of [/harmful to children/, /impersonates another person/, /sovereignty of India/, /software virus/, /violates any law in force/]) assert.match(terms, rule);
  assert.match(terms, /consumer commission under the Consumer Protection Act, 2019/);
  assert.match(terms, /does not limit liability|limits liability that the law does not allow/);
});

test("no page promises that nothing can go wrong", () => {
  for (const doc of DOCS) assert.doesNotMatch(words(doc), /no risk|never be liable|not be in danger|guarantee/i, doc);
});
