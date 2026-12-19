/**
 * Complaints and listing reports from the public forms, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/intake.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool } from "./db";
import { HttpError } from "./http";
import { fileComplaint, fileContact, fileReport, ticketRef } from "./intake";
import { createSession, SESSION_COOKIE, type Account } from "./auth/session";
import { push, snapshot } from "./sync/service";
import type { Grant } from "./sync/visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya (Admin)", job: null };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const ramesh: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-phone" };

let n = 0;
const m = (name: string, args: unknown) => ({ id: `i${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}cc`.slice(0, 30), name, args, at: Date.now() });

async function head(shopId: string) {
  const { rows } = await pool().query("SELECT seq FROM vm.shop_head WHERE shop_id = $1", [shopId]);
  return Number(rows[0]?.seq ?? 0);
}

test("ticket numbers read out well: VM, the month in India, five letters", () => {
  // 31 Dec 2026, 20:00 UTC is already January 2027 in India.
  assert.match(ticketRef(Date.UTC(2026, 11, 31, 20)), /^VM-2701-[2-9A-HJ-NP-Z]{5}$/);
});

describe("Public complaints and listing reports", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a complaint reaches the team only, with the number to call back", async () => {
    const id = await fileComplaint({ about: "A payment", order: "#14, Sri Sai Tiffins", phone: "90000 01001", what: "Charged twice for one order on UPI" }, "10.0.0.1");
    assert.match(id, /^VM-\d{4}-/);
    const team = await snapshot(admin, { shops: ["*"] });
    const ticket = team.world.tickets[id];
    assert.ok(ticket, "the team sees it");
    assert.equal(ticket.type, "complaint");
    assert.equal(ticket.contact, "9000001001");
    assert.equal(ticket.priority, "HIGH", "money complaints come first");
    assert.equal(ticket.subject, "Complaint about a payment: #14, Sri Sai Tiffins");
    // A typed number was never checked: the person whose number it is doesn't get the ticket.
    const theirs = await snapshot(ramesh, { shops: ["platform"] });
    assert.equal(theirs.world.tickets[id], undefined);
    const business = await snapshot(owner, { shops: ["s_sai", "platform"] });
    assert.equal(business.world.tickets[id], undefined);
    const alert = await pool().query("SELECT 1 FROM vm.job WHERE kind = 'support.alert' AND dedupe = $1", [`support.alert:${id}`]);
    assert.equal(alert.rowCount, 1, "the team's inbox alert is queued");
  });

  test("the team's reply goes to the number on WhatsApp", async () => {
    const id = await fileComplaint({ about: "Your data", order: "", phone: "9876543210", what: "Please tell me what data you keep about me" }, "10.0.0.2");
    const team = await snapshot(admin, { shops: ["*"] });
    assert.equal(team.world.tickets[id].type, "data");
    const [ack] = await push(admin, [m("case.ack", { ticketId: id })]);
    assert.equal(ack.ok, true, ack.error);
    const acked = await pool().query("SELECT payload FROM vm.job WHERE kind = 'support.contact' AND dedupe = $1", [`support.contact:${id}:ack`]);
    assert.match(acked.rows[0]?.payload.text ?? "", new RegExp(`request about your data, ticket ${id}`), "acknowledging tells them on WhatsApp");
    const [reply] = await push(admin, [m("ticket.reply", { ticketId: id, text: "We keep your orders and number, and can send a copy" })]);
    assert.equal(reply.ok, true, reply.error);
    const { rows } = await pool().query("SELECT payload FROM vm.job WHERE kind = 'support.contact' AND dedupe LIKE $1 AND dedupe <> $2", [`support.contact:${id}:%`, `support.contact:${id}:ack`]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].payload.phone, "9876543210");
    assert.match(rows[0].payload.text, new RegExp(`^Reply on your ticket ${id}: We keep your orders`));
  });

  test("a message from the Contact page is a support ticket the team answers on WhatsApp", async () => {
    const id = await fileContact({ name: "Lakshmi", phone: "9988776655", email: "lakshmi@example.test", shop: "Lakshmi Stores", message: "How do I add my second shop" }, "10.0.0.5");
    const team = await snapshot(admin, { shops: ["*"] });
    const ticket = team.world.tickets[id];
    assert.equal(ticket.type, undefined, "it lands in Support, not in Complaints");
    assert.equal(ticket.from, "Lakshmi, Lakshmi Stores");
    assert.equal(ticket.contact, "9988776655");
    assert.match(ticket.detail ?? "", /Email: lakshmi@example.test$/);
    await assert.rejects(fileContact({ name: "L", phone: "9988776655", email: "", shop: "", message: "How do I add my second shop" }, "10.0.0.5"), (e: unknown) => e instanceof HttpError && e.status === 400);
  });

  test("a listing report names the business for the team, never in the business's log", async () => {
    const before = await head("s_sai");
    const [item] = (await pool().query("SELECT id, data FROM vm.row WHERE tbl = 'items' AND shop_id = 's_sai' LIMIT 1")).rows;
    const id = await fileReport({ shopId: "s_sai", itemId: item.id, problem: "Wrong veg or non-veg mark", detail: "Has egg in it" }, "10.0.0.3", { phone: null });
    assert.equal(await head("s_sai"), before, "nothing went into the business's log");
    const team = await snapshot(admin, { shops: ["*"] });
    const ticket = team.world.tickets[id];
    assert.equal(ticket.type, "listing");
    assert.equal(ticket.aboutShop, "s_sai");
    assert.equal(ticket.itemId, item.id);
    assert.equal(ticket.priority, "HIGH", "a wrong veg mark is checked within 3 hours");
    assert.equal(ticket.detail, `About ${item.data.name} at ${team.world.shops.s_sai.name}. Has egg in it`);
    const business = await snapshot(owner, { shops: ["s_sai", "platform"] });
    assert.equal(business.world.tickets[id], undefined);
    // The team decides: the item comes off the menu and the report closes.
    const [hide] = await push(admin, [m("item.hide", { itemId: item.id, reason: "Marked veg but has egg" })]);
    assert.equal(hide.ok, true, hide.error);
    const [closed] = await push(admin, [m("report.close", { ticketId: id, outcome: "hidden" })]);
    assert.equal(closed.ok, true, closed.error);
    const after = await snapshot(admin, { shops: ["*"] });
    assert.equal(after.world.tickets[id].status, "RESOLVED");
    assert.equal(after.world.cases[id].outcome, "hidden");
  });

  test("reports about a shop that isn't listed are refused", async () => {
    await assert.rejects(fileReport({ shopId: "s_nobody", problem: "Something else", detail: "" }, "10.0.0.4", { phone: null }), (e: unknown) => e instanceof HttpError && e.status === 404);
  });

  test("a deleted account leaves the team a record with only the last digits", async () => {
    const [account] = (await pool().query("SELECT * FROM vm.account WHERE id = 'a_ramesh'")).rows as Account[];
    const { token } = await createSession(account, "ramesh-phone", "app", false);
    const { POST } = await import("@/app/api/v2/account/delete/route");
    const res = await POST(new Request("http://localhost/api/v2/account/delete", { method: "POST", headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
    assert.equal(res.status, 200, await res.clone().text());
    const team = await snapshot(admin, { shops: ["*"] });
    const record = Object.values(team.world.deletions).find((d) => d.who.endsWith("1001"));
    assert.ok(record, "the team sees the deletion");
    assert.equal(record.who.includes("9000001001"), false, "never the whole number");
    const business = await snapshot(owner, { shops: ["s_sai", "platform"] });
    assert.equal(Object.keys(business.world.deletions).length, 0);
  });

  test("one number can't flood the team", async () => {
    const send = (ip: string) => fileComplaint({ about: "An order", order: "", phone: "9123456789", what: "My order never came to me" }, ip);
    for (let i = 0; i < 5; i++) await send(`10.0.1.${i}`);
    await assert.rejects(send("10.0.1.9"), (e: unknown) => e instanceof HttpError && e.status === 429);
  });

  test("one address can't flood the team", async () => {
    const send = (i: number) => fileComplaint({ about: "An order", order: "", phone: `98000000${String(i).padStart(2, "0")}`, what: "My order never came to me" }, "10.0.2.1");
    for (let i = 0; i < 10; i++) await send(i);
    await assert.rejects(send(10), (e: unknown) => e instanceof HttpError && e.status === 429);
  });
});
