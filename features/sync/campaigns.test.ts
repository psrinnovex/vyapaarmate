import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { campaignAudience, campaignsOf, kolkataTime, latestReplies, nextSendWindow, offersSentThisMonth, quietHours, stopWord } from "./campaigns";
import { applyChanges, emptyWorld, runMutation, type Actor, type Customer, type Message, type World } from "./model";
import { seedWorld } from "./seed";

const DAY = 86_400_000;
// 18 Dec 2026, 10:00 in Kolkata (04:30 UTC).
const NOW = Date.UTC(2026, 11, 18, 4, 30);

function world(): World {
  const w = emptyWorld();
  const c = (id: string, offers: boolean, orders: number, lastAt: number, shopId = "s_sai"): Customer => ({ id, shopId, name: id, phone: `90000010${id.slice(-2)}`, updates: true, offers, orders, spent: 0, firstAt: 0, lastAt });
  for (const customer of [c("c_01", true, 6, NOW - DAY), c("c_02", true, 1, NOW - 30 * DAY), c("c_03", false, 9, NOW - DAY), c("c_04", true, 2, NOW - DAY, "s_other")]) w.customers[customer.id] = customer;
  return w;
}

describe("who a campaign goes to", () => {
  test("only this shop's customers who agreed to offers", () => {
    assert.deepEqual(campaignAudience(world(), "s_sai", "everyone", NOW).map((c) => c.id), ["c_01", "c_02"]);
  });
  test("regulars have five or more orders, away means not seen for three weeks", () => {
    assert.deepEqual(campaignAudience(world(), "s_sai", "regulars", NOW).map((c) => c.id), ["c_01"]);
    assert.deepEqual(campaignAudience(world(), "s_sai", "away", NOW).map((c) => c.id), ["c_02"]);
  });
});

describe("quiet hours, in Kolkata time", () => {
  const ist = (h: number, m = 0) => Date.UTC(2026, 11, 18, h, m) - 330 * 60_000;
  test("offers go between 7 am and 9 pm", () => {
    assert.equal(quietHours(ist(6, 59)), true);
    assert.equal(quietHours(ist(7)), false);
    assert.equal(quietHours(ist(20, 59)), false);
    assert.equal(quietHours(ist(21)), true);
    assert.equal(quietHours(ist(23, 30)), true);
  });
  test("a message held at night goes at 7 am", () => {
    assert.equal(nextSendWindow(ist(22)), ist(31));
    assert.equal(nextSendWindow(ist(3)), ist(7));
    assert.equal(nextSendWindow(ist(12)), ist(12), "a daytime message goes now");
  });
});

describe("stop words", () => {
  test("STOP and its usual forms, in English and Hindi", () => {
    for (const text of ["STOP", "stop", " Stop offers ", "UNSUBSCRIBE", "रोकें", "बंद करो"]) assert.equal(stopWord(text), "stop", text);
    for (const text of ["START", "start offers"]) assert.equal(stopWord(text), "start", text);
    for (const text of ["Is my dosa ready", "don't stop the updates please"]) assert.equal(stopWord(text), null, text);
  });
});

describe("the campaign list", () => {
  test("groups a campaign's messages and counts how far they got", () => {
    const w = world();
    const m = (id: string, status: Message["status"], extra: Partial<Message> = {}): Message => ({ id, shopId: "s_sai", customerId: "c_01", orderId: null, kind: "offer", text: "Sri Sai Tiffins: 10% off", status, at: NOW, campaignId: "cp_1", campaignName: "Saturday breakfast", ...extra });
    for (const message of [m("m1", "READ"), m("m2", "DELIVERED"), m("m3", "SENT"), m("m4", "FAILED"), m("m5", "CANCELLED")]) w.messages[message.id] = message;
    w.messages.m6 = { ...m("m6", "QUEUED"), campaignId: "cp_2", campaignName: "Diwali", sendAt: NOW + DAY };
    w.messages.m7 = { ...m("m7", "SENT"), campaignId: undefined, campaignName: undefined, kind: "update" };
    w.messages.m8 = { ...m("m8", "RECEIVED"), kind: "reply", text: "Is it on Sunday too" };
    const list = campaignsOf(w, "s_sai", NOW);
    assert.deepEqual(
      list.map((c) => [c.id, c.name, c.status, c.count, c.sent, c.delivered, c.read, c.failed, c.stopped, c.replies]),
      [
        ["cp_2", "Diwali", "scheduled", 1, 0, 0, 0, 0, 0, 0],
        ["cp_1", "Saturday breakfast", "sent", 5, 3, 2, 1, 1, 1, 1]
      ]
    );
  });
});


describe("the campaigns page's numbers", () => {
  test("offers that reached WhatsApp this month, and the latest replies with names", () => {
    const w = world();
    const m = (id: string, status: Message["status"], at: number, kind: Message["kind"] = "offer"): Message => ({ id, shopId: "s_sai", customerId: "c_01", orderId: null, kind, text: "x", status, at });
    for (const message of [m("a", "READ", NOW), m("b", "SENT", NOW - DAY, "reminder"), m("c", "FAILED", NOW), m("d", "SENT", NOW - 40 * DAY), m("e", "SENT", NOW, "update"), m("r1", "RECEIVED", NOW - 1000, "reply"), m("r2", "RECEIVED", NOW, "reply")]) {
      w.messages[message.id] = message;
    }
    assert.equal(offersSentThisMonth(w, "s_sai", NOW), 2);
    assert.deepEqual(latestReplies(w, "s_sai").map((r) => [r.id, r.name]), [["r2", "c_01"], ["r1", "c_01"]]);
    assert.equal(kolkataTime("2026-12-19", "07:30"), Date.UTC(2026, 11, 19, 2, 0));
  });
});

describe("sending a campaign", () => {
  const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-test" };
  const seeded = () => {
    const w = seedWorld(NOW);
    for (const c of Object.values(w.customers)) if (c.shopId === "s_sai") w.customers[c.id] = { ...c, offers: c.id === "c_s_sai_3" || c.id === "c_s_sai_4" };
    return w;
  };
  const send = (w: World, args: Record<string, unknown>, id = "mcp1", actor = owner) =>
    runMutation(w, { id, name: "campaign.send", args: { shopId: "s_sai", name: "Saturday breakfast", audience: "everyone", text: "10% off idli and vada before 10 am", ...args } as never, at: NOW }, actor, NOW);

  test("queues one offer per customer who agreed, in the shop's name, and nobody else", () => {
    const w = seeded();
    const agreed = campaignAudience(w, "s_sai", "everyone", NOW);
    assert.ok(agreed.length >= 1);
    const draft = send(w, {});
    const puts = draft.changes.filter((c) => c.table === "messages" && c.op === "put").map((c) => (c as { row: Message }).row);
    assert.equal(puts.length, agreed.length);
    assert.ok(puts.every((m) => m.kind === "offer" && m.status === "QUEUED" && m.campaignId === puts[0].campaignId && m.campaignName === "Saturday breakfast"));
    assert.ok(puts.every((m) => m.text.startsWith(`${w.shops.s_sai.name}: 10% off`)));
    assert.deepEqual(new Set(puts.map((m) => m.customerId)), new Set(agreed.map((c) => c.id)));
  });

  test("a scheduled campaign waits, and can be cancelled before it goes", () => {
    let w = seeded();
    const later = NOW + DAY;
    w = applyChanges(w, send(w, { sendAt: later }).changes);
    const [campaign] = campaignsOf(w, "s_sai", NOW);
    assert.equal(campaign.status, "scheduled");
    const cancel = runMutation(w, { id: "mcp2", name: "campaign.cancel", args: { shopId: "s_sai", campaignId: campaign.id } as never, at: NOW }, owner, NOW);
    w = applyChanges(w, cancel.changes);
    assert.equal(campaignsOf(w, "s_sai", NOW)[0].status, "cancelled");
  });

  test("refuses night-time schedules, empty audiences, short words, other shops and shops without Pro", () => {
    const w = seeded();
    const night = Date.UTC(2026, 11, 19, 17, 0); // 10:30 pm in Kolkata
    assert.throws(() => send(w, { sendAt: night }), /7 am and 9 pm/);
    assert.throws(() => send(w, { text: "Hi" }), /offer/i);
    assert.throws(() => send(w, { audience: "regulars" }, "mcp3"), /No customer/);
    assert.throws(() => send(w, {}, "mcp4", { role: "owner", shopId: "s_other", device: "other-test" }), /owner/i);
    const growth = { ...w, shops: { ...w.shops, s_sai: { ...w.shops.s_sai, plan: "GROWTH" as const } } };
    assert.throws(() => send(growth, {}), /Pro/);
  });
});
