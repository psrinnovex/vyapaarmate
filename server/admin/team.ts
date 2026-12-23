import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { accessOf, ADMIN_ROLE, READY_ROLES, roleName, teamCan, teamEmailPattern, type Teammate } from "@/features/team";
import { newToken, sha256 } from "@/server/auth/tokens";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { consoleInviteEmail } from "@/server/notify/email";
import { sendEmail } from "@/server/notify/senders";
import type { Grant } from "@/server/sync/visibility";
import { recordAudit } from "./audit";
import { requireTeamAction } from "./roles";
import { lockTeam, returnTickets, roleOf } from "./team-roles";

/**
 * The VyapaarMate team: admin accounts, each with a role in `job` (features/team.ts, team-roles.ts).
 * An Admin adds people by work email (they choose a password from the link, then set up the
 * authenticator), changes roles and removes people. A new role or removal signs the person out at once.
 */

export type { Teammate };

const INVITE_DAYS = 7;

export async function listTeam(grant: Grant): Promise<Teammate[]> {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const rows = await query<{ id: string; name: string; email: string | null; job: string | null; languages: string | null; ready: boolean; last_seen: Date | null; team: string | null; access: string[] | null }>(
    `SELECT a.id, a.name, a.email, a.job, a.languages, a.password_hash IS NOT NULL AS ready, r.team, r.access,
            (SELECT max(s.last_seen) FROM vm.session s WHERE s.account_id = a.id) AS last_seen
       FROM vm.account a LEFT JOIN vm.team_role r ON r.name = a.job WHERE a.role = 'admin' AND a.disabled_at IS NULL ORDER BY a.created_at, a.id`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email ?? "",
    role: roleName(r.job),
    team: roleName(r.job) === ADMIN_ROLE ? "Management" : (READY_ROLES.find((x) => x.name === r.job)?.team ?? r.team ?? ""),
    answers: teamCan(accessOf(r.job, r.access), "ticket.reply"),
    languages: r.languages ?? "",
    state: r.ready ? "active" : "invited",
    lastSeen: r.last_seen ? r.last_seen.getTime() : null,
    you: r.id === grant.accountId
  }));
}

async function sendInvite(id: string, email: string, name: string, role: string, by: string, origin: string) {
  const token = newToken();
  await query("INSERT INTO vm.reset_token (token_hash, account_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))", [sha256(token), id, INVITE_DAYS]);
  const base = process.env.NEXT_PUBLIC_APP_URL || origin;
  await sendEmail(email, consoleInviteEmail({ name, by, role, days: INVITE_DAYS, url: `${base}/reset-password/new?token=${token}&email=${encodeURIComponent(email)}` }));
}

export interface InviteInput {
  name: string;
  email: string;
  role: string;
  languages: string;
}

export async function inviteTeammate(grant: Grant, input: InviteInput, origin: string) {
  requireTeamAction(grant, "team.invite");
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (name.length < 2) throw new HttpError(400, "Add their name.");
  const email = input.email.trim().toLowerCase();
  if (!teamEmailPattern.test(email)) throw new HttpError(400, "Use their @pshrinnovex.in work email.");
  const role = (await roleOf(input.role)).name;
  const languages = input.languages.replace(/\s+/g, " ").trim().slice(0, 80) || "English";
  const [existing] = await query<{ id: string; role: string; disabled_at: Date | null }>("SELECT id, role, disabled_at FROM vm.account WHERE email = $1", [email]);
  let id: string;
  if (existing && (existing.role !== "admin" || !existing.disabled_at)) {
    throw new HttpError(409, existing.role === "admin" ? "This person is already on the team." : "This email already has a VyapaarMate account for a business or a customer. Use another work email.");
  } else if (existing) {
    // Someone removed earlier comes back: a new password and a new authenticator.
    id = existing.id;
    await query("UPDATE vm.account SET name = $2, job = $3, languages = $4, password_hash = NULL, totp_secret = NULL, disabled_at = NULL WHERE id = $1", [id, name, role, languages]);
    await query("DELETE FROM vm.recovery_code WHERE account_id = $1", [id]);
  } else {
    id = `a_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await query("INSERT INTO vm.account (id, email, name, role, job, languages) VALUES ($1, $2, $3, 'admin', $4, $5)", [id, email, name, role, languages]);
  }
  await sendInvite(id, email, name, role, grant.name || "The VyapaarMate team", origin);
  await recordAudit({ grant, kind: "team", did: "Invited teammate", on: `${name}, ${role}` });
  return { id };
}

async function teammate(id: string) {
  const [row] = await query<{ id: string; name: string; email: string; job: string | null; ready: boolean }>(
    "SELECT id, name, email, job, password_hash IS NOT NULL AS ready FROM vm.account WHERE id = $1 AND role = 'admin' AND disabled_at IS NULL",
    [id]
  );
  if (!row) throw new HttpError(404, "This person isn't on the team any more.");
  return row;
}

/** Whether someone else stays an Admin, so the team is never left without one. The caller holds the team's lock, so two Admins can't drop each other at once. */
async function anotherAdmin(db: PoolClient, id: string) {
  const { rowCount } = await db.query("SELECT 1 FROM vm.account WHERE role = 'admin' AND disabled_at IS NULL AND id <> $1 AND (job IS NULL OR job = 'Admin') LIMIT 1", [id]);
  if (!rowCount) throw new HttpError(409, "The team needs at least one Admin.");
}

/** Gives someone another role. They are signed out, so nothing the old role loaded stays on their screen. */
export async function changeRole(grant: Grant, id: string, role: string) {
  requireTeamAction(grant, "team.role");
  if (id === grant.accountId) throw new HttpError(400, "Another Admin changes your own role.");
  const to = await roleOf(role);
  const person = await teammate(id);
  const was = roleName(person.job);
  if (was === to.name) return { ok: true, unassigned: 0 };
  await tx(async (db) => {
    await lockTeam(db);
    if (was === ADMIN_ROLE) await anotherAdmin(db, id);
    await db.query("UPDATE vm.account SET job = $2 WHERE id = $1", [id, to.name]);
    await db.query("DELETE FROM vm.session WHERE account_id = $1", [id]);
    await recordAudit({ grant, kind: "team", did: "Changed role", on: `${person.name}: ${was} to ${to.name}` }, db);
  });
  return { ok: true, unassigned: teamCan(to.access, "ticket.reply") ? 0 : await returnTickets([person], `${person.name}'s`) };
}

export async function resendInvite(grant: Grant, id: string, origin: string) {
  requireTeamAction(grant, "team.invite");
  const person = await teammate(id);
  if (person.ready) throw new HttpError(409, `${person.name} has already set a password.`);
  await query("UPDATE vm.reset_token SET expires_at = now() WHERE account_id = $1 AND used_at IS NULL", [id]);
  await sendInvite(id, person.email, person.name, roleName(person.job), grant.name || "The VyapaarMate team", origin);
  await recordAudit({ grant, kind: "team", did: "Sent invite again", on: person.name });
  return { ok: true };
}

/** Removes someone: signed out on every device, unable to sign in, and their tickets back in the inbox. */
export async function removeTeammate(grant: Grant, id: string, reason: string) {
  requireTeamAction(grant, "team.remove");
  if (id === grant.accountId) throw new HttpError(400, "You can't remove yourself.");
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 200);
  if (why.length < 3) throw new HttpError(400, "Say why, for the audit log.");
  const person = await teammate(id);
  await tx(async (db) => {
    await lockTeam(db);
    if (roleName(person.job) === ADMIN_ROLE) await anotherAdmin(db, id);
    await db.query("UPDATE vm.account SET disabled_at = now() WHERE id = $1", [id]);
    await db.query("DELETE FROM vm.session WHERE account_id = $1", [id]);
    await db.query("UPDATE vm.reset_token SET expires_at = now() WHERE account_id = $1 AND used_at IS NULL", [id]);
    await recordAudit({ grant, kind: "team", did: "Removed teammate", on: `${person.name}: ${why}` }, db);
  });
  return { ok: true, unassigned: await returnTickets([person], `${person.name}'s`) };
}
