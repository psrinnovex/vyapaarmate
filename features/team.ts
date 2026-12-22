/**
 * The VyapaarMate team's roles (team console). Each admin account carries one in `job`; an admin
 * without one is a full Admin (the first accounts). The server checks these before any team action
 * runs, and the console shows only what a role may do.
 */

export type TeamRole = "Support agent" | "Support lead" | "Admin";
export const TEAM_ROLES: TeamRole[] = ["Support agent", "Support lead", "Admin"];

export const TEAM_ROLE_CAN: Record<TeamRole, string> = {
  "Support agent": "Answer tickets, look up orders, see shop details",
  "Support lead": "Plus assign tickets, approve shops, hide listings",
  Admin: "Plus suspend shops, plans and coupons, settings, team, incidents"
};

/** Teammates are invited with their work email at this domain. */
export const TEAM_EMAIL_DOMAIN = "pshrinnovex.in";
export const teamEmailPattern = /^[a-z0-9._%+-]+@pshrinnovex\.in$/;

const RANK: Record<TeamRole, number> = { "Support agent": 0, "Support lead": 1, Admin: 2 };

export function teamRoleOf(job: string | null | undefined): TeamRole {
  return TEAM_ROLES.includes(job as TeamRole) ? (job as TeamRole) : "Admin";
}

/** What a team action needs. Anything not listed needs a full Admin. */
const NEEDS: Record<string, TeamRole> = {
  // Support agent
  "ticket.reply": "Support agent",
  "ticket.status": "Support agent",
  "note.add": "Support agent",
  "case.ack": "Support agent",
  "case.link": "Support agent",
  // Support lead
  "case.assign": "Support lead",
  "report.close": "Support lead",
  "ticket.notice": "Support lead",
  "item.hide": "Support lead",
  "item.unhide": "Support lead",
  "shop.review": "Support lead",
  "shop.change": "Support lead",
  "shop.update": "Support lead",
  // Outside sync: Pre-registrations
  "prereg.contacted": "Support agent",
  // Outside sync: System health
  "ops.issue": "Support lead"
  // Everything else needs an Admin, among them team.invite, team.role, team.remove, billing.record,
  // billing.reject, billing.grant, billing.refund and fees.adjust.
};

export function teamCan(job: string | null | undefined, action: string) {
  return RANK[teamRoleOf(job)] >= RANK[NEEDS[action] ?? "Admin"];
}

export function teamRefusal(action: string) {
  const needs = NEEDS[action] ?? "Admin";
  return needs === "Admin" ? "Only an Admin on the VyapaarMate team can do this" : `Only a ${needs} or an Admin can do this`;
}

/** Someone on the team, as the Team page shows them (GET /api/v2/admin/team). */
export interface Teammate {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  languages: string;
  /** "invited" until they choose a password. */
  state: "active" | "invited";
  lastSeen: number | null;
  you: boolean;
}

export type AuditKind = "shop" | "approval" | "ticket" | "coupon" | "team" | "sign-in" | "listing" | "complaint" | "data" | "settings" | "incident" | "template" | "export" | "document" | "billing";

/** One line of the team's audit log (GET /api/v2/admin/audit). */
export interface AuditEntry {
  id: string;
  at: number;
  who: string;
  did: string;
  on: string;
  from: string;
  kind: AuditKind;
  shopId: string | null;
}
