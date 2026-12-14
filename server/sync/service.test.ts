/**
 * VyapaarSync server against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/sync/service.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool } from "../db";
import { pull, push, snapshot } from "./service";
import type { Grant } from "./visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

let n = 0;
const mid = () => `t${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}aa`.slice(0, 30);

const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const counter: Grant = { ...owner, device: "counter-1" };
const ramesh: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-phone" };
const stranger: Grant = { accountId: "a_x", role: "customer", shopId: null, phone: "9123456780", device: "stranger-phone" };
const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web" };
const otherOwner: Grant = { accountId: "a_s_glow", role: "owner", shopId: "s_glow", phone: "9000000105", device: "glow-phone" };

const m = (name: string, args: unknown) => ({ id: mid(), name, args, at: Date.now() });

describe("VyapaarSync server", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a change is applied once, however often it is sent", async () => {
    const change = m("item.price", { itemId: "i_s_sai_0_0", price: 5500 });
    const [first] = await push(owner, [change]);
    assert.equal(first.ok, true, first.error);
    assert.equal(first.shopId, "s_sai");
    const [again] = await push(owner, [change]);
    assert.deepEqual(again, first);
    const { rows } = await pool().query("SELECT count(*)::int AS n FROM vm.event WHERE mutation_id = $1", [change.id]);
    assert.equal(rows[0].n, 1);
    const [stolen] = await push(stranger, [change]);
    assert.equal(stolen.ok, false);
  });

  test("the rules run on the server: a customer cannot change prices", async () => {
    const [result] = await push(ramesh, [m("item.price", { itemId: "i_s_sai_0_0", price: 100 })]);
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /owner/);
    const [other] = await push(otherOwner, [m("shop.open", { shopId: "s_sai", open: false })]);
    assert.equal(other.ok, false);
  });

  test("malformed changes are refused, not run", async () => {
    const results = await push(owner, [
      { id: "short", name: "item.price", args: { itemId: "i_s_sai_0_0", price: 5 }, at: 1 },
      m("item.price", { itemId: "i_s_sai_0_0", price: "free" }),
      m("shop.update", { shopId: "s_sai", patch: { status: "APPROVED" } }),
      m("no.such", {})
    ]);
    assert.deepEqual(results.map((r) => r.ok), [false, false, false, false]);
  });

  test("an offer's days and limit per customer hold on the server", async () => {
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const [made] = await push(owner, [m("offer.add", { shopId: "s_sai", code: "ONCE40", title: "", percent: 0, rupees: 4000, minOrder: 0, ends: today, perCustomer: 1 })]);
    assert.equal(made.ok, true, made.error);
    const buyer: Grant = { accountId: "a_once", role: "customer", shopId: null, phone: "9000004040", device: "once-phone" };
    const place = () => m("order.place", { shopId: "s_sai", customer: { name: "Once Buyer", phone: "9000004040", updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_1", qty: 2 }], method: "UPI", offerCode: "once40" });
    const [first] = await push(buyer, [place()]);
    assert.equal(first.ok, true, first.error);
    const { rows } = await pool().query("SELECT data FROM vm.row WHERE tbl = 'orders' AND data->>'phone' = '9000004040'");
    assert.deepEqual([rows.length, rows[0].data.discount, rows[0].data.offerCode], [1, 4000, "ONCE40"]);
    const [second] = await push(buyer, [place()]);
    assert.equal(second.ok, false);
    assert.equal(second.error, "You've already used ONCE40.");
  });

  test("customers order on the number they verified", async () => {
    const place = (grant: Grant, phone: string) =>
      m("order.place", { shopId: "s_sai", customer: { name: "Ramesh Kumar", phone, updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_1", qty: 2 }], method: "UPI" });
    const [wrong] = await push(ramesh, [place(ramesh, "9123456780")]);
    assert.equal(wrong.ok, false);
    const [anon] = await push({ ...ramesh, phone: null, accountId: null, device: "anon" }, [place(ramesh, "9000001001")]);
    assert.equal(anon.ok, false);
    const [ok] = await push(ramesh, [place(ramesh, "9000001001")]);
    assert.equal(ok.ok, true, ok.error);
  });

  test("someone signed in by email orders on the number they type, pays first, and sees the order on every device", async () => {
    const asha: Grant = { accountId: "a_email_asha", role: "customer", shopId: null, phone: null, device: "asha-web" };
    const ravi: Grant = { accountId: "a_email_ravi", role: "customer", shopId: null, phone: null, device: "ravi-web" };
    const place = (method: "UPI" | "CASH") =>
      m("order.place", { shopId: "s_sai", customer: { name: "Asha", phone: "9876543299", updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_1", qty: 1 }], method });
    const [cash] = await push(asha, [place("CASH")]);
    assert.equal(cash.ok, false, "a typed number hasn't earned paying at the counter");
    assert.match(cash.error ?? "", /checked with a code/);
    const [upi] = await push(asha, [place("UPI")]);
    assert.equal(upi.ok, true, upi.error);
    const mine = await snapshot({ ...asha, device: "asha-laptop" }, { mine: true });
    const order = Object.values(mine.world.orders).find((o) => o.account === "a_email_asha");
    assert.ok(order, "the order is theirs on another device");
    assert.equal(order.typedPhone, true);
    const theirs = await snapshot(ravi, { mine: true });
    assert.equal(Object.keys(theirs.world.orders).length, 0);
    const shop = await snapshot(owner, { shops: ["s_sai"] });
    assert.ok(shop.world.orders[order.id], "the shop sees it like any order");
  });

  test("each viewer sees only what is theirs", async () => {
    const start = await snapshot(owner, { shops: ["s_sai"] });
    const cursor = start.heads.s_sai;
    const order = m("order.place", {
      shopId: "s_sai",
      customer: { name: "Ramesh Kumar", phone: "9000001001", updates: true, offers: false },
      type: "PICKUP",
      lines: [{ itemId: "i_s_sai_0_0", qty: 1 }],
      method: "CASH"
    });
    const [placed] = await push(ramesh, [order]);
    assert.equal(placed.ok, true, placed.error);
    const orderId = `o_${order.id}`;

    const forOwner = await pull(counter, { s_sai: cursor });
    const ownerEvent = forOwner.shops.s_sai.events.find((e) => e.mutationId === order.id);
    assert.ok(ownerEvent);
    assert.ok(ownerEvent.changes.some((c) => c.table === "orders" && c.id === orderId));
    assert.match(ownerEvent.summary, /Ramesh/);

    const forStranger = await pull(stranger, { s_sai: cursor });
    const strangerEvent = forStranger.shops.s_sai.events.find((e) => e.seq === placed.seq);
    assert.ok(strangerEvent, "the stock change is public");
    assert.ok(strangerEvent.changes.every((c) => c.table === "items" || c.table === "offers"));
    assert.equal(strangerEvent.summary, "");
    assert.equal(strangerEvent.mutationId, null);
    assert.equal(forStranger.shops.s_sai.head, placed.seq);

    const forRamesh = await pull(ramesh, { s_sai: cursor });
    const rameshEvent = forRamesh.shops.s_sai.events.find((e) => e.seq === placed.seq)!;
    assert.equal(rameshEvent.mutationId, order.id);
    assert.ok(rameshEvent.changes.some((c) => c.table === "orders"));

    const mine = await snapshot(ramesh, { mine: true });
    assert.ok(mine.world.orders[orderId]);
    assert.ok(Object.values(mine.world.orders).every((o) => o.phone === "9000001001"));
    assert.ok(mine.heads.s_sai >= placed.seq!);
    assert.equal(mine.world.shops.s_sai.plan, undefined, "plan is private");

    const strangerView = await snapshot(stranger, { shops: ["s_sai"], mine: true });
    assert.equal(Object.keys(strangerView.world.orders).length, 0);
    assert.equal(Object.keys(strangerView.world.customers).length, 0);
    assert.ok(Object.keys(strangerView.world.items).length > 0);
    assert.equal(strangerView.world.history.length, 0);

    const tracked = await snapshot(stranger, { tokens: [mine.world.orders[orderId].publicToken] });
    assert.ok(tracked.world.orders[orderId], "a tracking link opens its order");
    const trackedPull = await pull({ ...stranger, orderIds: new Set(tracked.orderIds) }, { s_sai: cursor });
    assert.ok(trackedPull.shops.s_sai.events.some((e) => e.changes.some((c) => c.id === orderId)));
  });

  test("busy counters: parallel orders get unique tokens and a gap-free log", async () => {
    const before = await snapshot(owner, { shops: ["s_sai"] });
    const people = Array.from({ length: 16 }, (_, i) => ({
      grant: { accountId: `a_c${i}`, role: "customer", shopId: null, phone: `98765${String(43210 + i)}`, device: `phone-${i}` } as Grant,
      phone: `98765${String(43210 + i)}`
    }));
    const results = await Promise.all(
      people.map(({ grant, phone }) =>
        push(grant, [
          m("order.place", { shopId: "s_sai", customer: { name: `Guest ${phone.slice(-2)}`, phone, updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_1_0", qty: 1 }], method: "CASH" })
        ])
      )
    );
    const seqs = results.map(([r]) => {
      assert.equal(r.ok, true, r.error);
      return r.seq!;
    });
    const start = before.heads.s_sai;
    assert.deepEqual([...seqs].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => start + 1 + i));
    const after = await snapshot(owner, { shops: ["s_sai"] });
    const tokens = Object.values(after.world.orders).filter((o) => o.customer.startsWith("Guest")).map((o) => o.token);
    assert.equal(new Set(tokens).size, tokens.length);
  });

  test("a device too far behind or ahead is told to reload", async () => {
    const result = await pull(owner, { s_sai: 999_999 });
    assert.equal(result.shops.s_sai.reset, true);
    await pool().query("UPDATE vm.shop_head SET floor = 2 WHERE shop_id = 's_sai'");
    const pruned = await pull(owner, { s_sai: 0 });
    assert.equal(pruned.shops.s_sai.reset, true);
    await pool().query("UPDATE vm.shop_head SET floor = 0 WHERE shop_id = 's_sai'");
  });

  test("admins see every business and can approve one", async () => {
    const all = await snapshot(admin, { shops: ["*"] });
    assert.ok(Object.keys(all.world.shops).length >= 7);
    assert.ok("plan" in all.world.shops.s_sai);
    const pending = Object.values(all.world.shops).find((s) => s.status === "PENDING");
    assert.ok(pending);
    const [review] = await push(admin, [m("shop.review", { shopId: pending.id, decision: "APPROVED" })]);
    assert.equal(review.ok, true, review.error);
  });

  test("customers rate finished orders and report problems; only they and the shop see them", async () => {
    const order = m("order.place", { shopId: "s_sai", customer: { name: "Ramesh Kumar", phone: "9000001001", updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_0", qty: 1 }], method: "CASH" });
    const [placed] = await push(ramesh, [order]);
    assert.equal(placed.ok, true, placed.error);
    const orderId = `o_${order.id}`;
    const [early] = await push(ramesh, [m("order.rate", { orderId, stars: 5, tags: [], note: "" })]);
    assert.equal(early.ok, false, "not before it is done");
    for (const status of ["ACCEPTED", "READY", "DELIVERED"]) {
      const [step] = await push(owner, [m("order.status", { orderId, status })]);
      assert.equal(step.ok, true, step.error);
    }
    const [nosy] = await push(stranger, [m("order.rate", { orderId, stars: 1, tags: [], note: "bad" })]);
    assert.equal(nosy.ok, false);
    const [rated] = await push(ramesh, [m("order.rate", { orderId, stars: 4, tags: ["Tasty"], note: "Crisp dosa" })]);
    assert.equal(rated.ok, true, rated.error);
    const [report] = await push(ramesh, [m("ticket.open", { orderId, subject: "Charged twice", detail: "UPI shows two payments" })]);
    assert.equal(report.ok, true, report.error);

    const shopView = await snapshot(owner, { shops: ["s_sai"] });
    assert.equal(shopView.world.orders[orderId].rating?.stars, 4);
    const ticket = Object.values(shopView.world.tickets).find((t) => t.orderId === orderId);
    assert.ok(ticket && ticket.priority === "HIGH");
    const mine = await snapshot(ramesh, { mine: true });
    assert.ok(Object.values(mine.world.tickets).some((t) => t.orderId === orderId), "the customer sees their ticket");
    const other = await snapshot(stranger, { shops: ["s_sai"], mine: true });
    assert.equal(Object.values(other.world.tickets).length, 0);
  });

  test("a chat Mitra hands to support reaches the team and that customer live, and nobody else", async () => {
    const [handed] = await push(ramesh, [m("ticket.help", { asked: ["When do I get my refund", "still not received"], detail: "Paid at 12:40", name: "Ramesh" })]);
    assert.equal(handed.ok, true, handed.error);
    assert.equal(handed.shopId, "platform");
    // The team sees it, with Mitra's own words.
    const team = await snapshot(admin, { shops: ["*"] });
    const ticket = Object.values(team.world.tickets).find((t) => t.via === "mitra" && t.from === "Ramesh");
    assert.ok(ticket);
    assert.equal(ticket.reason, "money");
    assert.match(ticket.thread?.[1].text ?? "", /The shop refunds you/);
    // A device that follows the platform's log only after this first chat (the follow after a push) gets it too.
    const followed = await snapshot(ramesh, { shops: ["platform"] });
    assert.ok(followed.world.tickets[ticket.id], "following the platform's log brings the customer's own chat");
    // The customer sees it and follows the platform's log, so the team's reply arrives live.
    const mine = await snapshot(ramesh, { mine: true });
    assert.ok(mine.world.tickets[ticket.id]);
    assert.ok("platform" in mine.heads);
    const [reply] = await push(admin, [m("ticket.reply", { ticketId: ticket.id, text: "We have asked the shop to check" })]);
    assert.equal(reply.ok, true, reply.error);
    const live = await pull(ramesh, { platform: mine.heads.platform });
    assert.ok(live.shops.platform.events.some((e) => e.kind === "ticket.replied"));
    // Not the shop, not another customer, not even through the platform's log.
    const shop = await snapshot(owner, { shops: ["s_sai"] });
    assert.equal(shop.world.tickets[ticket.id], undefined);
    const other = await snapshot(stranger, { mine: true, shops: ["platform"] });
    assert.equal(other.world.tickets[ticket.id], undefined);
    const otherLive = await pull(stranger, { platform: 0 });
    assert.equal(
      otherLive.shops.platform.events.flatMap((e) => e.changes).filter((c) => c.table === "tickets").length,
      0
    );
    const [nosy] = await push(stranger, [m("ticket.reply", { ticketId: ticket.id, text: "hi" })]);
    assert.equal(nosy.ok, false);
    // The team's inbox hears about it once, without the customer's phone.
    const { rows } = await pool().query("SELECT payload FROM vm.job WHERE kind = 'support.alert' AND dedupe = $1", [`support.alert:${ticket.id}`]);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].payload.priority, rows[0].payload.reason, rows[0].payload.from], ["HIGH", "money problem", "Ramesh, a customer"]);
    assert.doesNotMatch(JSON.stringify(rows[0].payload), /9000001001/);
  });

  test("registering a business makes the person its owner", async () => {
    await pool().query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_new', '9876500001', 'Anil', 'customer') ON CONFLICT DO NOTHING");
    const grant: Grant = { accountId: "a_new", role: "customer", shopId: null, phone: "9876500001", device: "anil-phone" };
    const register = m("shop.register", {
      name: "Anil Tiffins",
      local: "",
      script: "te",
      kind: "tiffin",
      area: "Madhapur",
      city: "Hyderabad",
      state: "Telangana",
      phone: "9876500001",
      owner: "Anil",
      legalName: "Anil Tiffins",
      address: "Plot 4, Madhapur Main Road, Hyderabad",
      gstin: "",
      fssai: "12345678901234",
      upi: "anil@okaxis",
      plan: "FREE"
    });
    const [result] = await push(grant, [register]);
    assert.equal(result.ok, true, result.error);
    const { rows } = await pool().query("SELECT role, shop_id FROM vm.account WHERE id = 'a_new'");
    assert.deepEqual(rows[0], { role: "owner", shop_id: `s_${register.id}` });

    // Sent back by the team, fixed by the owner, then back in the review list.
    const shopId = `s_${register.id}`;
    const owned: Grant = { ...grant, role: "owner", shopId };
    const [early] = await push(owned, [m("shop.resubmit", { shopId })]);
    assert.equal(early.ok, false, "a shop already waiting cannot be sent again");
    const [rejected] = await push(admin, [m("shop.review", { shopId, decision: "REJECTED", note: "Use the legal name on PAN" })]);
    assert.equal(rejected.ok, true, rejected.error);
    const [stolen] = await push(otherOwner, [m("shop.resubmit", { shopId })]);
    assert.equal(stolen.ok, false, "only the owner can send it again");
    const [again] = await push(owned, [m("shop.resubmit", { shopId, legalName: "Anil Kumar (Anil Tiffins)" })]);
    assert.equal(again.ok, true, again.error);
    const { rows: shopRows } = await pool().query("SELECT data->>'status' AS status, data->>'legalName' AS legal FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
    assert.deepEqual(shopRows[0], { status: "PENDING", legal: "Anil Kumar (Anil Tiffins)" });
  });
});
