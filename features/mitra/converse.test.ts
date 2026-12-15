import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyWorld, istDay, type DayStat, type Shop, type World } from "../sync/model";
import { answerFor } from "./answer";
import { replyTo, secretIn, welcome } from "./converse";

const DAY = 86_400_000;
// Sunday 13 December 2026, 6:30 pm in India.
const NOW = Date.parse("2026-12-13T18:30:00+05:30");

function world(): World {
  const w = emptyWorld();
  w.shops.s1 = { id: "s1", name: "Sai Tiffins", kind: "tiffin", plan: "GROWTH" } as Shop;
  for (let back = 1; back <= 14; back++) {
    const day = istDay(NOW - back * DAY);
    const stat: DayStat = { shopId: "s1", day, orders: 10, sales: 100000, topItem: "Masala dosa", soldOutAt: null, hours: Array.from({ length: 24 }, () => 0), cancelled: 0, cancelledSales: 0, customers: 9, discount: 0, offerOrders: 0, rated: 0, stars: 0, items: [["Masala dosa", 20, 100000]], paid: { UPI: 100000 } };
    w.history.push(stat);
  }
  return w;
}

const scope = { world: world(), shopId: "s1", now: NOW };
const reply = (q: string, remote = true, last: Parameters<typeof replyTo>[2]["last"] = null) => replyTo(q, scope, { remote, last });

test("small talk gets Mitra's own reply on the device, signed in or not", () => {
  for (const remote of [true, false]) {
    const r = reply("Hey", remote);
    assert.equal(r.kind, "chat");
    assert.equal(reply("how r u?", remote).kind, "chat");
    assert.equal(reply("ధన్యవాదాలు", remote).kind, "chat");
  }
});

test("a question about the numbers is answered from the shop's records, even when the model is there", () => {
  const r = reply("how many orders yesterday");
  assert.equal(r.kind, "local");
  assert.equal(r.kind === "local" && r.answer.text, "Orders yesterday, Saturday 12 Dec: 10");
});

test("a question that needs thinking goes to the model, with the numbers answer kept as the fallback", () => {
  const r = reply("Why did sales drop this week?");
  assert.equal(r.kind, "model");
  assert.equal(r.kind === "model" && r.fallback?.kind === "local" && r.fallback.answer.topic, "sales");
  // Without the model (demo, signed out) the numbers answer is shown.
  assert.equal(reply("Why did sales drop this week?", false).kind, "local");
});

test("a question the rules can't place goes to the model, or gets nothing on the device", () => {
  assert.deepEqual(reply("What is a good name for a new combo?"), { kind: "model", fallback: null });
  assert.deepEqual(reply("What is a good name for a new combo?", false), { kind: "none" });
});

test("how to do something in VyapaarMate is answered from VyapaarMate's help, on the device", () => {
  for (const [q, entry] of [
    ["How do customers pay me online?", "o-online-pay"],
    ["how do I add a new item", "o-menu"],
    ["add a staff phone", "o-staff"],
    ["cancel order 12", "o-cancel-order"],
    ["change dosa price to 60", "o-menu"],
    ["how do I add a category", "o-categories"],
    ["delete a category", "o-categories"],
    ["add an item to the snacks category", "o-menu"]
  ] as const) {
    for (const remote of [true, false]) {
      const r = reply(q, remote);
      assert.equal(r.kind, "help", q);
      assert.equal(r.kind === "help" && r.entry, entry, q);
    }
  }
  // Numbers questions the help would also catch stay numbers questions.
  assert.equal(reply("Busy hours").kind, "local");
  assert.equal(reply("how many orders got cancelled today").kind, "local");
});

test("problems that need a person point to Help, and say what to do first", () => {
  const r = reply("someone is using my account");
  assert.equal(r.kind, "help");
  assert.equal(r.kind === "help" && r.person, true);
  assert.match(r.kind === "help" ? r.text : "", /Open Help/);
  const unsafe = reply("a delivery boy threatened me");
  assert.match(unsafe.kind === "help" ? unsafe.text : "", /^If you are in danger, call 112 first/);
  const broken = reply("app is not working");
  assert.equal(broken.kind === "help" && broken.person, true);
  assert.match(broken.kind === "help" ? broken.text : "", /^Sorry about that/);
  assert.equal(reply("worst app").kind, "help", "a complaint about the app, not the slowest items");
  assert.equal(reply("worst selling item this week").kind, "local");
});

test("codes, PINs, passwords and card or Aadhaar numbers never leave the device", () => {
  for (const q of ["my otp is 482913", "UPI PIN 4321", "password: Sai@1234", "card 4111 1111 1111 1111", "aadhaar 1234 5678 9012", "account number 004512345678", "నా ఓటీపీ 482913", "मेरा पासवर्ड ram123 है"]) {
    assert.ok(secretIn(q), q);
    const r = reply(q);
    assert.equal(r.kind, "chat", q);
    assert.match(r.kind === "chat" ? r.text : "", /(don't share|పంచుకోకండి|शेयर न करें)/, q);
  }
  for (const q of ["order 1234 is late", "sales ₹12,345 today", "pin code 500081", "call 9876543210", "how many orders today"]) assert.ok(!secretIn(q), q);
});

test("a message with no words gets asked again, without the model", () => {
  for (const q of ["???", "12", "..."]) assert.match(reply(q).kind === "chat" ? (reply(q) as { text: string }).text : "", /didn't catch that/);
});

test("the welcome greets by the time in India, says today's sales, and what to ask", () => {
  const today = answerFor({ topic: "sales", period: "today", script: "latin" }, scope);
  const en = welcome(scope, "en");
  assert.equal(en, `Good evening. I'm Mitra, your shop's assistant. ${today.text.split(/(?<=\.) /)[0]} Ask me about your sales, orders, items, customers and payments, or how to do something in VyapaarMate.`);
  assert.match(welcome({ ...scope, now: NOW - 9 * 3_600_000 }, "en"), /^Good morning\./);
  assert.match(welcome(scope, "te"), /^శుభ సాయంత్రం\. నేను మిత్ర/);
  assert.match(welcome(scope, "hi"), /^शुभ संध्या। मैं मित्र हूँ/);
  assert.doesNotMatch(en + welcome(scope, "te") + welcome(scope, "hi"), /!/);
});

test("a short follow-up that names only a day asks the last question again for that day", () => {
  const last = { topic: "orders" as const, answer: "Orders today: 4 so far." };
  const r = reply("and yesterday?", true, last);
  assert.equal(r.kind, "local");
  assert.equal(r.kind === "local" && r.answer.period, "yesterday");
  assert.equal(r.kind === "local" && r.answer.topic, "orders");
  assert.equal(reply("ninna?", false, last).kind, "local");
  // Without a last topic, or with a long new message, there is nothing to carry over.
  assert.notEqual(reply("and yesterday?", false).kind, "local");
});

test("okay after the model asked something is an answer to it, not small talk", () => {
  const asked = { topic: null, answer: "Do you mean this week or this month?" };
  assert.deepEqual(reply("ok", true, asked), { kind: "model", fallback: null });
  assert.equal(reply("ok", true, { topic: null, answer: "Sales today: ₹400." }).kind, "chat");
  assert.equal(reply("ok", false, asked).kind, "chat", "without the model nobody asked anything");
});
