/**
 * The VyapaarMate team and its audit log, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/team.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool } from "../db";
import { HttpError } from "../http";
import { adjustBalance } from "../billing/fees";
import { push, snapshot } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { listAudit } from "./audit";
import { changeRole, inviteTeammate, listTeam, removeTeammate, resendInvite } from "./team";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya (Admin)", job: null, ip: "10.1.1.1" };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const as = (id: string, name: string, job: string): Grant => ({ accountId: id, role: "admin", shopId: null, phone: null, device: `${id}-web`, name, job });

let n = 0;
const m = (name: string, args: unknown) => ({ id: `t${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}dd`.slice(0, 30), name, args, at: Date.now() });
const refused = (status: number, words?: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && (!words || words.test(e.message));

describe("The VyapaarMate team", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("only the team sees the team", async () => {
    const team = await listTeam(admin);
    assert.deepEqual(team.map((t) => [t.id, t.role, t.you]), [["a_admin", "Admin", true]]);
    await assert.rejects(listTeam(owner), refused(403));
  });

  let manju = "";
  test("an Admin invites by work email; the person chooses a password from the link", async () => {
    await assert.rejects(inviteTeammate(admin, { name: "Manju", email: "manju@gmail.com", role: "Support agent", languages: "" }, "http://localhost"), refused(400, /pshrinnovex\.in/));
    ({ id: manju } = await inviteTeammate(admin, { name: "Manju", email: "Manju@pshrinnovex.in", role: "Support agent", languages: "Telugu, English" }, "http://localhost"));
    const [row] = (await pool().query("SELECT role, job, email, languages, password_hash FROM vm.account WHERE id = $1", [manju])).rows;
    assert.deepEqual(row, { role: "admin", job: "Support agent", email: "manju@pshrinnovex.in", languages: "Telugu, English", password_hash: null });
    const tokens = await pool().query("SELECT 1 FROM vm.reset_token WHERE account_id = $1 AND expires_at > now() + interval '6 days'", [manju]);
    assert.equal(tokens.rowCount, 1, "the link lasts a week");
    const team = await listTeam(admin);
    assert.equal(team.find((t) => t.id === manju)?.state, "invited");
    await assert.rejects(inviteTeammate(admin, { name: "Manju", email: "manju@pshrinnovex.in", role: "Support agent", languages: "" }, "http://localhost"), refused(409, /already on the team/));
    await resendInvite(admin, manju, "http://localhost");
    const live = await pool().query("SELECT 1 FROM vm.reset_token WHERE account_id = $1 AND expires_at > now()", [manju]);
    assert.equal(live.rowCount, 1, "sending again replaces the old link");
  });

  test("only an Admin changes the team, and nobody changes their own role", async () => {
    const agent = as(manju, "Manju", "Support agent");
    await assert.rejects(inviteTeammate(agent, { name: "Ravi", email: "ravi@pshrinnovex.in", role: "Admin", languages: "" }, "http://localhost"), refused(403, /Only an Admin/));
    await assert.rejects(changeRole(agent, manju, "Admin"), refused(403, /Only an Admin/));
    await assert.rejects(changeRole(admin, "a_admin", "Support agent"), refused(400, /own role/));
    await changeRole(admin, manju, "Support lead");
    const team = await listTeam(admin);
    assert.equal(team.find((t) => t.id === manju)?.role, "Support lead");
  });

  test("a teammate's role holds on money too", async () => {
    await assert.rejects(adjustBalance(as(manju, "Manju", "Support lead"), "s_sai", 5000, "Goodwill"), refused(403, /doesn't include this/));
  });

  test("removing someone signs them out and puts their tickets back in the inbox", async () => {
    await pool().query("INSERT INTO vm.session (token_hash, account_id, device, kind, two_step_ok, expires_at) VALUES ('h_manju', $1, 'manju-web', 'web', true, now() + interval '1 hour')", [manju]);
    const [ticket] = (await pool().query("SELECT id FROM vm.row WHERE tbl = 'tickets' LIMIT 1")).rows;
    const [assigned] = await push(admin, [m("case.assign", { ticketId: ticket.id, assignee: manju })]);
    assert.equal(assigned.ok, true, assigned.error);
    await assert.rejects(removeTeammate(admin, "a_admin", "Testing"), refused(400, /yourself/));
    const done = await removeTeammate(admin, manju, "Left the company");
    assert.equal(done.unassigned, 1);
    assert.equal((await pool().query("SELECT 1 FROM vm.session WHERE account_id = $1", [manju])).rowCount, 0);
    assert.equal((await listTeam(admin)).some((t) => t.id === manju), false);
    const world = (await snapshot(admin, { shops: ["*"] })).world;
    assert.equal(world.cases[ticket.id].assignee, null);
    // Invited again later, they start over with a new password and authenticator.
    const again = await inviteTeammate(admin, { name: "Manju", email: "manju@pshrinnovex.in", role: "Support agent", languages: "" }, "http://localhost");
    assert.equal(again.id, manju);
  });

  test("the audit log keeps who did what, from where, and only the team reads it", async () => {
    const [note] = await push(admin, [m("note.add", { on: "shop", ref: "s_sai", text: "Called the owner about the menu" })]);
    assert.equal(note.ok, true, note.error);
    const entries = await listAudit(admin, 1);
    const said = entries.map((e) => `${e.who}: ${e.did} (${e.on})`);
    assert.ok(said.includes("Priya (Admin): Invited teammate (Manju, Support agent)"), said.join("\n"));
    assert.ok(said.some((s) => s.startsWith("Priya (Admin): Removed teammate (Manju: Left the company)")));
    assert.ok(said.some((s) => s.startsWith("Priya (Admin): Changed role (Manju: Support agent to Support lead)")));
    const fromSync = entries.find((e) => e.kind === "ticket" && e.did.includes("added a note"));
    assert.ok(fromSync, `a change through sync is logged too:\n${said.join("\n")}`);
    assert.equal(fromSync.from, "Web, 10.1.1.1");
    // A note is kept with the team's records, but the entry names the business it is about, and the shop's history has it.
    assert.equal(fromSync.on, "Sri Sai Tiffins");
    assert.ok((await listAudit(admin, 1, "s_sai")).some((e) => e.id === fromSync.id));
    const assignedTo = entries.find((e) => e.did.endsWith("assigned"));
    assert.ok(assignedTo && assignedTo.on !== "VyapaarMate", `a case names its ticket's business:\n${said.join("\n")}`);
    await assert.rejects(listAudit(owner, 1), refused(403));
  });
});
