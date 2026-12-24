/**
 * What each role on the VyapaarMate team sees and does, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/access.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { ACCESS_AREAS, accessOf, PERMISSIONS, type Permission } from "@/features/team";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { grantFor, SESSION_COOKIE } from "../auth/session";
import { sha256 } from "../auth/tokens";
import { adminBilling } from "../billing/admin";
import { feeSummary } from "../billing/fees";
import { cancel, summary } from "../billing/service";
import { sameOwner } from "../businesses";
import { pool } from "../db";
import { HttpError } from "../http";
import { listDocuments } from "../media/service";
import { listIssues, opsSummary } from "../ops/admin";
import { connectKeys, gatewayAccount } from "../payments/orders";
import { listPreRegistrations } from "../preregister";
import { pull, push, snapshot } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { listAudit } from "./audit";
import { lookBoard } from "./look";
import { mitraUse } from "./mitra";
import { gatewayEvents } from "./payments";
import { consoleSettings } from "./settings";
import { changeRole, inviteTeammate, listTeam } from "./team";
import { listRoles, removeRole, saveRole } from "./team-roles";
import { templatesInUse } from "./templates";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const base = { role: "admin" as const, shopId: null, phone: null };
const admin: Grant = { ...base, accountId: "a_admin", device: "admin-web", name: "Priya (Admin)", job: null };
const agent: Grant = { ...base, accountId: "a_agent", device: "agent-web", name: "Manju", job: "Support agent" };
/** Someone with exactly these permissions. */
const only = (...access: Permission[]): Grant => ({ ...base, accountId: "a_agent", device: "only-web", name: "Only", job: "Night shift", access });

let n = 0;
const m = (name: string, args: unknown) => ({ id: `x${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}cc`.slice(0, 30), name, args, at: Date.now() });
const refused = (status: number, words?: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && (!words || words.test(e.message));
const count = (rows: object) => Object.keys(rows).length;
const cookie = (token: string) => new Request("http://localhost/", { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
const signIn = (id: string, token: string) =>
  pool().query("INSERT INTO vm.session (token_hash, account_id, device, kind, two_step_ok, expires_at) VALUES ($1, $2, $3, 'web', true, now() + interval '1 hour')", [sha256(token), id, `${id}-web`]);

describe("What each role sees and does", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    await pool().query("DELETE FROM vm.team_role");
    await pool().query("INSERT INTO vm.account (id, email, name, role, job) VALUES ('a_agent', 'manju@pshrinnovex.in', 'Manju', 'admin', 'Support agent'), ('a_acct', 'ravi@pshrinnovex.in', 'Ravi', 'admin', 'Accountant')");
    for (const mutation of [
      m("note.add", { on: "shop", ref: "s_sai", text: "Call after 4 pm" }),
      m("note.add", { on: "ticket", ref: "t_1", text: "Owner is travelling" }),
      m("incident.start", { title: "Export link shared by mistake" }),
      m("coupon.add", { code: "GROW10", kind: "percent", value: 10, plan: "growth", limit: null, ends: null })
    ]) {
      const [done] = await push(admin, [mutation]);
      assert.equal(done.ok, true, done.error);
    }
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("each record reaches only the roles that see it", async () => {
    const all = (await snapshot(admin, { shops: ["*"] })).world;
    const nothing = (await snapshot(only(), { shops: ["*"] })).world;
    // Which permission opens which records; everything else stays empty.
    const opens: [Permission, (keyof typeof all)[]][] = [
      ["orders.see", ["orders", "payments", "messages", "customers", "history"]],
      ["support.see", ["tickets", "notes"]],
      ["billing.see", ["coupons"]],
      ["data.see", ["incidents"]],
      ["shops.see", ["notes", "history"]],
      ["system.see", ["history"]],
      ["prereg.see", []],
      ["audit.see", []]
    ];
    const closed = ["orders", "payments", "messages", "customers", "tickets", "cases", "notes", "coupons", "incidents", "deletions", "history"] as const;
    for (const table of closed) assert.equal(count(nothing[table]), 0, `no access sees no ${table}`);
    for (const table of ["orders", "payments", "messages", "customers", "tickets", "notes", "coupons", "incidents", "history"] as const) assert.ok(count(all[table]) > 0, `the sample has ${table}`);
    for (const [permission, tables] of opens) {
      const world = (await snapshot(only(permission), { shops: ["*"] })).world;
      for (const table of closed) assert.equal(count(world[table]) > 0, tables.includes(table), `${permission}: ${table}`);
    }
    // Team notes follow what they are about.
    assert.deepEqual(Object.values((await snapshot(only("shops.see"), { shops: ["*"] })).world.notes).map((x) => x.on), ["shop"]);
    assert.deepEqual(Object.values((await snapshot(only("support.see"), { shops: ["*"] })).world.notes).map((x) => x.on), ["ticket"]);
  });

  test("a shop's plan and team details reach only the roles that see shops or billing", async () => {
    const seen = async (grant: Grant) => (await snapshot(grant, { shops: ["*"] })).world.shops.s_sai;
    assert.ok("plan" in (await seen(only("shops.see"))));
    assert.ok("plan" in (await seen(only("billing.see"))));
    const plain = await seen(only("support.see"));
    assert.equal(plain.name, "Sri Sai Tiffins");
    assert.equal("plan" in plain || "geoAnchor" in plain || "suspended" in plain, false);
  });

  test("live changes follow the same rule, without a summary of what was left out", async () => {
    const heads = (await snapshot(admin, { shops: ["*"] })).heads;
    const item = (await pool().query("SELECT id FROM vm.row WHERE tbl = 'items' AND shop_id = 's_sai' LIMIT 1")).rows[0].id;
    const customer: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-phone" };
    const [placed] = await push(customer, [m("order.place", { shopId: "s_sai", customer: { name: "Ramesh", phone: "9000001001", updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: item, qty: 1 }], method: "UPI" })]);
    assert.equal(placed.ok, true, placed.error);
    const [note] = await push(admin, [m("note.add", { on: "ticket", ref: "t_1", text: "Second call done" })]);
    assert.equal(note.ok, true, note.error);
    const live = async (grant: Grant) => {
      const got = await pull(grant, { s_sai: heads.s_sai, platform: heads.platform });
      return Object.values(got.shops).flatMap((s) => s.events);
    };
    const tables = async (grant: Grant) => [...new Set((await live(grant)).flatMap((e) => e.changes.map((c) => c.table)))];
    assert.ok((await tables(admin)).includes("orders"));
    assert.ok((await tables(only("orders.see"))).includes("orders"));
    const engineer = { ...base, accountId: "a_agent", device: "eng-web", name: "Eng", job: "Engineer" };
    assert.deepEqual((await tables(engineer)).filter((t) => ["orders", "customers", "messages", "notes"].includes(t)), []);
    for (const event of await live(engineer)) assert.doesNotMatch(event.summary, /Ramesh/);
    assert.ok((await tables(agent)).includes("notes"));
    assert.equal((await pull(engineer, { s_sai: heads.s_sai })).shops.s_sai.head, (await pull(admin, { s_sai: heads.s_sai })).shops.s_sai.head, "their place in the log still moves on");
  });

  test("each page's own data needs its permission", async () => {
    const pages: [string, Permission, (grant: Grant) => Promise<unknown>][] = [
      ["billing", "billing.see", (g) => adminBilling(g)],
      ["a shop's prepaid balance", "billing.see", (g) => feeSummary(g, "s_sai")],
      ["a shop's plan", "billing.see", (g) => summary(g, "s_sai")],
      ["gateway events", "orders.see", (g) => gatewayEvents(g)],
      ["pre-registrations", "prereg.see", (g) => listPreRegistrations(g, {} as never)],
      ["settings", "settings.see", (g) => consoleSettings(g)],
      ["icon and festivals", "settings.see", (g) => lookBoard(g)],
      ["templates", "system.see", (g) => templatesInUse(g)],
      ["Mitra's use", "system.see", (g) => mitraUse(g)],
      ["system health", "system.see", (g) => opsSummary(g)],
      ["problems", "system.see", (g) => listIssues(g, { status: "open", app: "", area: "", q: "", shop: "", range: "7d" } as never)],
      ["a shop's documents", "shops.review", (g) => listDocuments(g, "s_sai")],
      ["an owner's other shops", "shops.review", (g) => sameOwner(g, "s_sai")],
      ["a shop's gateway", "shops.see", (g) => gatewayAccount(g, "s_sai")],
      ["the audit log", "audit.see", (g) => listAudit(g, 7)]
    ];
    for (const [page, permission, read] of pages) {
      await assert.doesNotReject(read(admin), page);
      await assert.doesNotReject(read(only(permission)), `${permission} opens ${page}`);
      const rest = PERMISSIONS.filter((p) => p !== permission && !(page === "the audit log" && p === "shops.review"));
      await assert.rejects(read(only(...rest)), refused(403), `everything but ${permission} doesn't open ${page}`);
    }
  });

  test("a role that approves reads the approvals of the log, one that sees shops reads a shop's", async () => {
    await pool().query("INSERT INTO vm.audit (who, kind, did, on_what, shop_id) VALUES ('Priya', 'approval', 'Sri Sai Tiffins approved and listed', 'Sri Sai Tiffins', 's_sai'), ('Priya', 'billing', 'Refunded an invoice', 'Sri Sai Tiffins', 's_sai')");
    assert.deepEqual([...new Set((await listAudit(only("shops.review"), 7)).map((e) => e.kind))], ["approval"]);
    assert.ok((await listAudit(only("shops.see"), 7, "s_sai")).length >= 2);
    await assert.rejects(listAudit(only("support.see"), 7, "s_sai"), refused(403));
  });

  test("the list of people let in early goes only to those who let people in", async () => {
    await pool().query(`INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ('launch', '{"open": true, "day": null, "guests": [{"who": "9876543210", "name": "Asha"}]}', 'Priya') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    assert.equal((await consoleSettings(only("settings.see", "settings.launch"))).edit.launch.guests.length, 1);
    assert.equal((await consoleSettings(only("settings.see"))).edit.launch.guests.length, 0);
    await pool().query("DELETE FROM vm.platform_setting WHERE key = 'launch'");
  });

  test("only an Admin acts as a shop's owner: its plan, its payment keys, its menu and its details", async () => {
    const everything = only(...PERMISSIONS);
    await assert.rejects(cancel(everything, "s_sai"), refused(403, /Only an Admin/));
    await assert.rejects(connectKeys(everything, "s_sai", { appId: "TEST12345", secret: "secret123456" }), refused(403));
    const item = (await pool().query("SELECT id FROM vm.row WHERE tbl = 'items' AND shop_id = 's_sai' LIMIT 1")).rows[0].id;
    for (const [name, args] of [
      ["item.price", { itemId: item, price: 100 }],
      ["shop.open", { shopId: "s_sai", open: false }],
      ["shop.update", { shopId: "s_sai", patch: { upi: "someone@okaxis" } }],
      ["shop.update", { shopId: "s_sai", patch: { reachKm: 4, phone: "9876543210" } }]
    ] as const) {
      const [done] = await push(everything, [m(name, args)]);
      assert.equal(done.ok, false, name);
      assert.match(done.error ?? "", /Only an Admin/, name);
    }
    const [reach] = await push(only("shops.see", "shops.update"), [m("shop.update", { shopId: "s_sai", patch: { reachKm: 4 } })]);
    assert.equal(reach.ok, true, reach.error);
  });

  test("an Admin changes what a role may do: it holds from the next request, and its people sign in again", async () => {
    await signIn("a_agent", "agent-token-1");
    assert.deepEqual((await grantFor(cookie("agent-token-1"))).access, accessOf("Support agent"));
    const [ticket] = (await pool().query("SELECT id FROM vm.row WHERE tbl = 'tickets' AND data->>'status' <> 'RESOLVED' LIMIT 1")).rows;
    const [given] = await push(admin, [m("case.assign", { ticketId: ticket.id, assignee: "a_agent" })]);
    assert.equal(given.ok, true, given.error);
    const [wrong] = await push(admin, [m("case.assign", { ticketId: ticket.id, assignee: "a_acct" })]);
    assert.match(wrong.error ?? "", /doesn't answer tickets/);

    await saveRole(admin, { name: "Support agent", team: "Support", access: ["support.see", "orders.see", "not.real"], add: false });
    assert.equal((await grantFor(cookie("agent-token-1"))).role, "customer", "signed out");
    await signIn("a_agent", "agent-token-2");
    const now = await grantFor(cookie("agent-token-2"));
    assert.deepEqual(now.access, ["support.see", "orders.see"]);
    const [reply] = await push(now, [m("ticket.reply", { ticketId: ticket.id, text: "Looking into it" })]);
    assert.equal(reply.ok, false);
    assert.equal((await snapshot(admin, { shops: ["*"] })).world.cases[ticket.id].assignee, null, "a role that can't answer keeps no tickets");
    assert.equal((await listTeam(admin)).find((p) => p.id === "a_agent")?.answers, false);

    const role = (await listRoles()).find((r) => r.name === "Support agent");
    assert.equal(role?.changed?.by, "Priya (Admin)");
    await removeRole(admin, "Support agent");
    assert.deepEqual((await listRoles()).find((r) => r.name === "Support agent")?.access, accessOf("Support agent"), "back as it came");
    await assert.rejects(removeRole(admin, "Support agent"), refused(404, /already as it came/));
  });

  test("an Admin adds a role in a new team and gives it to someone; it goes only once nobody has it", async () => {
    await saveRole(admin, { name: "Field visitor", team: "Field work", access: ["shops.update"], add: true });
    const made = (await listRoles()).find((r) => r.name === "Field visitor");
    assert.deepEqual([made?.team, made?.access, made?.ready], ["Field work", ["shops.see", "shops.update"], false]);
    for (const [name, words] of [["field visitor", /already a role/], ["Admin", /already a role/], ["ADMIN", /already a role/], ["x", /3 to 40/], ["<b>Boss</b>", /3 to 40/]] as const) {
      await assert.rejects(saveRole(admin, { name, team: "Support", access: ["shops.see"], add: true }), (e: unknown) => e instanceof HttpError && words.test(e.message), name);
    }
    await assert.rejects(saveRole(admin, { name: "Empty role", team: "Support", access: [], add: true }), refused(400, /at least one/));
    await saveRole(admin, { name: "Weekend agent", team: "support", access: ["support.reply"], add: true });
    assert.equal((await listRoles()).find((r) => r.name === "Weekend agent")?.team, "Support", "the team's own spelling");

    const { id } = await inviteTeammate(admin, { name: "Kiran", email: "kiran@pshrinnovex.in", role: "Field visitor", languages: "" }, "http://localhost");
    assert.equal((await listTeam(admin)).find((p) => p.id === id)?.team, "Field work");
    await assert.rejects(removeRole(admin, "Field visitor"), refused(409, /1 person has this role/));
    await changeRole(admin, id, "Weekend agent");
    await removeRole(admin, "Field visitor");
    assert.equal((await listRoles()).some((r) => r.name === "Field visitor"), false);
    await assert.rejects(changeRole(admin, id, "Field visitor"), refused(400, /Choose a role/));
    // A role that vanished some other way opens nothing.
    await pool().query("DELETE FROM vm.team_role WHERE name = 'Weekend agent'");
    await signIn(id, "kiran-token-1");
    assert.deepEqual((await grantFor(cookie("kiran-token-1"))).access, []);
  });

  test("only Admins change roles, Admin can't be changed, and the last Admin stays", async () => {
    const everything = only(...PERMISSIONS);
    await assert.rejects(saveRole(everything, { name: "Support agent", team: "Support", access: [...PERMISSIONS], add: false }), refused(403, /Only an Admin/));
    await assert.rejects(saveRole(everything, { name: "Mine", team: "Support", access: ["shops.see"], add: true }), refused(403));
    await assert.rejects(removeRole(everything, "Support agent"), refused(403));
    await assert.rejects(changeRole(everything, "a_agent", "Admin"), refused(403));
    await assert.rejects(saveRole(admin, { name: "Admin", team: "Management", access: ["shops.see"], add: false }), refused(400, /always has everything/));
    await assert.rejects(removeRole(admin, "Admin"), refused(404));
    await changeRole(admin, "a_agent", "Admin");
    const second: Grant = { ...agent, job: "Admin" };
    // Two Admins take each other's role at the same moment: one of them stays.
    const both = await Promise.allSettled([changeRole(admin, "a_agent", "Viewer"), changeRole(second, "a_admin", "Viewer")]);
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await listTeam(admin)).filter((p) => p.role === "Admin").length, 1);
  });

  test("what a role may do is in the audit log, in words", async () => {
    const said = (await listAudit(admin, 1)).map((e) => `${e.did}: ${e.on}`);
    assert.ok(said.includes("Changed what a role may do: Support agent: Support (see only), Orders and payments"), said.join("\n"));
    assert.ok(said.includes("Added a role: Field visitor: Shops (correct pins)"));
    assert.ok(said.some((s) => s.startsWith("Put a role back as it came: Support agent")));
    assert.ok(said.some((s) => s.startsWith("Removed a role: Field visitor")));
  });

  test("every area has a page behind its first permission", () => {
    for (const area of ACCESS_AREAS) assert.match(area.permits[0].key, /\.see$/);
  });
});
