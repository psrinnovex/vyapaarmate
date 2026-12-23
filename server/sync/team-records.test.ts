/**
 * The VyapaarMate team's records and powers, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/sync/team-records.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { pull, push, snapshot } from "./service";
import type { Grant } from "./visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

let n = 0;
const mid = () => `r${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}bb`.slice(0, 30);
const m = (name: string, args: unknown) => ({ id: mid(), name, args, at: Date.now() });

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya (Admin)", job: null };
const agent: Grant = { accountId: "a_agent", role: "admin", shopId: null, phone: null, device: "agent-web", name: "Manju", job: "Support agent" };
const lead: Grant = { accountId: "a_lead", role: "admin", shopId: null, phone: null, device: "lead-web", name: "Sravani", job: "Support lead" };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const ramesh: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-phone" };

async function head(shopId: string) {
  const { rows } = await pool().query("SELECT seq FROM vm.shop_head WHERE shop_id = $1", [shopId]);
  return Number(rows[0]?.seq ?? 0);
}

describe("The team's records and powers", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    await pool().query("INSERT INTO vm.account (id, email, name, role, job) VALUES ('a_agent', 'manju@example.test', 'Manju', 'admin', 'Support agent'), ('a_lead', 'sravani@example.test', 'Sravani', 'admin', 'Support lead')");
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a note on a business reaches the team, never the business or a customer", async () => {
    // A customer with a chat with support follows the platform's log too.
    const [chat] = await push(ramesh, [m("ticket.help", { asked: ["My order didn't come"], name: "Ramesh" })]);
    assert.equal(chat.ok, true, chat.error);
    const shopBefore = await head("s_sai");
    const platformBefore = await head("platform");

    const [note] = await push(admin, [m("note.add", { on: "shop", ref: "s_sai", text: "Owner asked us to call after 4 pm" })]);
    assert.equal(note.ok, true, note.error);
    assert.equal(note.shopId, "platform");
    assert.equal(await head("s_sai"), shopBefore, "nothing went into the business's log");

    const team = await snapshot(admin, { shops: ["*"] });
    const kept = Object.values(team.world.notes).find((x) => x.text === "Owner asked us to call after 4 pm");
    assert.ok(kept, "the team's snapshot carries it");
    assert.equal(kept.by, "Priya (Admin)", "named by the server, not the device");

    const theirs = await snapshot(owner, { shops: ["s_sai", "platform"] });
    assert.equal(Object.keys(theirs.world.notes).length, 0);
    const live = await pull(ramesh, { platform: platformBefore });
    assert.equal(live.shops.platform.events.flatMap((e) => e.changes).filter((c) => c.table === "notes").length, 0, "the customer's device only moves its place on");
    const teamLive = await pull(admin, { platform: platformBefore });
    assert.ok(teamLive.shops.platform.events.some((e) => e.changes.some((c) => c.table === "notes")), "the team's other screens get it live");
  });

  test("each team role does only what it may", async () => {
    const [refused] = await push(agent, [m("shop.suspend", { shopId: "s_glow", reason: "Fake reviews" })]);
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? "", /Your role on the VyapaarMate team doesn't include this/);
    const [ticket] = (await pool().query("SELECT id FROM vm.row WHERE tbl = 'tickets' LIMIT 1")).rows;
    const [assignByAgent] = await push(agent, [m("case.assign", { ticketId: ticket.id, assignee: "a_agent" })]);
    assert.equal(assignByAgent.ok, false);
    const [assigned] = await push(lead, [m("case.assign", { ticketId: ticket.id, assignee: "a_agent" })]);
    assert.equal(assigned.ok, true, assigned.error);
    const [stranger] = await push(lead, [m("case.assign", { ticketId: ticket.id, assignee: "a_s_sai" })]);
    assert.equal(stranger.ok, false, "tickets go only to people on the team");
    assert.match(stranger.error ?? "", /isn't on the VyapaarMate team/);
    const [reply] = await push(agent, [m("ticket.reply", { ticketId: ticket.id, text: "We are looking into it" })]);
    assert.equal(reply.ok, true, reply.error);
  });

  test("a suspension holds on the server until the team lifts it", async () => {
    const [suspended] = await push(admin, [m("shop.suspend", { shopId: "s_sai", reason: "Food safety complaint" })]);
    assert.equal(suspended.ok, true, suspended.error);
    const told = await query<{ payload: { title: string; body: string } }>("SELECT payload FROM vm.job WHERE kind = 'billing.notify' AND dedupe LIKE 'shop.suspended:s_sai:%'");
    assert.equal(told.length, 1, "the owner hears of the suspension");
    assert.match(told[0].payload.body, /^Food safety complaint\. Customers can't order/);
    const [reopen] = await push(owner, [m("shop.open", { shopId: "s_sai", open: true })]);
    assert.equal(reopen.ok, false);
    assert.match(reopen.error ?? "", /VyapaarMate suspended/);
    const theirs = await snapshot(owner, { shops: ["s_sai"] });
    assert.equal(theirs.world.shops.s_sai.suspended?.reason, "Food safety complaint", "the owner sees why");
    const publicView = await snapshot(ramesh, { shops: ["s_sai"] });
    assert.equal(publicView.world.shops.s_sai.suspended, undefined, "customers don't see the reason");
    const [lifted] = await push(admin, [m("shop.unsuspend", { shopId: "s_sai" })]);
    assert.equal(lifted.ok, true, lifted.error);
    assert.equal((await query("SELECT 1 FROM vm.job WHERE kind = 'billing.notify' AND dedupe LIKE 'shop.unsuspended:s_sai:%'")).length, 1, "and of its lifting");
    const [open] = await push(owner, [m("shop.open", { shopId: "s_sai", open: true })]);
    assert.equal(open.ok, true, open.error);
  });

  test("switches the team turns off hold for every business", async () => {
    const [off] = await push(admin, [m("switch.set", { key: "registrations", on: false })]);
    assert.equal(off.ok, true, off.error);
    const [refused] = await push(ramesh, [
      m("shop.register", {
        name: "Ramesh Stores",
        local: "",
        script: "te",
        kind: "kirana",
        area: "Benz Circle",
        city: "Vijayawada",
        state: "Andhra Pradesh",
        phone: "9000001001",
        owner: "Ramesh",
        legalName: "Ramesh Stores",
        address: "12-3-45, Benz Circle, Vijayawada",
        gstin: "",
        fssai: "",
        upi: "ramesh@okaxis"
      })
    ]);
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? "", /can't register right now/);
    const [on] = await push(admin, [m("switch.set", { key: "registrations", on: true })]);
    assert.equal(on.ok, true, on.error);
  });
});
