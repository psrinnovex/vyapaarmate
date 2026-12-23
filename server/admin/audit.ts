import { teamCan, type AuditEntry, type AuditKind } from "@/features/team";
import { query } from "@/server/db";
import { accessIn, type Grant } from "@/server/sync/visibility";
import { requireTeamSees } from "./roles";

/**
 * The team's audit log (vm.audit, migration 0022): who on the VyapaarMate team did what, to which
 * business, when and from where. Written by the server only, never changed, kept for a year.
 */

export type { AuditEntry, AuditKind };

/** The kind of a change a teammate made through sync, from the action's name. */
export function auditKind(action: string): AuditKind {
  if (action === "shop.review") return "approval";
  if (action.startsWith("item.") || action === "report.close") return "listing";
  if (action.startsWith("case.")) return "complaint";
  if (action.startsWith("ticket.") || action === "note.add") return "ticket";
  if (action.startsWith("incident.")) return "incident";
  if (action.startsWith("coupon.")) return "coupon";
  if (action === "switch.set") return "settings";
  return "shop";
}

export interface AuditInput {
  grant: Pick<Grant, "accountId" | "name" | "ip">;
  kind: AuditKind;
  did: string;
  on?: string;
  shopId?: string | null;
}

/** Adds an entry, in the caller's transaction when it has one, so it stands or falls with the change. */
export async function recordAudit(input: AuditInput, db?: { query: (sql: string, values: unknown[]) => Promise<unknown> }) {
  const values = [input.grant.accountId, input.grant.name || "VyapaarMate team", input.kind, input.did.slice(0, 300), (input.on ?? "").slice(0, 200), input.shopId ?? null, input.grant.ip ?? null];
  const sql = "INSERT INTO vm.audit (account_id, who, kind, did, on_what, shop_id, ip) VALUES ($1, $2, $3, $4, $5, $6, $7)";
  if (db) await db.query(sql, values);
  else await query(sql, values);
}

/** An entry about one business, named as the team knows it. */
export async function recordShopAudit(grant: AuditInput["grant"], kind: AuditKind, did: string, shopId: string) {
  const [shop] = await query<{ name: string | null }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  await recordAudit({ grant, kind, did, on: shop?.name ?? shopId, shopId });
}

/**
 * The newest entries first, for the Audit log page; `days` reaches back at most a year. A role that sees
 * shops reads one shop's entries, and one that approves them reads the approvals.
 */
export async function listAudit(grant: Grant, days: number, shopId?: string | null) {
  if (shopId) requireTeamSees(grant, "shops.see", "audit.see");
  else requireTeamSees(grant, "audit.see", "shops.review");
  const all = shopId || teamCan(accessIn(grant), "audit.see");
  const rows = await query<{ id: string; at: Date; who: string; kind: AuditKind; did: string; on_what: string; shop_id: string | null; ip: string | null }>(
    `SELECT id, at, who, kind, did, on_what, shop_id, ip FROM vm.audit WHERE at > now() - make_interval(days => $1)${shopId ? " AND shop_id = $2" : all ? "" : " AND kind = 'approval'"} ORDER BY at DESC, id DESC LIMIT 2000`,
    shopId ? [Math.min(Math.max(1, Math.round(days)), 366), shopId] : [Math.min(Math.max(1, Math.round(days)), 366)]
  );
  return rows.map<AuditEntry>((r) => ({ id: String(r.id), at: r.at.getTime(), who: r.who, did: r.did, on: r.on_what, from: r.ip ? `Web, ${r.ip}` : "Server", kind: r.kind, shopId: r.shop_id }));
}
