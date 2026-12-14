import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyWorld, istDay, type DayStat, type Shop, type World } from "../sync/model";
import { replyTo } from "./converse";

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
  assert.equal(r.kind === "model" && r.fallback?.topic, "sales");
  // Without the model (demo, signed out) the numbers answer is shown.
  assert.equal(reply("Why did sales drop this week?", false).kind, "local");
});

test("a question the rules can't place goes to the model, or gets nothing on the device", () => {
  const r = reply("How do customers pay me online?");
  assert.deepEqual(r, { kind: "model", fallback: null });
  assert.deepEqual(reply("How do customers pay me online?", false), { kind: "none" });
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
