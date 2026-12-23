import type { Change, Table, World } from "@/features/sync/model";
import { accessOf, teamCan, teamCanAny, type TeamAccess } from "@/features/team";

/**
 * Who may see what. A business's own people see everything of that business, and so do VyapaarMate's
 * Admins; others on the team see what their role covers (teamSees). Anyone else sees the public menu (shop, sections, items, offers) plus their own
 * orders, payments, messages and customer record, found by the phone they verified, by the
 * account that placed the order (someone signed in by email) or by an order's tracking link.
 */

export interface Grant {
  accountId: string | null;
  role: "customer" | "owner" | "staff" | "admin";
  /** The business an owner or staff member works for. */
  shopId: string | null;
  /** Verified phone (customers). */
  phone: string | null;
  device: string;
  /** Orders this viewer holds a tracking link for. */
  orderIds?: ReadonlySet<string>;
  /** The signed-in person's name, and an admin's team role (features/team.ts). */
  name?: string;
  job?: string | null;
  /** What an admin's role may see and do, read with the session (server/auth/session.ts). */
  access?: TeamAccess;
  /** The address the request came from, kept in the team's audit log. */
  ip?: string;
}

export const PUBLIC = "*";
export const BUSINESS = "";

/** Who may see an order and what hangs off it: the phone on it, the account that placed it, a tracking link. */
export function orderAudience(order: Record<string, unknown>) {
  return `p:${order.phone}|o:${order.id}${order.account ? `|a:${order.account}` : ""}`;
}

/**
 * Who may see a ticket besides the business and admins: the customer on it, by phone or account. A
 * report on an order also reaches whoever holds the order's tracking link; a chat with support (no
 * business) never does.
 */
export function ticketAudience(ticket: Record<string, unknown>) {
  if (!ticket.phone && !ticket.account) return BUSINESS;
  return [ticket.phone ? `p:${ticket.phone}` : "", ticket.orderId && ticket.shopId ? `o:${ticket.orderId}` : "", ticket.account ? `a:${ticket.account}` : ""].filter(Boolean).join("|");
}

/** Shop fields only the business and admins see. */
const PRIVATE_SHOP_FIELDS = ["reviewNote", "plan", "addons", "planEnds", "planStatus", "founding", "planClaim", "fees", "geoAnchor", "pendingChange", "billSeq", "creditSeq", "suspended"] as const;

/** What someone on the team may see and do. Nobody else has team access. */
export function accessIn(grant: Grant): TeamAccess {
  return grant.role === "admin" ? (grant.access ?? accessOf(grant.job)) : [];
}

/** Whether someone on the team may see a business's or the platform's records of one kind. */
export function teamSees(grant: Grant, table: Table | "history", row?: Record<string, unknown>) {
  const access = accessIn(grant);
  switch (table) {
    case "shops":
      return teamCanAny(access, "shops.see", "billing.see");
    case "categories":
    case "items":
    case "offers":
    // Whether orders, offers, sign-ups or Mitra are paused: the whole team should know.
    case "settings":
      return true;
    case "orders":
    case "payments":
    case "messages":
    case "customers":
      return teamCan(access, "orders.see");
    case "tickets":
    case "cases":
      return teamCan(access, "support.see");
    case "notes":
      return row ? teamCan(access, row.on === "shop" ? "shops.see" : "support.see") : access === "all";
    case "coupons":
      return teamCan(access, "billing.see");
    case "incidents":
    case "deletions":
      return teamCan(access, "data.see");
    // A day's totals per shop, without its customers.
    case "history":
      return teamCanAny(access, "shops.see", "orders.see", "system.see");
    default:
      return access === "all";
  }
}

/** Runs the business, or is a VyapaarMate Admin. */
export function isStaffOf(grant: Grant, shopId: string) {
  return accessIn(grant) === "all" || ((grant.role === "owner" || grant.role === "staff") && grant.shopId === shopId);
}

/** The audience of one change, worked out when it is written (`after` is the world with it applied). */
export function audienceOf(change: Change, before: World, after: World): string {
  const row = (table: Table) => ((after[table] as Record<string, unknown>)[change.id] ?? (before[table] as Record<string, unknown>)[change.id]) as Record<string, unknown> | undefined;
  switch (change.table) {
    case "shops":
    case "categories":
    case "items":
    case "offers":
      return PUBLIC;
    case "orders": {
      const order = row("orders");
      return order ? orderAudience(order) : BUSINESS;
    }
    case "payments": {
      const payment = row("payments");
      const order = payment ? ((after.orders[String(payment.orderId)] ?? before.orders[String(payment.orderId)]) as unknown as Record<string, unknown> | undefined) : undefined;
      return order ? orderAudience(order) : BUSINESS;
    }
    case "customers": {
      const customer = row("customers");
      return customer ? `p:${customer.phone}` : BUSINESS;
    }
    case "tickets": {
      const ticket = row("tickets");
      return ticket ? ticketAudience(ticket) : BUSINESS;
    }
    case "messages": {
      const message = row("messages");
      const customer = message ? ((after.customers[String(message.customerId)] ?? before.customers[String(message.customerId)]) as unknown as Record<string, unknown> | undefined) : undefined;
      const placed = message?.orderId ? ((after.orders[String(message.orderId)] ?? before.orders[String(message.orderId)]) as unknown as Record<string, unknown> | undefined) : undefined;
      const order = message?.orderId ? `|o:${message.orderId}${placed?.account ? `|a:${placed.account}` : ""}` : "";
      return customer ? `p:${customer.phone}${order}` : BUSINESS;
    }
    default:
      return BUSINESS;
  }
}

export function canSee(grant: Grant, audience: string) {
  if (audience === PUBLIC) return true;
  if (!audience) return false;
  for (const part of audience.split("|")) {
    if (grant.phone && part === `p:${grant.phone}`) return true;
    if (grant.accountId && part === `a:${grant.accountId}`) return true;
    if (grant.orderIds && part.startsWith("o:") && grant.orderIds.has(part.slice(2))) return true;
  }
  return false;
}

/** Removes the business-only fields from a shop row or patch. */
export function publicShop<T extends Record<string, unknown>>(row: T): T {
  const copy = { ...row };
  for (const key of PRIVATE_SHOP_FIELDS) delete copy[key];
  return copy;
}

/** What one viewer receives of a change, or null when it is not theirs to see. */
export function shapeChange(grant: Grant, shopId: string, change: Change, audience: string): Change | null {
  if (isStaffOf(grant, shopId) || (grant.role === "admin" && teamSees(grant, change.table, change.op === "put" ? (change.row as Record<string, unknown>) : undefined))) return change;
  if (!canSee(grant, audience)) return null;
  if (change.table !== "shops") return change;
  if (change.op === "put") return { ...change, row: publicShop(change.row as Record<string, unknown>) };
  if (change.op === "patch") {
    const patch = publicShop(change.patch);
    return Object.keys(patch).length ? { ...change, patch } : null;
  }
  return change;
}

/** A row as one viewer may read it, or null. */
export function shapeRow(grant: Grant, table: Table, shopId: string, row: Record<string, unknown>, audience: string): Record<string, unknown> | null {
  if (isStaffOf(grant, shopId) || (grant.role === "admin" && teamSees(grant, table, row))) return row;
  if (!canSee(grant, audience)) return null;
  return table === "shops" ? publicShop(row) : row;
}
