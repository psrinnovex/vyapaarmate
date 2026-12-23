import type { PoolClient } from "pg";
import { accessLine, accessOf, ADMIN_ROLE, READY_ROLES, TEAMS, teamCan, wholeAccess, type TeamAccess, type TeamRole } from "@/features/team";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { commitSystem } from "@/server/sync/service";
import { PLATFORM } from "@/server/sync/store";
import type { Grant } from "@/server/sync/visibility";
import { recordAudit } from "./audit";
import { requireTeamAction } from "./roles";

/**
 * The team's roles and what each may do: the ready-made ones (features/team.ts), as an Admin changed
 * them, and the ones the team added (vm.team_role). Only Admins change them, and Admin itself can't be
 * changed, so nobody can give themselves more. Everyone with a changed role signs in again with it.
 */

interface Saved {
  name: string;
  team: string;
  access: string[];
  updated_at: Date;
  updated_by: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Every role: Admin first, then team by team, ready-made before added. */
export async function listRoles(): Promise<TeamRole[]> {
  const saved = await query<Saved>("SELECT name, team, access, updated_at, updated_by FROM vm.team_role ORDER BY name");
  const changed = (s: Saved | undefined) => (s ? { at: s.updated_at.getTime(), by: s.updated_by } : null);
  const roles: TeamRole[] = [
    { name: ADMIN_ROLE, team: "Management", access: "all", ready: true, changed: null },
    ...READY_ROLES.map((r) => {
      const mine = saved.find((s) => s.name === r.name);
      return { name: r.name, team: r.team, access: accessOf(r.name, mine?.access), ready: true, changed: changed(mine) };
    }),
    ...saved.filter((s) => !READY_ROLES.some((r) => r.name === s.name)).map((s) => ({ name: s.name, team: s.team, access: accessOf(s.name, s.access), ready: false, changed: changed(s) }))
  ];
  const place = (team: string) => (TEAMS as readonly string[]).indexOf(team) + 1 || TEAMS.length + 1;
  return roles.sort((a, b) => place(a.team) - place(b.team) || (a.team < b.team ? -1 : a.team > b.team ? 1 : 0));
}

/** The role an Admin chose for someone. */
export async function roleOf(name: string): Promise<TeamRole> {
  const role = (await listRoles()).find((r) => r.name === name);
  if (!role) throw new HttpError(400, "Choose a role.");
  return role;
}

/** Changes to people's roles run one after another. */
export const lockTeam = (db: PoolClient) => db.query("SELECT pg_advisory_xact_lock(hashtext('vm.team'))");

/** Puts open tickets back in the inbox when the people they were given to can't answer them any more. */
export async function returnTickets(people: { id: string }[], whose: string) {
  const cases = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'cases' AND data->>'assignee' = ANY($1::text[])", [people.map((p) => p.id)]);
  if (cases.length) {
    await commitSystem(PLATFORM, "case.assigned", `${whose} tickets went back to the inbox`, cases.map((c) => ({ table: "cases" as const, op: "patch" as const, id: c.id, patch: { assignee: null, at: Date.now() } })), "server");
  }
  return cases.length;
}

/** Signs out everyone with the role; when it doesn't answer tickets any more, theirs go back to the inbox. */
async function apply(grant: Grant, name: string, access: TeamAccess, did: string, write: { sql: string; values: unknown[] }) {
  const people = await tx(async (db) => {
    await lockTeam(db);
    await db.query(write.sql, write.values);
    const { rows } = await db.query("SELECT id FROM vm.account WHERE role = 'admin' AND disabled_at IS NULL AND job = $1", [name]);
    await db.query("DELETE FROM vm.session WHERE account_id = ANY($1::text[])", [rows.map((r) => r.id)]);
    await recordAudit({ grant, kind: "team", did, on: access.length ? `${name}: ${accessLine(access)}` : name }, db);
    return rows as { id: string }[];
  });
  if (people.length && !teamCan(access, "ticket.reply")) await returnTickets(people, `${name}:`);
  return { ok: true, people: people.length };
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

/** Changes what a role may do, or adds a role (`add`), in a team there is or a new one. */
export async function saveRole(grant: Grant, input: { name: string; team: string; access: string[]; add: boolean }) {
  requireTeamAction(grant, "team.roles");
  const roles = await listRoles();
  const name = clean(input.name);
  const access = wholeAccess(input.access);
  if (!access.length) throw new HttpError(400, "Tick at least one thing this role may see");
  if (!input.add) {
    const role = roles.find((r) => r.name === name);
    if (!role) throw new HttpError(404, "This role was removed");
    if (role.access === "all") throw new HttpError(400, "An Admin always has everything");
    return apply(grant, name, access, "Changed what a role may do", {
      sql: "INSERT INTO vm.team_role (name, team, access, updated_by) VALUES ($1, $2, $3, $4) ON CONFLICT (name) DO UPDATE SET access = EXCLUDED.access, updated_at = now(), updated_by = EXCLUDED.updated_by",
      values: [name, role.team, access, grant.name || "An Admin"]
    });
  }
  if (!/^[\p{L}][\p{L}\p{M}\d &-]{2,39}$/u.test(name)) throw new HttpError(400, "Name the role in 3 to 40 letters");
  if (roles.some((r) => same(r.name, name))) throw new HttpError(409, `There is already a role called ${name}`);
  const team = clean(input.team);
  if (!/^[\p{L}][\p{L}\p{M}\d &-]{1,39}$/u.test(team)) throw new HttpError(400, "Name the team in 2 to 40 letters");
  return apply(grant, name, access, "Added a role", {
    // An existing team's own spelling, so "support" doesn't start a second Support.
    sql: "INSERT INTO vm.team_role (name, team, access, updated_by) VALUES ($1, $2, $3, $4)",
    values: [name, roles.find((r) => same(r.team, team))?.team ?? TEAMS.find((t) => same(t, team)) ?? team, access, grant.name || "An Admin"]
  });
}

/** Puts a ready-made role back as it came, or removes a role the team added once nobody has it. */
export async function removeRole(grant: Grant, name: string) {
  requireTeamAction(grant, "team.roles");
  const role = (await listRoles()).find((r) => r.name === name);
  if (!role || (role.ready && !role.changed)) throw new HttpError(404, role ? "This role is already as it came" : "This role was removed");
  const drop = { sql: "DELETE FROM vm.team_role WHERE name = $1", values: [name] };
  if (role.ready) return apply(grant, name, accessOf(name), "Put a role back as it came", drop);
  const [held] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.account WHERE role = 'admin' AND disabled_at IS NULL AND job = $1", [name]);
  if (held.n) throw new HttpError(409, `${held.n} ${held.n === 1 ? "person has" : "people have"} this role. Give them another role first`);
  return apply(grant, name, [], "Removed a role", drop);
}
