import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { cleanPhone, phonePattern, type Change, type Deletion } from "@/features/sync/model";
import { inr } from "@/features/sync/format";
import { startCode, startEmailCode, verifyCode } from "@/server/auth/otp";
import { clearSessionCookie, requireSession } from "@/server/auth/session";
import { pepper } from "@/server/auth/tokens";
import { query } from "@/server/db";
import { body, clientIp, HttpError, json } from "@/server/http";
import { codeRoutes, hidden } from "@/server/notify/senders";
import { provider } from "@/server/payments/provider";
import { commitSystem } from "@/server/sync/service";
import { PLATFORM } from "@/server/sync/store";

/**
 * Deleting an account at its owner's request (the apps, and /delete-account on the website).
 * - A customer's sign-in goes; shops keep their bills for past orders, without the login.
 * - Staff leave the business's team and their sign-in goes.
 * - An owner's businesses close with the account: they leave the apps and the website, the plan
 *   and UPI AutoPay stop, the shop's own payment keys are removed, its staff leave the team, and
 *   queued WhatsApp offers are not sent. Bills, payments and VyapaarMate's GST invoices stay, as tax
 *   law requires. Not while an order or a customer's payment is still open.
 * The team's Deletions page gets a record that keeps only the last digits of the number.
 */

type Who = { id: string; role: "customer" | "owner" | "staff" | "admin"; phone: string | null; email: string | null; name: string; shop_id: string | null };

export interface DeletionPlan {
  role: "customer" | "owner" | "staff";
  name: string;
  /** The businesses that close with an owner's account. */
  businesses: { id: string; name: string }[];
  /** The business a staff member leaves. */
  team: string | null;
  /** Why it can't be deleted yet, or null. */
  blocked: string | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The account a code was sent to, by phone or email. */
export async function accountFor(target: { phone?: string; email?: string }): Promise<Who | null> {
  const [account] = target.phone
    ? await query<Who>("SELECT id, role, phone, email, name, shop_id FROM vm.account WHERE phone = $1", [target.phone])
    : await query<Who>("SELECT id, role, phone, email, name, shop_id FROM vm.account WHERE email = $1", [target.email ?? ""]);
  return account ?? null;
}

async function accountById(id: string): Promise<Who> {
  const [account] = await query<Who>("SELECT id, role, phone, email, name, shop_id FROM vm.account WHERE id = $1", [id]);
  if (!account) throw new HttpError(404, "This account is already deleted");
  if (account.role === "admin") throw new HttpError(403, "Team accounts are removed by a team owner on the console");
  return account;
}

/** An owner's businesses that close with the account: those nobody else owns, not closed already. */
async function ownedBusinesses(account: Who) {
  return query<{ id: string; name: string }>(
    `SELECT o.shop_id AS id, coalesce(r.data->>'name', o.shop_id) AS name
       FROM vm.owner_shop o LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = o.shop_id
      WHERE o.account_id = $1
        AND coalesce(r.data->>'status', '') <> 'CLOSED'
        AND NOT EXISTS (SELECT 1 FROM vm.owner_shop x WHERE x.shop_id = o.shop_id AND x.account_id <> $1)
      ORDER BY o.created_at, o.shop_id`,
    [account.id]
  );
}

/** Orders still running, and customers' payments or refunds still going through, at these businesses. */
async function stillOpen(businesses: { id: string; name: string }[]): Promise<string | null> {
  if (!businesses.length) return null;
  const ids = businesses.map((b) => b.id);
  const orders = await query<{ shop_id: string; n: number }>(
    "SELECT shop_id, count(*)::int AS n FROM vm.row WHERE tbl = 'orders' AND shop_id = ANY($1) AND data->>'status' NOT IN ('DELIVERED', 'CANCELLED') GROUP BY shop_id",
    [ids]
  );
  const nameOf = (id: string) => businesses.find((b) => b.id === id)?.name ?? id;
  if (orders.length === 1) return `Finish or cancel the ${plural(orders[0].n, "open order")} at ${nameOf(orders[0].shop_id)} first, then delete your account`;
  if (orders.length > 1) return `Finish or cancel the open orders first: ${orders.map((o) => `${o.n} at ${nameOf(o.shop_id)}`).join(", ")}`;
  const [paying] = await query<{ shop_id: string }>(
    "SELECT shop_id FROM vm.order_payment WHERE shop_id = ANY($1) AND (status = 'refunding' OR (status = 'created' AND expires_at > now())) LIMIT 1",
    [ids]
  );
  if (paying) return `A customer's payment or refund is still going through at ${nameOf(paying.shop_id)}, so try again in an hour`;
  return null;
}

/** What deleting this account does, and whether something must be finished first. */
export async function deletionPlan(accountId: string): Promise<DeletionPlan> {
  const account = await accountById(accountId);
  if (account.role === "owner") {
    const businesses = await ownedBusinesses(account);
    return { role: "owner", name: account.name, businesses, team: null, blocked: await stillOpen(businesses) };
  }
  if (account.role === "staff") {
    const [shop] = account.shop_id ? await query<{ name: string }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [account.shop_id]) : [];
    return { role: "staff", name: account.name, businesses: [], team: shop?.name ?? null, blocked: null };
  }
  return { role: "customer", name: account.name, businesses: [], team: null, blocked: null };
}

/**
 * Closes a business whose owner deleted their account. Safe to run again: each step leaves a closed
 * business as it is.
 */
export async function closeBusiness(shopId: string, name: string) {
  const [sub] = await query<{ mandate_ref: string | null; mandate_status: string | null }>("SELECT mandate_ref, mandate_status FROM vm.subscription WHERE shop_id = $1", [shopId]);
  if (sub?.mandate_ref && sub.mandate_status !== "cancelled") {
    // UPI AutoPay must stop at the bank before anything else goes, or it could still charge.
    try {
      await (await provider()).cancelMandate(sub.mandate_ref);
    } catch (error) {
      console.error(`[deletion] cancel mandate for ${shopId}: ${(error as Error).message}`);
      throw new HttpError(502, "We couldn't stop your UPI AutoPay just now, so nothing was deleted; try again in a few minutes");
    }
  }
  await query(
    `UPDATE vm.subscription SET plan = 'free', cycle = 'month', status = 'active', period_start = NULL, period_end = NULL, cancel_at_end = false,
            next_plan = NULL, next_cycle = NULL, next_addons = NULL, renewal = 'once', addons = '{}', grace_until = NULL, reminded = '[]',
            mandate_status = CASE WHEN mandate_ref IS NULL THEN NULL ELSE 'cancelled' END, updated_at = now()
      WHERE shop_id = $1`,
    [shopId]
  );
  await query("UPDATE vm.billing_order SET status = 'cancelled' WHERE shop_id = $1 AND status = 'created'", [shopId]);
  // The shop's own payment keys are the owner's secrets: they go.
  await query("DELETE FROM vm.gateway_account WHERE shop_id = $1", [shopId]);
  // Staff leave the team as customers, like a removal from Team: their business sign-ins end.
  const staff = await query<{ id: string }>("UPDATE vm.account SET role = 'customer', shop_id = NULL, job = NULL WHERE shop_id = $1 AND role = 'staff' RETURNING id", [shopId]);
  if (staff.length) {
    const ids = staff.map((s) => s.id);
    await query("DELETE FROM vm.session WHERE account_id = ANY($1)", [ids]);
    await query("DELETE FROM vm.push_token WHERE account_id = ANY($1) AND app = 'business'", [ids]);
  }
  const queued = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'messages' AND shop_id = $1 AND data->>'status' = 'QUEUED'", [shopId]);
  const changes: Change[] = [
    { table: "shops", op: "patch", id: shopId, patch: { status: "CLOSED", open: false, plan: "FREE", addons: {}, planEnds: null, planStatus: "active", autoConfirm: false } },
    ...queued.map((m): Change => ({ table: "messages", op: "patch", id: m.id, patch: { status: "CANCELLED" } }))
  ];
  await commitSystem(shopId, "shop.closed", `${name} closed: its owner deleted their account`, changes, "server");
}

/** What the team may still owe a closed business: the topped-up order-fee balance and plan time paid ahead. */
async function owed(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  // Only money the owner topped up comes back, never our welcome credit.
  const [fees] = await query<{ paise: number }>(
    `SELECT coalesce(sum(LEAST(a.balance_paise, coalesce(t.paid, 0))), 0)::int AS paise
       FROM vm.fee_account a
       LEFT JOIN (SELECT shop_id, sum(amount_paise) AS paid FROM vm.fee_ledger WHERE kind = 'topup' GROUP BY shop_id) t ON t.shop_id = a.shop_id
      WHERE a.shop_id = ANY($1) AND a.balance_paise > 0`,
    [ids]
  );
  const [ahead] = await query<{ paise: number }>("SELECT coalesce(sum(total_paise), 0)::int AS paise FROM vm.billing_order WHERE shop_id = ANY($1) AND status = 'paid' AND period_start > now()", [ids]);
  const out: string[] = [];
  if (fees?.paise) out.push(`refund the ${inr(fees.paise)} order-fee balance`);
  if (ahead?.paise) out.push(`refund ${inr(ahead.paise)} paid for a period not started`);
  return out;
}

/** Deletes the account now (after a fresh code). Answers what was done. */
export async function deleteAccount(accountId: string): Promise<DeletionPlan> {
  const plan = await deletionPlan(accountId);
  if (plan.blocked) throw new HttpError(409, plan.blocked);
  const account = await accountById(accountId);
  for (const business of plan.businesses) await closeBusiness(business.id, business.name);
  const refunds = await owed(plan.businesses.map((b) => b.id));
  await query("DELETE FROM vm.account WHERE id = $1", [account.id]);
  await query("DELETE FROM vm.preregistration WHERE phone = $1 OR email = $2", [account.phone, account.email]);

  const contact = account.phone ?? account.email;
  const label = plan.role === "owner" ? "Owner" : plan.role === "staff" ? "Staff" : "Customer";
  const what =
    plan.role === "owner"
      ? [`Sign-in deleted; ${plan.businesses.length ? `${plan.businesses.map((b) => b.name).join(", ")} closed` : "no business to close"}; bills and invoices kept`, ...refunds.map((r) => `to do: ${r}`)].join("; ")
      : plan.role === "staff"
        ? `Sign-in deleted; left ${plan.team ?? "their business"}'s team`
        : "Sign-in deleted; orders stay with the shops as bills";
  const record: Deletion = { id: `del_${randomUUID().replace(/-/g, "").slice(0, 16)}`, kind: "account", who: contact ? `${label} ${hidden(contact)}` : `A ${label.toLowerCase()}`, what, at: Date.now() };
  const summary = plan.role === "owner" ? `A business owner deleted their account${plan.businesses.length ? ` and closed ${plural(plan.businesses.length, "business", "businesses")}` : ""}` : `A ${label.toLowerCase()} deleted their account`;
  await commitSystem(PLATFORM, "account.deleted", summary, [{ table: "deletions", op: "put", id: record.id, row: record }], "server");
  return plan;
}

// ---------- A short pass between checking the code and deleting ----------

const TICKET_MINUTES = 10;
const sign = (body: string) => createHmac("sha256", pepper()).update(`delete-account\0${body}`).digest("base64url");

/** Proof that the code for this account was just checked, good for 10 minutes. */
export function deletionTicket(accountId: string, now = Date.now()) {
  const body = `${accountId}.${now + TICKET_MINUTES * 60_000}`;
  return `${body}.${sign(body)}`;
}

/** The account a ticket is for; refuses one that is changed or older than 10 minutes. */
export function ticketAccount(ticket: string, now = Date.now()): string {
  const cut = ticket.lastIndexOf(".");
  const body = cut > 0 ? ticket.slice(0, cut) : "";
  const given = Buffer.from(cut > 0 ? ticket.slice(cut + 1) : "");
  const want = Buffer.from(body ? sign(body) : "");
  if (!body || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(400, "Start again and ask for a new code");
  const dot = body.lastIndexOf(".");
  const until = Number(body.slice(dot + 1));
  if (!Number.isFinite(until) || until < now) throw new HttpError(400, "That took more than 10 minutes, so ask for a new code");
  return body.slice(0, dot);
}

// ---------- The requests ----------

const contact = z.union([
  z.object({ phone: z.string().transform((v) => cleanPhone(v)).refine((v) => phonePattern.test(v), "Enter a 10-digit Indian mobile number") }),
  z.object({ email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com").max(120) })
]);

/** Sends a code to the phone or email of the account to delete (the website, and the Business app). */
export async function sendDeletionCode(request: Request) {
  const input = await body(request, contact);
  const byPhone = "phone" in input;
  if (byPhone && !codeRoutes().phone) throw new HttpError(400, "Codes by phone are not on yet, so use the email on your account");
  const account = await accountFor(input);
  if (!account) throw new HttpError(404, byPhone ? "No VyapaarMate account uses this number" : "No VyapaarMate account uses this email");
  if (account.role === "admin") throw new HttpError(403, "Team accounts are removed by a team owner on the console");
  const ip = clientIp(request);
  return json(byPhone ? await startCode(input.phone, "delete", ip) : await startEmailCode(input.email, "delete", ip));
}

/** Checks the code: answers what deleting does, and a 10-minute ticket to go ahead. */
export async function checkDeletionCode(request: Request) {
  const raw = await body(request, z.record(z.string(), z.unknown()));
  const to = contact.safeParse(raw.phone === undefined ? { email: raw.email } : { phone: raw.phone });
  const code = z.object({ otpId: z.string().max(40), code: z.string().max(10) }).safeParse(raw);
  if (!to.success || !code.success) throw new HttpError(400, "Start again and ask for a new code");
  await verifyCode(code.data.otpId, "phone" in to.data ? to.data.phone : to.data.email, code.data.code, "delete");
  const account = await accountFor(to.data);
  if (!account) throw new HttpError(404, "This account is already deleted");
  return json({ ticket: deletionTicket(account.id), ...(await deletionPlan(account.id)) });
}

/** Deletes the account a ticket is for. */
export async function confirmDeletion(request: Request) {
  const input = await body(request, z.object({ ticket: z.string().max(200) }));
  return json({ ok: true, ...(await deleteAccount(ticketAccount(input.ticket))) });
}

/** What deleting the signed-in account does (the apps show it before asking for a code). */
export async function signedInPlan(request: Request) {
  const session = await requireSession(request);
  return json(await deletionPlan(session.account.id));
}

/** Deletes the signed-in account, only within 10 minutes of signing in with a code. */
export async function deleteSignedIn(request: Request) {
  const session = await requireSession(request);
  const [fresh] = await query<{ ok: boolean }>("SELECT created_at > now() - interval '10 minutes' AS ok FROM vm.session WHERE token_hash = $1", [session.tokenHash]);
  if (!fresh?.ok) throw new HttpError(401, "Confirm with a new code first");
  const done = await deleteAccount(session.account.id);
  return clearSessionCookie(json({ ok: true, ...done }) as NextResponse);
}
