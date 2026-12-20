import { randomBytes } from "node:crypto";
import { COMPANY } from "@/features/company";
import { PLAN_NAMES, SAC, periodEnd, rupees, type Cycle, type PaidPlan } from "@/features/billing/plans";
import type { PlanClaim } from "@/features/sync/model";
import type { PoolClient } from "pg";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { recordShopAudit } from "@/server/admin/audit";
import { requireTeamAction } from "@/server/admin/roles";
import { assertInvoicesReady, invoicesReady } from "@/server/payments/provider";
import type { Grant } from "@/server/sync/visibility";
import { MIN_TOPUP } from "@/features/billing/fees";
import { addToBalance } from "./fees";
import { financialYear, splitGst, stateCode } from "./gst";
import { billingDetails, cleanAddons, type Billing, longDate, notifyOwner, onPayment, periodBase, requireBilling, subscriptionOf, syncShop, type Sub } from "./service";
import { istDay } from "@/features/sync/model";

/**
 * Plans paid straight to VyapaarMate, without a payment gateway (docs/billing.md, "Paid directly"):
 * the owner pays our UPI ID or bank account (or hands cash to a team member) and sends the
 * reference; a team member checks the bank and records it from the team console. Recording issues
 * the GST invoice, starts or extends the plan and updates the shop live, through the same path as
 * a gateway payment (onPayment).
 */

export type Via = "upi" | "bank" | "cash" | "cheque";
export const VIA_NAMES: Record<Via, string> = { upi: "UPI", bank: "Bank transfer", cash: "Cash", cheque: "Cheque" };

const ms = (d: Date | null | undefined) => (d ? new Date(d).getTime() : null);
const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;

/** Where owners pay us directly. Set in the environment; anything not set is left off the page. */
export function payee() {
  const env = (name: string) => process.env[name]?.trim() || null;
  return {
    name: env("VM_PAY_NAME") ?? COMPANY.legalName,
    upi: env("VM_PAY_UPI_ID"),
    bank: env("VM_PAY_BANK_ACCOUNT") && env("VM_PAY_BANK_IFSC") ? { account: env("VM_PAY_BANK_ACCOUNT")!, ifsc: env("VM_PAY_BANK_IFSC")!, bank: env("VM_PAY_BANK_NAME") ?? "" } : null,
    phone: env("VM_PAY_PHONE") ?? COMPANY.supportPhone
  };
}

/**
 * What owners are shown to pay into: nothing until our GSTIN can go on the invoice, so no money
 * is sent that the team then could not record (assertInvoicesReady).
 */
export function ownerPayee() {
  const p = payee();
  return invoicesReady() ? p : { ...p, upi: null, bank: null };
}

/** A reference must be there for money that leaves a trace: 12 digits for UPI, 6 to 22 letters or digits for a bank transfer or cheque. */
function checkRef(via: Via, ref: string) {
  if (via === "upi" && !/^\d{12}$/.test(ref)) throw new HttpError(400, "The UPI reference is the 12-digit number in the payment's details.");
  if ((via === "bank" || via === "cheque") && !/^[A-Za-z0-9]{6,22}$/.test(ref)) throw new HttpError(400, via === "bank" ? "Add the bank reference (UTR) of the transfer." : "Add the cheque number.");
}

interface Window {
  kind: "start" | "renew" | "upgrade";
  from: number;
  to: number;
}

/** The period a direct payment covers: it extends the same plan from where it ends (or from the last paid-ahead period); a new plan starts now. */
async function windowFor(sub: Sub, plan: PaidPlan, cycle: Cycle, periods: number, now: number): Promise<Window> {
  const end = ms(sub.period_end);
  const [ahead] = await query<{ to: Date | null }>("SELECT max(period_end) AS to FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND kind <> 'addons' AND period_end > now()", [sub.shop_id]);
  const aheadTo = ms(ahead?.to);
  let kind: Window["kind"];
  let from: number;
  if (sub.status === "trialing" && end && end > now) {
    kind = "start";
    from = Math.max(end, aheadTo ?? 0);
  } else if (sub.plan === plan && end && end > now) {
    kind = "renew";
    from = Math.max(end, aheadTo ?? 0);
  } else if (sub.plan === plan && sub.status === "past_due" && end) {
    // A late renewal continues from where the plan ran out, so the days in between are paid for.
    kind = "renew";
    from = end;
  } else {
    kind = sub.plan === "free" || !end || end <= now ? "start" : "upgrade";
    from = now;
  }
  let to = from;
  for (let i = 0; i < periods; i += 1) to = periodEnd(to, cycle);
  return { kind, from, to };
}

/** What N periods cost at list price, with 18% GST. */
export function listTotal(sub: Sub, plan: PaidPlan, cycle: Cycle, periods: number, now: number) {
  const base = periodBase(plan, cycle, cleanAddons(sub.plan === "free" ? {} : sub.addons), sub, now) * periods;
  return { base, gst: Math.round(base * 0.18), total: base + Math.round(base * 0.18) };
}

/** The plan claim the shop row shows: an open one, or a rejected one from the last three days. */
export async function claimOnShop(shopId: string): Promise<PlanClaim | null> {
  const rows = await query<{ id: string; amount_paise: number; via: Via; ref: string | null; created_at: Date; status: PlanClaim["status"]; reason: string | null; purpose: "plan" | "fees" | null }>(
    `SELECT id, amount_paise, via, ref, created_at, status, reason, purpose FROM vm.billing_claim
      WHERE shop_id = $1 AND (status = 'open' OR (status = 'rejected' AND decided_at > now() - interval '3 days'))
      ORDER BY created_at DESC LIMIT 1`,
    [shopId]
  ).catch(() => []);
  const c = rows[0];
  if (!c) return null;
  return { id: c.id, amount: c.amount_paise, via: c.via, ref: c.ref ?? "", at: new Date(c.created_at).getTime(), status: c.status, purpose: c.purpose ?? "plan", ...(c.reason ? { reason: c.reason } : {}) };
}

export interface ClaimInput {
  shopId: string;
  /** "plan": a plan payment; "fees": a top-up of the order fees balance. */
  purpose?: "plan" | "fees";
  plan: PaidPlan;
  cycle: Cycle;
  periods: number;
  amountPaise: number;
  via: Via;
  ref?: string;
  note?: string;
}

/** The owner says they paid us directly. The team sees it at once and checks the bank. */
export async function claimPlanPayment(grant: Grant, input: ClaimInput) {
  requireBilling(grant, input.shopId);
  assertInvoicesReady();
  if (grant.role === "admin") throw new HttpError(400, "The team records payments from the team console.");
  const ref = (input.ref ?? "").replace(/\s+/g, "");
  checkRef(input.via, ref);
  if (input.via === "cash") throw new HttpError(400, "Cash goes to a VyapaarMate team member, who records it for you.");
  const [dup] = await query("SELECT 1 FROM vm.billing_claim WHERE ref = $1 AND status <> 'rejected' AND ref <> '' LIMIT 1", [ref]);
  if (dup) throw new HttpError(409, "This reference was already sent. The team is checking it.");
  const fees = input.purpose === "fees";
  if (fees && input.amountPaise < MIN_TOPUP) throw new HttpError(400, `The smallest top-up is ${rupees(MIN_TOPUP)}.`);
  // One open claim per shop: a new one replaces the last.
  await query("UPDATE vm.billing_claim SET status = 'rejected', reason = 'Replaced by a newer payment', decided_at = now() WHERE shop_id = $1 AND status = 'open'", [input.shopId]);
  const id = newId("bc");
  await query(
    `INSERT INTO vm.billing_claim (id, shop_id, account_id, plan, cycle, periods, amount_paise, via, ref, note, purpose) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, input.shopId, grant.accountId, fees ? null : input.plan, fees ? null : input.cycle, fees ? 1 : input.periods, input.amountPaise, input.via, ref, (input.note ?? "").trim().slice(0, 200) || null, fees ? "fees" : "plan"]
  );
  await syncShop(input.shopId);
  return { id, status: "open" as const };
}

export interface RecordInput extends ClaimInput {
  /** When the money arrived (defaults to now). */
  receivedAt?: number;
  claimId?: string;
}

/** A team member records money a shop paid directly: invoice, plan and the shop's screens update. */
export async function recordPlanPayment(grant: Grant, input: RecordInput, now = Date.now()) {
  requireTeamAction(grant, "billing.record");
  assertInvoicesReady();
  const ref = (input.ref ?? "").replace(/\s+/g, "");
  if (input.via !== "cash") checkRef(input.via, ref);
  const [shop] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'shops' AND id = $1", [input.shopId]);
  if (!shop) throw new HttpError(404, "No such business.");
  if (input.purpose === "fees") return recordTopup(grant, { ...input, ref }, now);
  if (ref) {
    const [used] = await query<{ shop_id: string }>("SELECT shop_id FROM vm.billing_order WHERE provider = 'manual' AND payment_ref = $1 AND status = 'paid' LIMIT 1", [ref]);
    if (used) throw new HttpError(409, `This reference is already recorded${used.shop_id === input.shopId ? " for this business" : " for another business"}.`);
  }
  const sub = await subscriptionOf(input.shopId);
  const periods = Math.max(1, Math.min(input.cycle === "year" ? 3 : 24, Math.floor(input.periods)));
  const window = await windowFor(sub, input.plan, input.cycle, periods, now);
  const list = listTotal(sub, input.plan, input.cycle, periods, now);
  const total = Math.round(input.amountPaise);
  if (!(total >= 100)) throw new HttpError(400, "Enter the amount received.");
  if (total > list.total * 2) throw new HttpError(400, `That is more than twice the price (${rupees(list.total)}). Check the amount.`);
  // The amount received includes 18% GST.
  const taxable = Math.round(total / 1.18);
  const gst = total - taxable;
  const lines = [{ text: `${PLAN_NAMES[input.plan]} plan, ${periods} ${input.cycle}${periods > 1 ? "s" : ""}, ${longDate(window.from)} to ${longDate(window.to)} (SAC ${SAC})`, amount: Math.max(taxable, list.base) }];
  if (taxable < list.base) lines.push({ text: "Discount", amount: taxable - list.base });
  const billing = await billingDetails(input.shopId, null);
  const id = newId("bo");
  const receivedAt = input.receivedAt && input.receivedAt <= now + 60_000 ? input.receivedAt : now;
  await query(
    `INSERT INTO vm.billing_order (id, shop_id, account_id, kind, plan, cycle, addons, lines, base_paise, credit_paise, gst_paise, total_paise, method, provider, billing, period_start, period_end, expires_at,
       received_via, received_by, received_note, received_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$10,$11,'once','manual',$12,to_timestamp($13/1000.0),to_timestamp($14/1000.0), now() + interval '1 day', $15, $16, $17, to_timestamp($18/1000.0))`,
    [id, input.shopId, grant.accountId, window.kind, input.plan, input.cycle, JSON.stringify(cleanAddons(sub.plan === "free" ? {} : sub.addons)), JSON.stringify(lines), taxable, gst, total, JSON.stringify(billing), window.from, window.to, input.via, grant.accountId, (input.note ?? "").trim().slice(0, 200) || null, receivedAt]
  );
  await onPayment(id, "paid", ref || `${VIA_NAMES[input.via]} ${istDay(receivedAt)}`, total);
  const [order] = await query<{ status: string }>("SELECT status FROM vm.billing_order WHERE id = $1", [id]);
  if (order?.status !== "paid") throw new HttpError(500, "The payment could not be applied. Nothing was changed for the shop.");
  if (input.claimId) {
    await query("UPDATE vm.billing_claim SET status = 'confirmed', decided_at = now(), decided_by = $2, billing_order_id = $3 WHERE id = $1 AND shop_id = $4", [input.claimId, grant.accountId, id, input.shopId]);
  } else {
    // A payment recorded for a shop settles its open claim too.
    await query("UPDATE vm.billing_claim SET status = 'confirmed', decided_at = now(), decided_by = $2, billing_order_id = $3 WHERE shop_id = $1 AND status = 'open' AND coalesce(purpose, 'plan') = 'plan'", [input.shopId, grant.accountId, id]);
  }
  await syncShop(input.shopId);
  const [invoice] = await query<{ id: string; number: string }>("SELECT id, number FROM vm.invoice WHERE billing_order_id = $1", [id]);
  console.log(`[billing] ${grant.accountId} recorded ${rupees(total)} ${input.via} for ${input.shopId} (${id})`);
  await recordShopAudit(grant, "billing", `Recorded a ${rupees(total)} ${VIA_NAMES[input.via]} payment for the ${PLAN_NAMES[input.plan]} plan`, input.shopId);
  return { orderId: id, from: window.from, to: window.to, invoiceId: invoice?.id ?? null, invoice: invoice?.number ?? null };
}

/** The team couldn't find the money: the owner is told why, live and on their phone. */
export async function rejectPlanClaim(grant: Grant, claimId: string, reason: string) {
  requireTeamAction(grant, "billing.reject");
  const [claim] = await query<{ shop_id: string; amount_paise: number; status: string }>("SELECT shop_id, amount_paise, status FROM vm.billing_claim WHERE id = $1", [claimId]);
  if (!claim) throw new HttpError(404, "No such payment.");
  if (claim.status !== "open") throw new HttpError(409, "This payment was already checked.");
  await query("UPDATE vm.billing_claim SET status = 'rejected', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1", [claimId, reason.trim().slice(0, 200), grant.accountId]);
  await syncShop(claim.shop_id);
  await notifyOwner(claim.shop_id, "We couldn't find your payment", `${rupees(claim.amount_paise)}: ${reason.trim()}. Check the reference in Plan and billing, or call us.`);
  await recordShopAudit(grant, "billing", `Couldn't find a ${rupees(claim.amount_paise)} payment: ${reason.trim().slice(0, 120)}`, claim.shop_id);
  return { ok: true };
}

/** What the owner's Plan page shows for paying directly: where to pay, list prices, the open claim. */
export async function directSummary(shopId: string, sub: Sub, now: number) {
  const plans: { plan: PaidPlan; cycle: Cycle; total: number }[] = [];
  for (const plan of ["growth", "pro"] as PaidPlan[]) for (const cycle of ["month", "year"] as Cycle[]) plans.push({ plan, cycle, total: listTotal(sub, plan, cycle, 1, now).total });
  return { payee: ownerPayee(), prices: plans, claim: await claimOnShop(shopId) };
}

/** The team console's lists: payments to check, plans ending soon and late renewals. */
export async function directAdmin() {
  const claims = await query<{ id: string; shop_id: string; name: string | null; phone: string | null; plan: PaidPlan; cycle: Cycle; periods: number; amount_paise: number; via: Via; ref: string | null; note: string | null; status: string; reason: string | null; created_at: Date; decided_at: Date | null; purpose: "plan" | "fees" | null }>(
    `SELECT c.*, r.data->>'name' AS name, r.data->>'phone' AS phone FROM vm.billing_claim c LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = c.shop_id
      WHERE c.status = 'open' OR c.decided_at > now() - interval '14 days' ORDER BY (c.status = 'open') DESC, c.created_at DESC LIMIT 100`
  ).catch(() => []);
  const due = await query<{ shop_id: string; name: string | null; phone: string | null; plan: PaidPlan; cycle: Cycle; status: string; period_end: Date; ahead: boolean }>(
    `SELECT s.shop_id, r.data->>'name' AS name, r.data->>'phone' AS phone, s.plan, s.cycle, s.status, s.period_end,
            EXISTS (SELECT 1 FROM vm.billing_order b WHERE b.shop_id = s.shop_id AND b.status = 'paid' AND b.period_start >= s.period_end - interval '1 second') AS ahead
       FROM vm.subscription s LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = s.shop_id
      WHERE s.plan <> 'free' AND s.period_end IS NOT NULL AND s.period_end < now() + interval '10 days' AND NOT s.cancel_at_end
      ORDER BY s.period_end LIMIT 300`
  );
  return {
    payee: payee(),
    invoicesReady: invoicesReady(),
    claims: claims.map((c) => ({ id: c.id, purpose: c.purpose ?? "plan", shopId: c.shop_id, shop: c.name ?? c.shop_id, phone: c.phone, plan: c.plan, cycle: c.cycle, periods: c.periods, amount: c.amount_paise, via: c.via, ref: c.ref ?? "", note: c.note, status: c.status, reason: c.reason, at: new Date(c.created_at).getTime() })),
    due: due.filter((d) => !d.ahead).map((d) => ({ shopId: d.shop_id, shop: d.name ?? d.shop_id, phone: d.phone, plan: d.plan, planName: PLAN_NAMES[d.plan], cycle: d.cycle, status: d.status, endsAt: new Date(d.period_end).getTime(), late: new Date(d.period_end).getTime() < Date.now() }))
  };
}

// ---------------------------------------------------------------- order fee top-ups

/** A top-up of the order fees balance the team recorded: balance, GST invoice, the owner's screens. */
async function recordTopup(grant: Grant, input: RecordInput & { ref: string }, now: number) {
  const amount = Math.round(input.amountPaise);
  if (amount < MIN_TOPUP) throw new HttpError(400, `The smallest top-up is ${rupees(MIN_TOPUP)}.`);
  if (input.ref) {
    const [used] = await query("SELECT 1 FROM vm.fee_ledger WHERE kind = 'topup' AND ref = $1 LIMIT 1", [input.ref]);
    if (used) throw new HttpError(409, "This reference is already recorded as a top-up.");
  }
  const receivedAt = input.receivedAt && input.receivedAt <= now + 60_000 ? input.receivedAt : now;
  const state = await addToBalance(input.shopId, amount, "topup", `${VIA_NAMES[input.via]}${input.note ? `, ${input.note.trim().slice(0, 120)}` : ""}`, input.ref || null, grant.accountId);
  const invoice = await feeInvoice(input.shopId, amount, input.ref, receivedAt);
  const claimWhere = input.claimId ? "id = $1 AND shop_id = $4" : "shop_id = $4 AND status = 'open' AND purpose = 'fees' AND $1::text IS NULL";
  await query(`UPDATE vm.billing_claim SET status = 'confirmed', decided_at = now(), decided_by = $2 WHERE ${claimWhere.replace('$4', '$3')}`, [input.claimId ?? null, grant.accountId, input.shopId]);
  await syncShop(input.shopId);
  await notifyOwner(input.shopId, "Balance topped up", `${rupees(amount)} added. Your VyapaarMate balance is ${rupees(state.balance)}${state.paused ? "" : "; online orders are on"}.`);
  console.log(`[fees] ${grant.accountId} recorded a ${rupees(amount)} top-up for ${input.shopId}`);
  return { orderId: null, from: receivedAt, to: receivedAt, invoiceId: invoice.id, invoice: invoice.number, balance: state.balance };
}

/** A GST invoice for prepaid order fees (series VMF), numbered without gaps like plan invoices. */
async function feeInvoice(shopId: string, total: number, ref: string, at: number) {
  const buyer = await billingDetails(shopId, null);
  return tx((db) => writeFeeInvoice(db, shopId, buyer, total, ref, at, false));
}

/** Writes the order fees invoice in the caller's transaction. Test payments get their own series (VMFT). */
export async function writeFeeInvoice(db: PoolClient, shopId: string, buyer: Billing, total: number, ref: string, at: number, test: boolean) {
  const fy = financialYear(at);
  const series = `${test ? "VMFT" : "VMF"}/${fy.slice(2)}`;
  const { rows } = await db.query<{ last: number }>("INSERT INTO vm.invoice_counter (series, last) VALUES ($1, 1) ON CONFLICT (series) DO UPDATE SET last = vm.invoice_counter.last + 1 RETURNING last", [series]);
  const number = `${series}/${String(rows[0].last).padStart(6, "0")}`;
  const taxable = Math.round(total / 1.18);
  const gst = total - taxable;
  const sellerState = (process.env.VM_COMPANY_STATE_CODE || "").trim() || stateCode(null, COMPANY.gstin);
  const split = splitGst(gst, sellerState, buyer.stateCode);
  const id = `inv_${randomBytes(8).toString("hex")}`;
  await db.query(
    `INSERT INTO vm.invoice (id, number, kind, shop_id, seller, buyer, lines, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise)
     VALUES ($1,$2,'invoice',$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id,
      number,
      shopId,
      JSON.stringify({ name: COMPANY.legalName, gstin: COMPANY.gstin, address: COMPANY.office, stateCode: sellerState }),
      JSON.stringify(buyer),
      JSON.stringify([{ text: `VyapaarMate order fees, prepaid${ref ? ` (payment ${ref})` : ""} (SAC ${SAC})`, amount: taxable }]),
      taxable,
      split.cgst,
      split.sgst,
      split.igst,
      total
    ]
  );
  return { id, number };
}
