import assert from "node:assert/strict";
import { test } from "node:test";
import { People, scrub } from "./privacy";

test("phone numbers, emails, UPI IDs and long ID numbers are hidden before anything leaves for the model", () => {
  assert.equal(scrub("call 9876543210 or +91 98765 43210 or 098765-43210"), "call [phone] or [phone] or [phone]");
  assert.equal(scrub("mail ravi.k@gmail.com, pay ravi@okaxis"), "mail [email], pay [UPI ID]");
  assert.equal(scrub("aadhaar 1234 5678 9012, card 4111-1111-1111-1111, account 004512345678901"), "aadhaar [number], card [number], account [number]");
});

test("money, dates, times, counts and tags are left as they are", () => {
  const text = "₹1,25,000 on 2026-12-14 at 7:30 am, 12 orders, order 1023, ₹99999 and [C1]";
  assert.equal(scrub(text), text);
});

test("customers' names go to the model as tags and come back as names", () => {
  const people = new People();
  assert.equal(people.tag("Ravi Kumar"), "[C1]");
  assert.equal(people.tag("Lakshmi"), "[C2]");
  assert.equal(people.tag("ravi kumar"), "[C1]", "the same customer keeps the same tag");
  assert.equal(people.mask("Has Ravi Kumar ordered? Ask lakshmi too"), "Has [C1] ordered? Ask [C2] too");
  assert.equal(people.mask("Lakshmipathi came"), "Lakshmipathi came", "only whole names");
  assert.equal(people.unmask("Call [C1] and [C2]. [C9] is unknown"), "Call Ravi Kumar and Lakshmi. [C9] is unknown");
});

test("a longer name is masked before a shorter one inside it", () => {
  const people = new People();
  people.tag("Sita");
  people.tag("Sita Devi");
  assert.equal(people.mask("Sita Devi and Sita"), "[C2] and [C1]");
});
