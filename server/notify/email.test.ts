import { test } from "node:test";
import assert from "node:assert/strict";
import { codeEmail, ownerNoticeEmail, renderEmail, resetEmail, supportAlertEmail } from "./email";

test("every email has a subject, a plain-text part and an HTML part from one layout", () => {
  for (const mail of [codeEmail("482913", 10), resetEmail("https://www.vyapaarmate.com/reset-password/new?token=abc&email=a%40b.in", 30), ownerNoticeEmail({ name: "Ramana", title: "Payment received", body: "₹499 for VyapaarMate Growth.", url: "https://www.vyapaarmate.com/console/settings/plan" })]) {
    assert.ok(mail.subject.length > 0);
    assert.match(mail.html, /^<!DOCTYPE html>/);
    assert.match(mail.html, /VyapaarMate/);
    assert.match(mail.text, /PSHR INNOVEX PRIVATE LIMITED/);
    assert.doesNotMatch(`${mail.subject} ${mail.text}`, /!/, "no exclamation marks");
  }
});

test("the code is in the subject, the text and the HTML", () => {
  const mail = codeEmail("482913", 10);
  assert.equal(mail.subject, "482913 is your VyapaarMate code");
  assert.match(mail.text, /Your code: 482913/);
  assert.match(mail.html, />482913</);
  assert.match(mail.text, /10 minutes/);
});

test("links keep their address, and & is escaped in the HTML", () => {
  const link = "https://www.vyapaarmate.com/reset-password/new?token=abc&email=a%40b.in";
  const mail = resetEmail(link, 30);
  assert.ok(mail.text.includes(link));
  assert.ok(mail.html.includes('href="https://www.vyapaarmate.com/reset-password/new?token=abc&amp;email=a%40b.in"'));
});

test("text from people and shops is escaped, never run as HTML", () => {
  const mail = renderEmail({ subject: "x", heading: "<b>Shop</b>", body: ['Order from "Ravi" <script>alert(1)</script>'] });
  assert.ok(!mail.html.includes("<script>"));
  assert.ok(mail.html.includes("&lt;script&gt;"));
  assert.ok(mail.html.includes("&lt;b&gt;Shop&lt;/b&gt;"));
});

test("the support team's ticket alert says how urgent it is and links to the ticket, with nothing the asker wrote", () => {
  const mail = supportAlertEmail({ subject: "Refund", from: "Kavya, a customer of Sri Sai Tiffins", priority: "HIGH", reason: "money problem", url: "https://www.vyapaarmate.com/admin/support/tk_1" });
  assert.equal(mail.subject, "Urgent ticket: Refund");
  assert.match(mail.text, /Mitra handed it over: money problem/);
  assert.match(mail.text, /within 4 hours/);
  assert.ok(mail.text.includes("https://www.vyapaarmate.com/admin/support/tk_1"));
  assert.doesNotMatch(`${mail.subject} ${mail.text}`, /!|\d{10}/);
  assert.equal(supportAlertEmail({ subject: "Change my plan", from: "Sri Sai Tiffins", priority: "MEDIUM", url: "https://x.in/admin/support/tk_2" }).subject, "New ticket: Change my plan");
});
