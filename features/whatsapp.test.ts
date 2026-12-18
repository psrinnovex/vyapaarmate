import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, runMutation, type Actor, type Message } from "./sync/model";
import { seedWorld } from "./sync/seed";
import { toSendByHand, waLink, waShare, whatsAppCounts } from "./whatsapp";

const NOW = Date.parse("2026-11-26T04:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const otherOwner: Actor = { role: "owner", shopId: "s_glow", device: "glow-phone" };
const customer: Actor = { role: "customer", shopId: null, device: "customer-phone" };

/** The seeded shop with one update of each status, the not-sent one for a customer with a number. */
function withMessages() {
  const world = seedWorld(NOW);
  const buyer = Object.values(world.customers).find((c) => c.shopId === "s_sai" && /^[6-9]\d{9}$/.test(c.phone))!;
  const put = (id: string, status: Message["status"], at: number): Message => ({ id, shopId: "s_sai", customerId: buyer.id, orderId: null, kind: "update", text: `Sri Sai Tiffins: order ${id} is ready.`, status, at });
  for (const id of Object.keys(world.messages)) delete world.messages[id];
  for (const m of [put("m_sent", "SENT", NOW - 3_600_000), put("m_seen", "DELIVERED", NOW - 7_200_000), put("m_fail", "FAILED", NOW - 600_000), put("m_old", "FAILED", NOW - 40 * 86_400_000), put("m_wait", "QUEUED", NOW - 1_000)]) {
    world.messages[m.id] = m;
  }
  return { world, buyer };
}

test("a WhatsApp link opens the chat with the message written, only for an Indian mobile number", () => {
  assert.equal(waLink("98765 43210", "Order #12 is ready & hot"), "https://wa.me/919876543210?text=Order%20%2312%20is%20ready%20%26%20hot");
  assert.equal(waLink("+91 98765 43210", "Hi"), "https://wa.me/919876543210?text=Hi");
  assert.equal(waLink("12345", "Hi"), null);
  assert.equal(waLink("5876543210", "Hi"), null, "Indian mobiles start with 6 to 9");
  assert.equal(waShare("Order from us at vyapaarmate.com/s/sai"), "https://wa.me/?text=Order%20from%20us%20at%20vyapaarmate.com%2Fs%2Fsai");
});

test("updates that did not go by themselves wait for the shop to send them, newest first, for a day", () => {
  const { world, buyer } = withMessages();
  const list = toSendByHand(world, "s_sai", NOW);
  assert.deepEqual(
    list.map((m) => m.message.id),
    ["m_fail"],
    "sent, delivered, still sending and older ones are left out"
  );
  assert.equal(list[0].link, `https://wa.me/91${buyer.phone}?text=${encodeURIComponent("Sri Sai Tiffins: order m_fail is ready.")}`);
  assert.equal(list[0].name, buyer.name);
  assert.deepEqual(toSendByHand(world, "s_glow", NOW), [], "another shop's updates are never listed");
  // An offer that failed is offered by hand only while the customer still agrees to offers.
  world.messages.m_offer = { ...world.messages.m_fail, id: "m_offer", kind: "offer", at: NOW - 60_000 };
  world.customers[buyer.id] = { ...buyer, offers: false };
  assert.deepEqual(toSendByHand(world, "s_sai", NOW).map((m) => m.message.id), ["m_fail"]);
  world.customers[buyer.id] = { ...buyer, offers: true };
  assert.deepEqual(toSendByHand(world, "s_sai", NOW).map((m) => m.message.id), ["m_offer", "m_fail"]);
});

test("the last 30 days of WhatsApp updates are counted from the shop's own messages", () => {
  const { world } = withMessages();
  world.messages.m_reply = { ...world.messages.m_sent, id: "m_reply", kind: "reply", status: "RECEIVED" };
  world.messages.m_stop = { ...world.messages.m_sent, id: "m_stop", kind: "offer", status: "CANCELLED" };
  world.messages.m_read = { ...world.messages.m_sent, id: "m_read", status: "READ" };
  assert.deepEqual(whatsAppCounts(world, "s_sai", NOW), { sent: 3, notSent: 1, sending: 1 }, "replies and cancelled offers are not counted");
  assert.deepEqual(whatsAppCounts(world, "s_glow", NOW), { sent: 0, notSent: 0, sending: 0 });
});

test("the owner marks an update sent from their own phone; nobody else can, and only once", () => {
  const { world } = withMessages();
  const done = runMutation(world, { id: "ms1", name: "message.sent", args: { messageId: "m_fail" }, at: NOW }, owner, NOW);
  const next = applyChanges(world, done.changes);
  assert.equal(next.messages.m_fail.status, "SENT");
  assert.equal(done.shopId, "s_sai");
  assert.throws(() => runMutation(next, { id: "ms2", name: "message.sent", args: { messageId: "m_fail" }, at: NOW }, owner, NOW), /already/);
  assert.throws(() => runMutation(world, { id: "ms3", name: "message.sent", args: { messageId: "m_wait" }, at: NOW }, owner, NOW), /already/);
  assert.throws(() => runMutation(world, { id: "ms4", name: "message.sent", args: { messageId: "m_fail" }, at: NOW }, otherOwner, NOW));
  assert.throws(() => runMutation(world, { id: "ms5", name: "message.sent", args: { messageId: "m_fail" }, at: NOW }, customer, NOW));
  assert.throws(() => runMutation(world, { id: "ms6", name: "message.sent", args: { messageId: "m_gone" }, at: NOW }, owner, NOW), /no longer/);
});
