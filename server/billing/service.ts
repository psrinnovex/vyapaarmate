import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { COMPANY } from "@/features/company";
import {
  ADDON_NAMES,
  ADDON_PRICE,
  AUTOPAY_LEAD_DAYS,
  CHECKOUT_MINUTES,
  DAY,
  FOUNDING,
  GRACE_DAYS,
  PLAN_NAMES,
  PLAN_RANK,
  RENEWAL_REMINDERS,
  SAC,
  addonsPrice,
  limitsWith,
  MONTHLY_PRICE,
  monthsLater,
  periodEnd,
  planPrice,
  rupees,
  type Addon,
  type Addons,
  type Cycle,
  type PaidPlan,
  type PlanId,
  type Renewal
} from "@/features/billing/plans";
import { launchRegion } from "@/features/billing/place";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { recordAudit } from "@/server/admin/audit";
import { requireTeamAction, requireTeamSees } from "@/server/admin/roles";
import { enqueue } from "@/server/jobs/queue";
import { appUrl, assertPaymentsOpen, provider, providerName, type Launch } from "@/server/payments/provider";
import { commitSystem } from "@/server/sync/service";
import type { Grant } from "@/server/sync/visibility";
import type { Coupon } from "@/features/sync/model";
import { couponFor, couponOff, markCouponUsed, showCouponUses } from "./coupons";
import { financialYear, splitGst, stateCode, validGstin } from "./gst";

/**
 * Plans and what shops pay us (docs/billing.md). The server is the only writer: a payment counts
 * once the gateway's webhook (or a status check) says it is paid, never on a redirect. Each shop's
 * effective plan is copied to its shop row, which the sync model reads for limits.
 */

export interface Sub {
  shop_id: string;
  plan: PlanId;
  cycle: Cycle;
  status: "active" | "trialing" | "past_due";
  founding: boolean;
  founding_region: string | null;
  price_lock_until: Date | null;
  period_start: Date | null;
  period_end: Date | null;
  cancel_at_end: boolean;
  next_plan: PlanId | null;
  next_cycle: Cycle | null;
  next_addons: Addons | null;
  renewal: Renewal;
  mandate_ref: string | null;
  mandate_status: "pending" | "active" | "paused" | "cancelled" | "failed" | null;
  addons: Addons;
  reminded: string[];
  grace_until: Date | null;
}

export interface BillingOrder {
  id: string;
  shop_id: string;
  account_id: string | null;
  kind: "start" | "upgrade" | "renew" | "addons";
  plan: PaidPlan;
  cycle: Cycle;
  addons: Addons;
  lines: Line[];
  base_paise: number;
  credit_paise: number;
  gst_paise: number;
  total_paise: number;
  method: Renewal;
  provider: string;
  provider_ref: string | null;
  status: "created" | "paid" | "failed" | "expired" | "cancelled";
  payment_ref: string | null;
  failure: string | null;
  billing: Billing;
  period_start: Date;
  period_end: Date;
  created_at: Date;
  expires_at: Date;
  paid_at: Date | null;
  /** A plan coupon used on this payment (server/billing/coupons). */
  coupon?: string | null;
}

export interface Line {
  text: string;
  amount: number;
}

export interface Billing {
  name: string;
  address: string;
  state: string;
  stateCode: string | null;
  gstin: string | null;
  email: string | null;
  phone: string;
}

const ms = (d: Date | null | undefined) => (d ? new Date(d).getTime() : null);
const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;
const toUpper = (plan: PlanId) => plan.toUpperCase() as "FREE" | "GROWTH" | "PRO";

export function cleanAddons(addons: Addons | null | undefined): Addons {
  const out: Addons = {};
  for (const key of Object.keys(ADDON_PRICE) as Addon[]) {
    const n = Math.max(0, Math.min(50, Math.floor(Number(addons?.[key] ?? 0))));
    if (n) out[key] = n;
  }
  return out;
}

// ---------------------------------------------------------------- reading

export async function subscriptionOf(shopId: string, db?: PoolClient): Promise<Sub> {
  const run = db ? (sql: string, p: unknown[]) => db.query(sql, p).then((r) => r.rows) : (sql: string, p: unknown[]) => query(sql, p);
  await run("INSERT INTO vm.subscription (shop_id) VALUES ($1) ON CONFLICT DO NOTHING", [shopId]);
  const [sub] = (await run(`SELECT * FROM vm.subscription WHERE shop_id = $1${db ? " FOR UPDATE" : ""}`, [shopId])) as Sub[];
  return sub;
}

async function shopData(shopId: string) {
  const [row] = await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  if (!row) throw new HttpError(404, "This business no longer exists.");
  return row.data;
}

async function ownerOf(shopId: string) {
  const [owner] = await query<{ id: string; phone: string | null; email: string | null; name: string | null }>(
    `SELECT id, phone, email, name FROM vm.account a
      WHERE role = 'owner' AND disabled_at IS NULL AND (shop_id = $1 OR EXISTS (SELECT 1 FROM vm.owner_shop o WHERE o.account_id = a.id AND o.shop_id = $1))
      ORDER BY created_at LIMIT 1`,
    [shopId]
  );
  return owner ?? null;
}

/** Owners manage their own plan. A VyapaarMate Admin can manage any, and a role that sees billing can look. */
export function requireBilling(grant: Grant, shopId: string, look = false) {
  if (grant.role === "admin") return look ? requireTeamSees(grant, "billing.see") : requireTeamAction(grant, "billing.owner");
  if (grant.role === "owner" && grant.shopId === shopId) return;
  if (!grant.accountId) throw new HttpError(401, "Sign in to continue.");
  throw new HttpError(403, "Only the owner can change this business's plan.");
}

const foundingPrice = (sub: Sub, now: number) => Boolean(sub.founding && sub.price_lock_until && now < ms(sub.price_lock_until)!);

/** What one period of a plan costs at a moment, before GST. */
export function periodBase(plan: PaidPlan, cycle: Cycle, addons: Addons, sub: Sub, at: number) {
  return planPrice(plan, cycle, { foundingLocked: foundingPrice(sub, at), at }) + addonsPrice(addons, cycle);
}

// ---------------------------------------------------------------- quotes

export interface Quote {
  kind: BillingOrder["kind"];
  plan: PaidPlan;
  cycle: Cycle;
  addons: Addons;
  lines: Line[];
  base: number;
  credit: number;
  taxable: number;
  gst: number;
  total: number;
  periodStart: number;
  periodEnd: number;
  founding: boolean;
  /** Taken off by a coupon, before GST (part of what the invoice takes off the price). */
  discount: number;
  coupon: string | null;
}

/** The price of moving a shop to a paid plan now, with credit for unused paid time and a coupon's discount. */
export function quoteFor(sub: Sub, want: { plan: PaidPlan; cycle: Cycle; addons?: Addons; coupon?: Coupon | null }, now: number): Quote {
  const plan = want.plan;
  const cycle = want.cycle;
  const addons = cleanAddons(want.addons ?? (sub.plan === "free" ? {} : sub.addons));
  const end = ms(sub.period_end);
  const start = ms(sub.period_start);
  const paidNow = sub.plan !== "free" && sub.status !== "trialing";
  const founding = foundingPrice(sub, now) && plan === "pro";
  let kind: Quote["kind"];
  let from = now;
  let credit = 0;
  let base = periodBase(plan, cycle, addons, sub, now);
  const sameShape = sub.plan === plan && sub.cycle === cycle;

  if (sub.status === "trialing" && end && end > now) {
    kind = "start";
    from = end; // the paid period starts when the free Pro ends
  } else if (!paidNow || !end) {
    kind = "start";
  } else if (sameShape && JSON.stringify(addons) === JSON.stringify(cleanAddons(sub.addons))) {
    if (sub.status !== "past_due" && end - now > 7 * DAY) {
      throw new HttpError(409, `Your ${PLAN_NAMES[plan]} plan is paid until ${longDate(end)}. You can renew from ${longDate(end - 7 * DAY)}.`);
    }
    kind = "renew";
    from = end;
  } else if (sameShape) {
    // More extras on the same plan: pay for the added ones for the rest of this period.
    const current = cleanAddons(sub.addons);
    const added: Addons = {};
    for (const key of Object.keys(addons) as Addon[]) if ((addons[key] ?? 0) > (current[key] ?? 0)) added[key] = (addons[key] ?? 0) - (current[key] ?? 0);
    if (!Object.keys(added).length) throw new HttpError(409, "To remove extras, use Change plan; it applies when this period ends.");
    if (want.coupon) throw new HttpError(409, "Codes work when you start or move up to a plan, not on extras.");
    const share = start && end > start ? Math.max(0, end - now) / (end - start) : 1;
    kind = "addons";
    from = start ?? now;
    base = Math.round(addonsPrice(added, cycle) * share);
    const lines = (Object.keys(added) as Addon[]).map((key) => ({ text: `${ADDON_NAMES[key]} × ${added[key]}, rest of this ${cycle}`, amount: Math.round(addonsPrice({ [key]: added[key] }, cycle) * share) }));
    const fix = base - lines.reduce((s, l) => s + l.amount, 0);
    if (lines.length) lines[lines.length - 1].amount += fix;
    const gst = Math.round(base * 0.18);
    return { kind, plan, cycle, addons, lines, base, credit: 0, taxable: base, gst, total: base + gst, periodStart: from, periodEnd: end, founding, discount: 0, coupon: null };
  } else if (PLAN_RANK[plan] > PLAN_RANK[sub.plan] || (plan === sub.plan && sub.cycle === "month" && cycle === "year")) {
    kind = "upgrade";
    if (sub.status !== "past_due" && start && end > now) {
      const paid = periodBase(sub.plan as PaidPlan, sub.cycle, cleanAddons(sub.addons), sub, start); // the price when this period began
      credit = Math.floor((paid * (end - now)) / (end - start));
    }
  } else {
    throw new HttpError(409, `To move to ${PLAN_NAMES[plan]}${plan === sub.plan ? " monthly" : ""}, use Change plan. It starts when this period ends, on ${longDate(end)}.`);
  }

  const planAmount = planPrice(plan, cycle, { foundingLocked: founding, at: now });
  const lines: Line[] = [{ text: `${PLAN_NAMES[plan]} plan, 1 ${cycle}${founding ? ", Founding price" : ""} (SAC ${SAC})`, amount: planAmount }];
  for (const key of Object.keys(addons) as Addon[]) lines.push({ text: `${ADDON_NAMES[key]} × ${addons[key]}, 1 ${cycle}`, amount: addonsPrice({ [key]: addons[key] }, cycle) });
  credit = Math.min(credit, base - 100); // something is always paid on an upgrade
  if (credit > 0) lines.push({ text: `Unused ${PLAN_NAMES[sub.plan]} time until ${longDate(end!)}`, amount: -credit });
  // A coupon: a percentage off the plan's price for this first paid period, never on a renewal.
  const coupon = want.coupon ?? null;
  if (coupon && kind === "renew") throw new HttpError(409, "Codes work when you start or move up to a plan, not on a renewal.");
  if (coupon && coupon.plan !== plan) throw new HttpError(409, `${coupon.id} is for ${PLAN_NAMES[coupon.plan]}. Choose ${PLAN_NAMES[coupon.plan]} to use it.`);
  const discount = coupon ? Math.max(0, Math.min(couponOff(coupon, planAmount), base - Math.max(0, credit) - 100)) : 0;
  if (coupon && discount > 0) lines.push({ text: `Code ${coupon.id}, ${coupon.value}% off the first ${cycle}`, amount: -discount });
  const taxable = base - Math.max(0, credit) - discount;
  const gst = Math.round(taxable * 0.18);
  return { kind, plan, cycle, addons, lines, base, credit: Math.max(0, credit), taxable, gst, total: taxable + gst, periodStart: from, periodEnd: periodEnd(from, cycle), founding, discount, coupon: discount > 0 ? coupon!.id : null };
}

const longDateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
export const longDate = (at: number | null) => (at ? longDateFmt.format(at) : "");

// ---------------------------------------------------------------- checkout

const SCHEMES = ["com.pshrinnovex.vyapaarmate://", "com.pshrinnovex.vyapaarmate.business://"];
/** Where the payer goes after paying: a path on this site or one of our apps. */
export function safeReturn(to: string | null | undefined, fallback = "/console/settings/plan"): string {
  if (to && to.startsWith("/") && !to.startsWith("//")) return to;
  if (to && SCHEMES.some((s) => to.startsWith(s))) return to;
  return fallback;
}

/** The shop's address for an invoice: area, city and state added only when the address lacks them. */
function shopAddress(shop: Record<string, unknown>, state: string) {
  const address = String(shop.address ?? "").trim();
  const known = address.toLowerCase();
  const more = [shop.area, shop.city, state].map((part) => String(part ?? "").trim()).filter((part) => part && !known.includes(part.toLowerCase()));
  return [address, ...more].filter(Boolean).join(", ");
}

export async function billingDetails(shopId: string, accountId: string | null, input: { name?: string; address?: string; gstin?: string | null; email?: string | null } = {}): Promise<Billing> {
  const shop = await shopData(shopId);
  const [account] = accountId ? await query<{ email: string | null; phone: string | null }>("SELECT email, phone FROM vm.account WHERE id = $1", [accountId]) : [];
  const given = (input.gstin ?? "").trim().toUpperCase();
  if (given && !validGstin(given)) throw new HttpError(400, "Check the GSTIN: it should match your GST certificate, like 37ABCDE1234F1ZZ.");
  // The GSTIN saved on the business is used when it is valid; one that isn't is left off the invoice.
  const saved = String(shop.gstin ?? "").trim().toUpperCase();
  const gstin = given || (validGstin(saved) ? saved : "") || null;
  const state = String(shop.state ?? "");
  return {
    name: (input.name ?? String(shop.legalName || shop.name || "")).trim().slice(0, 120),
    address: (input.address ?? shopAddress(shop, state)).trim().slice(0, 300),
    state,
    stateCode: stateCode(state, gstin),
    gstin,
    email: input.email ?? account?.email ?? null,
    phone: String(account?.phone ?? shop.phone ?? "")
  };
}

export async function startCheckout(
  grant: Grant,
  input: { shopId: string; plan: PaidPlan; cycle: Cycle; addons?: Addons; method: Renewal; returnTo?: string; coupon?: string; billing?: { name?: string; address?: string; gstin?: string | null; email?: string | null } },
  now = Date.now()
): Promise<{ id: string; total: number; url: string; launch: Launch }> {
  requireBilling(grant, input.shopId);
  assertPaymentsOpen();
  const shop = await shopData(input.shopId);
  if (shop.status === "REJECTED") throw new HttpError(409, "Finish the changes the team asked for, then choose a plan.");
  const sub = await subscriptionOf(input.shopId);
  const coupon = input.coupon ? await couponFor(input.shopId, input.coupon, input.plan, now) : null;
  const q = quoteFor(sub, { ...input, coupon }, now);
  const method: Renewal = q.kind === "addons" ? "once" : input.method;
  const billing = await billingDetails(input.shopId, grant.accountId, input.billing);
  const id = newId("bo");
  const expires = new Date(now + CHECKOUT_MINUTES * 60_000);
  // An AutoPay charge already raised is called off first, so the same period is never paid twice.
  await dropRaisedCharge(input.shopId, true);
  await query("UPDATE vm.billing_order SET status = 'cancelled' WHERE shop_id = $1 AND status = 'created'", [input.shopId]);
  await query(
    `INSERT INTO vm.billing_order (id, shop_id, account_id, kind, plan, cycle, addons, lines, base_paise, credit_paise, gst_paise, total_paise, method, provider, billing, period_start, period_end, expires_at, coupon)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,to_timestamp($16/1000.0),to_timestamp($17/1000.0),$18,$19)`,
    // The invoice takes credit and a coupon's discount off the price alike.
    [id, input.shopId, grant.accountId, q.kind, q.plan, q.cycle, JSON.stringify(q.addons), JSON.stringify(q.lines), q.base, q.credit + q.discount, q.gst, q.total, method, providerName(), JSON.stringify(billing), q.periodStart, q.periodEnd, expires, q.coupon]
  );
  const gateway = await provider();
  const payer = { id: grant.accountId ?? input.shopId, name: billing.name || String(shop.name), phone: billing.phone, email: billing.email };
  const returnUrl = `${appUrl()}/pay/${id}/done?to=${encodeURIComponent(safeReturn(input.returnTo))}`;
  const note = `VyapaarMate ${PLAN_NAMES[q.plan]}, 1 ${q.cycle}`;
  let result;
  try {
    if (method === "autopay") {
      const recurring = Math.round(periodBase(q.plan, q.cycle, q.addons, sub, now) * 1.18);
      result = await gateway.mandate({ id, firstPaise: q.total, recurringPaise: recurring, maxPaise: Math.max(q.total, recurring * 2), cycle: q.cycle, note, payer, returnUrl, expiresAt: expires });
    } else {
      result = await gateway.checkout({ id, amountPaise: q.total, note, payer, returnUrl, expiresAt: expires });
    }
  } catch (error) {
    await query("UPDATE vm.billing_order SET status = 'failed', failure = $2 WHERE id = $1", [id, "The payment page didn't open"]);
    console.error(`[billing] ${id}: ${(error as Error).message}`);
    throw new HttpError(502, "The payment page didn't open. Try again in a minute.");
  }
  await query("UPDATE vm.billing_order SET provider_ref = $2 WHERE id = $1", [id, result.ref]);
  return { id, total: q.total, url: `${appUrl()}/pay/${id}`, launch: result.launch };
}

export async function billingOrder(id: string): Promise<BillingOrder | null> {
  const [row] = await query<BillingOrder>("SELECT * FROM vm.billing_order WHERE id = $1", [id]);
  return row ?? null;
}

/** The latest state of a checkout; asks the gateway when no webhook has arrived yet. */
export async function checkOrder(id: string, grant: Grant | null): Promise<BillingOrder> {
  let order = await billingOrder(id);
  if (!order) throw new HttpError(404, "This payment doesn't exist.");
  if (grant) requireBilling(grant, order.shop_id, true);
  if (order.status === "created") {
    const gateway = await provider(order.provider as "sandbox" | "cashfree");
    const renewal = order.kind === "renew" && order.method === "autopay" && order.provider_ref;
    try {
      if (renewal) {
        const seen = await gateway.chargeStatus(order.id, order.provider_ref!);
        if (seen === "paid") await onPayment(order.id, "paid");
        else if (seen === "failed" || seen === "expired") await onPayment(order.id, seen);
      } else {
        const seen = await gateway.status(order.id);
        if (seen.status === "paid") await onPayment(order.id, "paid", seen.paymentRef, seen.amountPaise);
        else if (seen.status === "failed" || seen.status === "expired") await onPayment(order.id, seen.status);
      }
    } catch (error) {
      console.error(`[billing] status ${id}: ${(error as Error).message}`);
    }
    if (order.status === "created" && Date.now() > ms(order.expires_at)! + 10 * 60_000) {
      // A raised AutoPay charge could still be taken: it expires only once the gateway has called it off.
      const off = renewal ? await gateway.cancelCharge(order.id, order.provider_ref!).then(() => true, () => false) : true;
      if (off) await onPayment(order.id, "expired");
    }
    order = (await billingOrder(id))!;
  }
  return order;
}

// ---------------------------------------------------------------- payments arriving

/** A payment (or AutoPay charge) for a billing order. Safe to call many times. */
export async function onPayment(id: string, status: string, paymentRef?: string, amountPaise?: number) {
  const outcome = await tx(async (db) => {
    const { rows } = await db.query<BillingOrder>("SELECT * FROM vm.billing_order WHERE id = $1 FOR UPDATE", [id]);
    const order = rows[0];
    if (!order || order.status === "paid") return null;
    if (status !== "paid") {
      if (order.status !== "created") return null;
      const failure = status === "expired" ? "The payment link expired" : status === "dropped" ? "The payment was not completed" : "The bank declined the payment";
      await db.query("UPDATE vm.billing_order SET status = $2, failure = $3 WHERE id = $1", [id, status === "expired" ? "expired" : "failed", failure]);
      return { order, paid: false as const, failure };
    }
    if (amountPaise !== undefined && amountPaise !== order.total_paise) {
      await db.query("UPDATE vm.billing_order SET status = 'failed', failure = $2 WHERE id = $1", [id, `Paid ${amountPaise} of ${order.total_paise}`]);
      console.error(`[billing] ${id} paid ${amountPaise}, expected ${order.total_paise}; not applied`);
      return null;
    }
    await db.query("UPDATE vm.billing_order SET status = 'paid', paid_at = now(), payment_ref = $2 WHERE id = $1", [id, paymentRef ?? null]);
    await subscriptionOf(order.shop_id, db);
    const now = Date.now();
    if (order.kind === "addons") {
      await db.query("UPDATE vm.subscription SET addons = $2, updated_at = now() WHERE shop_id = $1", [order.shop_id, JSON.stringify(order.addons)]);
    } else if (ms(order.period_start)! <= now) {
      await applyPeriod(db, order);
    } else {
      // Paid ahead (an early renewal, or Pro after the founding months): it starts at the period end.
      await db.query("UPDATE vm.subscription SET next_plan = $2, next_cycle = $3, next_addons = $4, cancel_at_end = false, renewal = $5, updated_at = now() WHERE shop_id = $1", [order.shop_id, order.plan, order.cycle, JSON.stringify(order.addons), order.method]);
    }
    if (order.method === "autopay" && order.kind !== "renew" && order.provider_ref) {
      await db.query("UPDATE vm.subscription SET mandate_ref = $2, mandate_status = COALESCE(NULLIF(mandate_status, 'cancelled'), 'active'), renewal = 'autopay' WHERE shop_id = $1", [order.shop_id, order.provider_ref]);
    }
    await issueInvoice(db, order);
    const counted = order.coupon ? await markCouponUsed(db, order.coupon, order.shop_id, order.id) : false;
    return { order, paid: true as const, counted };
  });
  if (!outcome) return;
  if (outcome.paid && outcome.counted && outcome.order.coupon) await showCouponUses(outcome.order.coupon);
  await syncShop(outcome.order.shop_id);
  const { order } = outcome;
  if (outcome.paid) {
    await notifyOwner(order.shop_id, "Payment received", `${rupees(order.total_paise)} for VyapaarMate ${PLAN_NAMES[order.plan]}. Your GST invoice is in Plan and billing.`);
  } else if (order.kind === "renew" && order.method === "autopay") {
    await markPastDue(order.shop_id);
    const [tries] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.billing_order WHERE shop_id = $1 AND kind = 'renew' AND method = 'autopay' AND period_start = $2 AND status <> 'cancelled'", [order.shop_id, order.period_start]);
    const next = tries.n < AUTOPAY_TRIES ? "We'll try again in a few days, or pay now from Plan and billing." : "Pay from Plan and billing to keep it.";
    await notifyOwner(order.shop_id, "AutoPay didn't go through", `${rupees(order.total_paise)} for ${PLAN_NAMES[order.plan]} was declined. ${next}`);
  }
}

/** Starts the period a paid order covers. */
async function applyPeriod(db: PoolClient, order: BillingOrder) {
  await db.query(
    `UPDATE vm.subscription SET plan = $2, cycle = $3, status = 'active', period_start = $4, period_end = $5, addons = $6, renewal = $7,
       cancel_at_end = false, next_plan = NULL, next_cycle = NULL, next_addons = NULL, reminded = '[]', grace_until = NULL, updated_at = now()
     WHERE shop_id = $1`,
    [order.shop_id, order.plan, order.cycle, order.period_start, order.period_end, JSON.stringify(order.addons), order.method]
  );
}

/** The AutoPay mandate behind a billing order changed (approved, paused, cancelled). */
export async function onMandate(id: string, status: string, ref?: string) {
  const order = await billingOrder(id);
  const shopId = order?.shop_id ?? (await query<{ shop_id: string }>("SELECT shop_id FROM vm.subscription WHERE mandate_ref = $1", [ref ?? id]))[0]?.shop_id;
  if (!shopId) return;
  const mapped = ["active", "paused", "cancelled", "failed", "pending"].includes(status) ? status : "pending";
  await query("UPDATE vm.subscription SET mandate_ref = COALESCE(mandate_ref, $2), mandate_status = $3, renewal = CASE WHEN $3 IN ('cancelled', 'failed') THEN 'once' ELSE renewal END, updated_at = now() WHERE shop_id = $1", [
    shopId,
    order?.provider_ref ?? ref ?? id,
    mapped
  ]);
  if (mapped === "cancelled") await notifyOwner(shopId, "AutoPay stopped", "Your plan stays until the end of this period. Renew from Plan and billing to keep it.");
}

async function markPastDue(shopId: string) {
  await query(
    "UPDATE vm.subscription SET status = 'past_due', grace_until = COALESCE(grace_until, period_end + make_interval(days => $2)), updated_at = now() WHERE shop_id = $1 AND plan <> 'free' AND status <> 'trialing' AND period_end <= now()",
    [shopId, GRACE_DAYS]
  );
}

// ---------------------------------------------------------------- invoices

async function issueInvoice(db: PoolClient, order: BillingOrder) {
  const existing = await db.query("SELECT id FROM vm.invoice WHERE billing_order_id = $1", [order.id]);
  if (existing.rows.length) return existing.rows[0].id as string;
  // Test payments get their own series, so real invoice numbers stay without gaps.
  const written = await writeInvoice(db, {
    shopId: order.shop_id,
    orderId: order.id,
    test: order.provider === "sandbox",
    buyer: order.billing,
    lines: order.lines,
    taxable: order.base_paise - order.credit_paise,
    gst: order.gst_paise,
    total: order.total_paise
  });
  return written.id;
}

/** Writes an invoice with the next number of its financial year's series (VM, or VMT for test payments). */
async function writeInvoice(db: PoolClient, inv: { shopId: string; orderId: string | null; test: boolean; buyer: Billing; lines: Line[]; taxable: number; gst: number; total: number }) {
  const fy = financialYear(Date.now());
  const series = `${inv.test ? "VMT" : "VM"}/${fy.slice(2)}`;
  const { rows } = await db.query<{ last: number }>("INSERT INTO vm.invoice_counter (series, last) VALUES ($1, 1) ON CONFLICT (series) DO UPDATE SET last = vm.invoice_counter.last + 1 RETURNING last", [series]);
  const number = `${series}/${String(rows[0].last).padStart(6, "0")}`;
  const sellerState = stateCode(null, COMPANY.gstin) || (process.env.VM_COMPANY_STATE_CODE || "").trim();
  const split = splitGst(inv.gst, sellerState, inv.buyer.stateCode);
  const id = newId("inv");
  await db.query(
    `INSERT INTO vm.invoice (id, number, kind, shop_id, billing_order_id, seller, buyer, lines, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise)
     VALUES ($1,$2,'invoice',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      id,
      number,
      inv.shopId,
      inv.orderId,
      JSON.stringify({ name: COMPANY.legalName, gstin: COMPANY.gstin, address: COMPANY.office, stateCode: sellerState, test: inv.test }),
      JSON.stringify(inv.buyer),
      JSON.stringify(inv.lines),
      inv.taxable,
      split.cgst,
      split.sgst,
      split.igst,
      inv.total
    ]
  );
  return { id, number };
}

export interface Invoice {
  id: string;
  number: string;
  kind: "invoice" | "credit";
  shop_id: string;
  billing_order_id: string | null;
  issued_at: Date;
  seller: { name: string; gstin: string | null; address: string | null; stateCode: string | null; test?: boolean };
  buyer: Billing;
  lines: Line[];
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  ref_invoice: string | null;
}

export async function invoice(id: string) {
  const [row] = await query<Invoice>("SELECT * FROM vm.invoice WHERE id = $1", [id]);
  return row ?? null;
}

/** A refund the team gives for a payment: a GST credit note against its invoice. */
export async function creditNote(grant: Grant, invoiceId: string, reason: string) {
  requireTeamAction(grant, "billing.refund");
  const original = await invoice(invoiceId);
  if (!original || original.kind !== "invoice") throw new HttpError(404, "No such invoice.");
  return tx(async (db) => {
    const done = await db.query("SELECT id FROM vm.invoice WHERE kind = 'credit' AND ref_invoice = $1", [original.number]);
    if (done.rows.length) throw new HttpError(409, "This invoice was already refunded.");
    const fy = financialYear(Date.now());
    const series = `${original.seller.test ? "CNT" : "CN"}/${fy.slice(2)}`;
    const { rows } = await db.query<{ last: number }>("INSERT INTO vm.invoice_counter (series, last) VALUES ($1, 1) ON CONFLICT (series) DO UPDATE SET last = vm.invoice_counter.last + 1 RETURNING last", [series]);
    const id = newId("inv");
    const number = `${series}/${String(rows[0].last).padStart(6, "0")}`;
    await db.query(
      `INSERT INTO vm.invoice (id, number, kind, shop_id, seller, buyer, lines, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise, ref_invoice)
       VALUES ($1,$2,'credit',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id, number, original.shop_id, JSON.stringify(original.seller), JSON.stringify(original.buyer), JSON.stringify([{ text: `Refund: ${reason}`.slice(0, 200), amount: -original.taxable_paise }]), -original.taxable_paise, -original.cgst_paise, -original.sgst_paise, -original.igst_paise, -original.total_paise, original.number]
    );
    const [shop] = (await db.query("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [original.shop_id])).rows;
    await recordAudit({ grant, kind: "billing", did: `Refunded invoice ${original.number} with credit note ${number}: ${reason.trim().slice(0, 120)}`, on: shop?.name ?? original.shop_id, shopId: original.shop_id }, db);
    return { id, number };
  });
}

// ---------------------------------------------------------------- the shop row

/** Copies the effective plan to the shop row (limits in the sync model read it). */
export async function syncShop(shopId: string) {
  const sub = await subscriptionOf(shopId);
  await foundingInvoiceOwed(shopId, sub);
  const [row] = await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  if (!row) return;
  const { autoConfirmOn } = await import("@/server/payments/orders");
  const { claimOnShop } = await import("./direct");
  const patch = {
    plan: toUpper(sub.plan),
    addons: cleanAddons(sub.plan === "free" ? {} : sub.addons),
    planEnds: sub.plan === "free" ? null : ms(sub.period_end),
    planStatus: sub.status,
    founding: sub.founding || undefined,
    autoConfirm: await autoConfirmOn(shopId),
    planClaim: await claimOnShop(shopId)
  };
  const data = row.data;
  const same = (Object.keys(patch) as (keyof typeof patch)[]).every((k) => JSON.stringify(data[k] ?? null) === JSON.stringify(patch[k] ?? null));
  if (same) return;
  await commitSystem(shopId, "shop.plan", `Plan: ${PLAN_NAMES[sub.plan]}${sub.status === "trialing" ? " (free months)" : ""}`, [{ table: "shops", op: "patch", id: shopId, patch }], "billing");
}

// ---------------------------------------------------------------- what owners see

export async function summary(grant: Grant, shopId: string) {
  requireBilling(grant, shopId, true);
  await advance(shopId);
  // A period fixed by hand in the database reaches the shop's own row here.
  await syncShop(shopId);
  const sub = await subscriptionOf(shopId);
  const now = Date.now();
  const invoices = await query<{ id: string; number: string; kind: string; issued_at: Date; total_paise: number }>(
    "SELECT id, number, kind, issued_at, total_paise FROM vm.invoice WHERE shop_id = $1 ORDER BY issued_at DESC LIMIT 50",
    [shopId]
  );
  const ahead = await query<BillingOrder>("SELECT * FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND period_start > now() AND kind <> 'addons' ORDER BY period_start LIMIT 1", [shopId]);
  const plan = sub.plan;
  const end = ms(sub.period_end);
  const renewal = plan !== "free" && end && !sub.cancel_at_end ? (() => {
    const nextPlan = (sub.next_plan ?? plan) as PlanId;
    if (nextPlan === "free") return null;
    const cycle = sub.next_cycle ?? sub.cycle;
    const addons = cleanAddons(sub.next_addons ?? sub.addons);
    const base = periodBase(nextPlan as PaidPlan, cycle, addons, sub, end);
    return { plan: nextPlan, cycle, at: end, base, total: base + Math.round(base * 0.18) };
  })() : null;
  return {
    shopId,
    plan,
    planName: PLAN_NAMES[plan],
    cycle: sub.cycle,
    status: sub.status,
    founding: sub.founding,
    foundingPrice: foundingPrice(sub, now),
    periodStart: ms(sub.period_start),
    periodEnd: end,
    graceUntil: ms(sub.grace_until),
    cancelAtEnd: sub.cancel_at_end,
    next: sub.next_plan ? { plan: sub.next_plan, cycle: sub.next_cycle ?? sub.cycle, addons: cleanAddons(sub.next_addons ?? sub.addons) } : null,
    paidAhead: ahead[0] ? { plan: ahead[0].plan, cycle: ahead[0].cycle, from: ms(ahead[0].period_start), to: ms(ahead[0].period_end) } : null,
    renewal: { method: sub.renewal, mandate: sub.mandate_status, next: renewal },
    addons: cleanAddons(sub.addons),
    limits: limitsWith(plan, sub.addons),
    invoices: invoices.map((i) => ({ id: i.id, number: i.number, kind: i.kind, issuedAt: ms(i.issued_at), total: i.total_paise })),
    payments: {
      provider: providerName(),
      test: providerName() === "sandbox"
    },
    direct: await (await import("./direct")).directSummary(shopId, sub, now)
  };
}

// ---------------------------------------------------------------- changes the owner makes

/** Moves to a smaller plan, a monthly period or fewer extras when this period ends. */
export async function scheduleChange(grant: Grant, shopId: string, want: { plan: PlanId; cycle?: Cycle; addons?: Addons }) {
  requireBilling(grant, shopId);
  const sub = await subscriptionOf(shopId);
  if (sub.plan === "free") throw new HttpError(409, "You're on Free. Choose a plan to pay for it.");
  const ahead = await query("SELECT id FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND period_start > now() LIMIT 1", [shopId]);
  if (ahead.length) throw new HttpError(409, "Your next period is already paid. Write to support to change it.");
  if (want.plan === "free") return cancel(grant, shopId);
  const cycle = want.cycle ?? sub.cycle;
  const bigger = PLAN_RANK[want.plan] > PLAN_RANK[sub.plan] || (want.plan === sub.plan && sub.cycle === "month" && cycle === "year");
  if (bigger && sub.status !== "trialing") throw new HttpError(409, `Moving up to ${PLAN_NAMES[want.plan]} is paid now: choose it to pay.`);
  // The AutoPay charge already raised is for the old plan: it is called off and raised again at the new price.
  await dropRaisedCharge(shopId, true);
  await query("UPDATE vm.subscription SET next_plan = $2, next_cycle = $3, next_addons = $4, cancel_at_end = false, updated_at = now() WHERE shop_id = $1", [
    shopId,
    want.plan,
    cycle,
    JSON.stringify(cleanAddons(want.addons ?? sub.addons))
  ]);
  return summary(grant, shopId);
}

/** Stops renewing: the plan stays until the period ends, then the shop moves to Free with all its data. */
export async function cancel(grant: Grant, shopId: string) {
  requireBilling(grant, shopId);
  const sub = await subscriptionOf(shopId);
  if (sub.plan === "free") throw new HttpError(409, "You're already on Free.");
  const ahead = await query("SELECT id FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND period_start > now() LIMIT 1", [shopId]);
  if (ahead.length) throw new HttpError(409, "Your next period is already paid. Write to support to cancel it and get a refund.");
  await dropRaisedCharge(shopId, false);
  if (sub.mandate_ref && sub.mandate_status !== "cancelled") {
    await (await provider()).cancelMandate(sub.mandate_ref).catch((e: Error) => console.error(`[billing] cancel mandate ${sub.mandate_ref}: ${e.message}`));
  }
  await query("UPDATE vm.subscription SET cancel_at_end = true, next_plan = 'free', renewal = 'once', mandate_status = CASE WHEN mandate_ref IS NULL THEN NULL ELSE 'cancelled' END, updated_at = now() WHERE shop_id = $1", [shopId]);
  return summary(grant, shopId);
}

/** Undoes a cancellation or a scheduled change before the period ends. */
export async function resume(grant: Grant, shopId: string) {
  requireBilling(grant, shopId);
  await query("UPDATE vm.subscription SET cancel_at_end = false, next_plan = NULL, next_cycle = NULL, next_addons = NULL, updated_at = now() WHERE shop_id = $1", [shopId]);
  return summary(grant, shopId);
}

/** Turns AutoPay off: future periods are paid by hand after a reminder. */
export async function stopAutopay(grant: Grant, shopId: string) {
  requireBilling(grant, shopId);
  const sub = await subscriptionOf(shopId);
  await dropRaisedCharge(shopId, false);
  if (sub.mandate_ref && sub.mandate_status !== "cancelled") await (await provider()).cancelMandate(sub.mandate_ref);
  await query("UPDATE vm.subscription SET renewal = 'once', mandate_status = CASE WHEN mandate_ref IS NULL THEN NULL ELSE 'cancelled' END, updated_at = now() WHERE shop_id = $1", [shopId]);
  return summary(grant, shopId);
}

// ---------------------------------------------------------------- Founding 100

export function regionOf(shop: Record<string, unknown>): string | null {
  return launchRegion({ city: String(shop.city ?? ""), address: String(shop.address ?? ""), state: String(shop.state ?? "") });
}

export async function foundingLeft(): Promise<Record<string, number>> {
  const rows = await query<{ founding_region: string; n: number }>("SELECT founding_region, count(*)::int AS n FROM vm.subscription WHERE founding GROUP BY founding_region");
  const used = Object.fromEntries(rows.map((r) => [r.founding_region, r.n]));
  return Object.fromEntries(Object.entries(FOUNDING.regions).map(([region, seats]) => [region, Math.max(0, seats - (used[region] ?? 0))]));
}

/**
 * On registering: the first 100 businesses (50 per launch region) get Pro free for three months from
 * the day they registered, with an invoice that shows the full price and the same amount off, so the
 * business pays ₹0 and has it on paper. After the 100 places, businesses pay for a plan.
 */
export async function grantFounding(shopId: string, now = Date.now()) {
  const shop = await shopData(shopId);
  const region = regionOf(shop);
  const registered = Number(shop.createdAt);
  const start = registered > 0 && registered <= now ? registered : now;
  const end = monthsLater(start, FOUNDING.months);
  if (end <= now) return false;
  const buyer = region ? await billingDetails(shopId, null) : null;
  const granted = await tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('vm.founding'))");
    const sub = await subscriptionOf(shopId, db);
    const paid = await db.query("SELECT 1 FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' LIMIT 1", [shopId]);
    if (sub.founding || sub.plan !== "free" || paid.rows.length || !region) return false;
    // One place per owner's number: their other businesses don't take more of the 100.
    const mine = await db.query(
      `SELECT 1 FROM vm.owner_shop o JOIN vm.owner_shop o2 ON o2.account_id = o.account_id AND o2.shop_id <> o.shop_id
         JOIN vm.subscription s ON s.shop_id = o2.shop_id AND s.founding WHERE o.shop_id = $1 LIMIT 1`,
      [shopId]
    );
    if (mine.rows.length) return false;
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM vm.subscription WHERE founding AND founding_region = $1", [region]);
    if (rows[0].n >= (FOUNDING.regions[region] ?? 0)) return false;
    await db.query(
      `UPDATE vm.subscription SET plan = 'pro', cycle = 'month', status = 'trialing', founding = true, founding_region = $2,
         period_start = to_timestamp($3/1000.0), period_end = to_timestamp($4/1000.0), price_lock_until = to_timestamp($5/1000.0),
         next_plan = NULL, cancel_at_end = false, reminded = '[]', updated_at = now() WHERE shop_id = $1`,
      [shopId, region, start, end, end + 365 * DAY]
    );
    await writeFoundingInvoice(db, shopId, buyer as Billing, start, end);
    return true;
  });
  await syncShop(shopId);
  if (granted) {
    const where = shop.status === "APPROVED" ? "is in Plan and billing" : "will be in Plan and billing once your business is approved";
    await notifyOwner(shopId, "You're in the Founding 100", `Pro is free from the day you registered until ${longDate(end)}. Your ₹0 invoice ${where}. No card, no automatic charge. After that you move to Free unless you choose to stay.`);
  }
  return granted;
}

const FOUNDING_LINE = "Founding 100 offer";

/** The ₹0 invoice for the free months: the Pro price for them, then the same amount off. */
async function writeFoundingInvoice(db: PoolClient, shopId: string, buyer: Billing, start: number, end: number) {
  const price = MONTHLY_PRICE.pro * FOUNDING.months;
  await writeInvoice(db, {
    shopId,
    orderId: null,
    test: false,
    buyer,
    lines: [
      { text: `Pro plan, ${FOUNDING.months} months, ${longDate(start)} to ${longDate(end)} (SAC ${SAC})`, amount: price },
      { text: `${FOUNDING_LINE}, Pro free for ${FOUNDING.months} months (100% off)`, amount: -price }
    ],
    taxable: 0,
    gst: 0,
    total: 0
  });
}

/** A Founding business in its free months that has no ₹0 invoice (granted before invoices were made) gets it, once. */
async function foundingInvoiceOwed(shopId: string, sub: Sub) {
  if (!sub.founding || sub.status !== "trialing" || !sub.period_start || !sub.period_end) return;
  const has = await query("SELECT 1 FROM vm.invoice WHERE shop_id = $1 AND billing_order_id IS NULL AND total_paise = 0 AND lines::text LIKE $2 LIMIT 1", [shopId, `%${FOUNDING_LINE}%`]);
  if (has.length) return;
  const buyer = await billingDetails(shopId, null);
  await tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('vm.founding.invoice:' || $1))", [shopId]);
    const again = await db.query("SELECT 1 FROM vm.invoice WHERE shop_id = $1 AND billing_order_id IS NULL AND total_paise = 0 AND lines::text LIKE $2 LIMIT 1", [shopId, `%${FOUNDING_LINE}%`]);
    if (!again.rows.length) await writeFoundingInvoice(db, shopId, buyer, ms(sub.period_start)!, ms(sub.period_end)!);
  });
}

// ---------------------------------------------------------------- time passing

/**
 * Moves a shop's subscription along: starts paid periods, sends reminders, raises the AutoPay charge
 * a few days before the end, gives late renewals a grace period and moves shops to Free at the end.
 * Runs for every shop each hour (billing.tick) and for one shop whenever its owner opens billing.
 */
export async function advance(shopId: string, now = Date.now()) {
  const actions = await tx(async (db) => {
    const out: { notify?: [string, string]; charge?: boolean; sync?: boolean } = {};
    const sub = await subscriptionOf(shopId, db);
    const end = ms(sub.period_end);
    if (sub.plan === "free" || !end) return out;
    if (now >= end) {
      const { rows } = await db.query<BillingOrder>(
        "SELECT * FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND kind <> 'addons' AND period_start <= to_timestamp($2/1000.0) AND period_end > to_timestamp($2/1000.0) ORDER BY paid_at DESC LIMIT 1",
        [shopId, now]
      );
      if (rows[0] && ms(rows[0].period_end)! > end) {
        await applyPeriod(db, rows[0]);
        out.sync = true;
        return out;
      }
      // A period paid for ahead that starts later (the free months were cut short after it was paid):
      // it starts now, where the last one ended, for the same length, so nothing paid for is lost.
      const waiting = await db.query<BillingOrder>(
        "SELECT * FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND kind <> 'addons' AND period_start > to_timestamp($2/1000.0) ORDER BY period_start LIMIT 1",
        [shopId, end]
      );
      if (waiting.rows[0]) {
        const moved = await db.query<BillingOrder>(
          "UPDATE vm.billing_order SET period_start = to_timestamp($2/1000.0), period_end = to_timestamp($3/1000.0) WHERE id = $1 RETURNING *",
          [waiting.rows[0].id, end, periodEnd(end, waiting.rows[0].cycle)]
        );
        await applyPeriod(db, moved.rows[0]);
        out.sync = true;
        return out;
      }
      const toFree = sub.cancel_at_end || sub.next_plan === "free" || sub.status === "trialing" || (sub.status === "past_due" && sub.grace_until && now >= ms(sub.grace_until)!);
      if (toFree) {
        const late = sub.status === "past_due";
        await db.query(
          `UPDATE vm.subscription SET plan = 'free', cycle = 'month', status = 'active', period_start = to_timestamp($2/1000.0), period_end = NULL, cancel_at_end = false,
             next_plan = NULL, next_cycle = NULL, next_addons = NULL, addons = '{}', reminded = '[]', grace_until = NULL, renewal = 'once', updated_at = now() WHERE shop_id = $1`,
          [shopId, now]
        );
        out.sync = true;
        out.notify = sub.status === "trialing"
          ? ["Your free Pro months have ended", "You're on Free now, with all your data and your link. Choose Growth or Pro any time from Plan and billing."]
          : late
            ? ["You're on Free now", `${PLAN_NAMES[sub.plan]} wasn't renewed, so your shop moved to Free. Your data and link are safe; renew any time.`]
            : ["You're on Free now", "Your plan ended as you asked. Your data and link are safe."];
        return out;
      }
      // An AutoPay charge on its way (the bank takes it on the day the period ends) keeps the plan as it is.
      const onItsWay = await db.query("SELECT 1 FROM vm.billing_order WHERE shop_id = $1 AND kind = 'renew' AND method = 'autopay' AND status = 'created' AND period_start = to_timestamp($2/1000.0)", [shopId, end]);
      if (onItsWay.rows.length && sub.status !== "past_due") return out;
      if (sub.status !== "past_due") {
        await db.query("UPDATE vm.subscription SET status = 'past_due', grace_until = period_end + make_interval(days => $2), updated_at = now() WHERE shop_id = $1", [shopId, GRACE_DAYS]);
        out.sync = true;
        if (sub.renewal !== "autopay" || sub.mandate_status !== "active") {
          out.notify = ["Renew to keep your plan", `${PLAN_NAMES[sub.plan]} ended on ${longDate(end)}. Renew by ${longDate(end + GRACE_DAYS * DAY)}, or your shop moves to Free.`];
        }
      }
      if (sub.renewal === "autopay" && sub.mandate_status === "active") out.charge = true;
      return out;
    }
    // Before the end: reminders, and the AutoPay charge for the next period.
    const daysLeft = Math.ceil((end - now) / DAY);
    const ahead = await db.query("SELECT 1 FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND period_start >= to_timestamp($2/1000.0) LIMIT 1", [shopId, end - 1000]);
    const autopay = sub.status !== "trialing" && !sub.cancel_at_end && sub.renewal === "autopay" && sub.mandate_status === "active";
    if (autopay && !ahead.rows.length && sub.next_plan !== "free" && now >= end - AUTOPAY_LEAD_DAYS * DAY) out.charge = true;
    const list: readonly number[] = sub.status === "trialing" ? FOUNDING.reminders : sub.cancel_at_end ? [3] : autopay || ahead.rows.length ? [] : RENEWAL_REMINDERS;
    const due = list.filter((d) => daysLeft <= d && !sub.reminded.includes(`end-${d}`));
    if (due.length) {
      const d = Math.min(...due);
      await db.query("UPDATE vm.subscription SET reminded = reminded || $2::jsonb, updated_at = now() WHERE shop_id = $1", [shopId, JSON.stringify(due.map((x) => `end-${x}`))]);
      const when = longDate(end);
      if (sub.status === "trialing") out.notify = [`Free Pro ends in ${d} days`, `On ${when} you move to Free with all your data, unless you choose to stay. Pro is ${rupees(29_900)} a month for Founding shops, locked for 12 months.`];
      else if (sub.cancel_at_end) out.notify = [`${PLAN_NAMES[sub.plan]} ends on ${when}`, "Then your shop moves to Free. Changed your mind? Keep your plan from Plan and billing."];
      else out.notify = [`Renew ${PLAN_NAMES[sub.plan]} by ${when}`, `Pay from Plan and billing to keep it. After ${when} you have ${GRACE_DAYS} days before your shop moves to Free.`];
    }
    return out;
  });
  if (actions.sync) await syncShop(shopId);
  if (actions.notify) await notifyOwner(shopId, actions.notify[0], actions.notify[1]);
  if (actions.charge) await chargeRenewal(shopId, now);
}

/** AutoPay tries for one period: the first, then two more after a declined debit. */
const AUTOPAY_TRIES = 3;

/**
 * Raises the AutoPay charge for the next period, for the bank to take on the day this one ends (or two
 * days after it is raised, for a late one). The gateway tells the payer at least 24 hours before the
 * debit, as RBI asks, and we tell the owner too. One charge at a time, one try a day, three per period.
 */
export async function chargeRenewal(shopId: string, now = Date.now()) {
  const sub = await subscriptionOf(shopId);
  const end = ms(sub.period_end);
  if (!end || sub.renewal !== "autopay" || sub.mandate_status !== "active" || !sub.mandate_ref || sub.cancel_at_end || sub.next_plan === "free") return null;
  const ahead = await query("SELECT 1 FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' AND kind <> 'addons' AND period_start >= to_timestamp($2/1000.0) LIMIT 1", [shopId, end - 1000]);
  if (ahead.length) return null;
  const tries = await query<{ status: string; created_at: Date }>("SELECT status, created_at FROM vm.billing_order WHERE shop_id = $1 AND kind = 'renew' AND method = 'autopay' AND status <> 'cancelled' AND period_start = to_timestamp($2/1000.0) ORDER BY created_at DESC", [shopId, end]);
  if (tries.some((t) => t.status === "created" || t.status === "paid")) return null;
  if (tries.length >= AUTOPAY_TRIES || (tries[0] && now - ms(tries[0].created_at)! < DAY)) return null;
  const plan = (sub.next_plan ?? sub.plan) as PaidPlan;
  const cycle = sub.next_cycle ?? sub.cycle;
  const addons = cleanAddons(sub.next_addons ?? sub.addons);
  const base = periodBase(plan, cycle, addons, sub, end);
  const gst = Math.round(base * 0.18);
  const lines: Line[] = [{ text: `${PLAN_NAMES[plan]} plan, 1 ${cycle}${foundingPrice(sub, end) && plan === "pro" ? ", Founding price" : ""} (SAC ${SAC})`, amount: planPrice(plan, cycle, { foundingLocked: foundingPrice(sub, end), at: end }) }];
  for (const key of Object.keys(addons) as Addon[]) lines.push({ text: `${ADDON_NAMES[key]} × ${addons[key]}, 1 ${cycle}`, amount: addonsPrice({ [key]: addons[key] }, cycle) });
  const id = newId("bo");
  const scheduleAt = Math.max(end, now + 2 * DAY);
  const [last] = await query<BillingOrder>("SELECT * FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 1", [shopId]);
  const billing = last?.billing ?? (await billingDetails(shopId, null));
  await query(
    `INSERT INTO vm.billing_order (id, shop_id, kind, plan, cycle, addons, lines, base_paise, gst_paise, total_paise, method, provider, provider_ref, billing, period_start, period_end, expires_at)
     VALUES ($1,$2,'renew',$3,$4,$5,$6,$7,$8,$9,'autopay',$10,$11,$12,to_timestamp($13/1000.0),to_timestamp($14/1000.0),to_timestamp($15/1000.0))`,
    [id, shopId, plan, cycle, JSON.stringify(addons), JSON.stringify(lines), base, gst, base + gst, providerName(), sub.mandate_ref, JSON.stringify(billing), end, periodEnd(end, cycle), scheduleAt + 3 * DAY]
  );
  const gateway = await provider();
  try {
    await gateway.charge({ mandateRef: sub.mandate_ref, id, amountPaise: base + gst, note: `VyapaarMate ${PLAN_NAMES[plan]}`, scheduleAt: new Date(scheduleAt) });
  } catch (error) {
    console.error(`[billing] charge ${id}: ${(error as Error).message}`);
    // The gateway may have raised it before the error: it is called off, or it stays to be looked up.
    if (await gateway.cancelCharge(id, sub.mandate_ref).then(() => true, () => false)) await onPayment(id, "failed");
    return id;
  }
  await query("UPDATE vm.subscription SET reminded = reminded || $2::jsonb WHERE shop_id = $1", [shopId, JSON.stringify([`notice@${now}`])]);
  await notifyOwner(shopId, `AutoPay on ${longDate(scheduleAt)}`, `${rupees(base + gst)} for ${PLAN_NAMES[plan]} will be taken by UPI AutoPay on ${longDate(scheduleAt)}. To stop it, open Plan and billing.`);
  return id;
}

/**
 * Calls off AutoPay charges raised and not yet taken. `strict`: when the gateway refuses (the bank may
 * already be taking it), stop with an answer for the owner; otherwise leave that charge as it is.
 */
async function dropRaisedCharge(shopId: string, strict: boolean) {
  const raised = await query<BillingOrder>("SELECT * FROM vm.billing_order WHERE shop_id = $1 AND kind = 'renew' AND method = 'autopay' AND status = 'created'", [shopId]);
  for (const order of raised) {
    try {
      if (order.provider_ref) await (await provider(order.provider as "sandbox" | "cashfree")).cancelCharge(order.id, order.provider_ref);
    } catch (error) {
      console.error(`[billing] cancel charge ${order.id}: ${(error as Error).message}`);
      if (strict) throw new HttpError(409, "Your AutoPay payment for the next period is already on its way. Try again once it's done.");
      continue;
    }
    await query("UPDATE vm.billing_order SET status = 'cancelled', failure = 'Called off before it was taken' WHERE id = $1 AND status = 'created'", [order.id]);
  }
}

/** Every shop with a paid or free-months plan, plus checkouts nobody finished. */
export async function tick(now = Date.now()) {
  const subs = await query<{ shop_id: string }>(
    "SELECT shop_id FROM vm.subscription WHERE plan <> 'free' AND period_end IS NOT NULL AND (period_end <= to_timestamp($1/1000.0) + interval '31 days')",
    [now]
  );
  for (const { shop_id } of subs) await advance(shop_id, now).catch((e: Error) => console.error(`[billing] advance ${shop_id}: ${e.message}`));
  const open = await query<{ id: string }>("SELECT id FROM vm.billing_order WHERE status = 'created' AND created_at < now() - interval '10 minutes' LIMIT 200");
  for (const { id } of open) await checkOrder(id, null).catch(() => undefined);
  const topups = await (await import("./topup")).checkOpenTopups().catch(() => 0);
  return { shops: subs.length, checked: open.length + topups };
}

// ---------------------------------------------------------------- telling the owner

/** Tells the owner by push, WhatsApp and email. `url` is the screen it is about (Plan and billing by default). */
export async function notifyOwner(shopId: string, title: string, body: string, url = "/console/settings/plan") {
  await enqueue("billing.notify", { shopId, title, body, url });
}

/** Job: push to the owner's phones, an email to their address and a WhatsApp message to their number. */
export async function notifyJob(payload: { shopId: string; title: string; body: string; url?: string }) {
  const owner = await ownerOf(payload.shopId);
  if (!owner) return;
  const url = payload.url ?? "/console/settings/plan";
  const { sendPush } = await import("@/server/notify/push");
  const { sendEmail } = await import("@/server/notify/senders");
  const { ownerNoticeEmail } = await import("@/server/notify/email");
  const { appUrl } = await import("@/server/payments/provider");
  await sendPush({ to: { accountId: owner.id }, title: payload.title, body: payload.body, data: { url } });
  if (owner.email) await sendEmail(owner.email, ownerNoticeEmail({ name: owner.name, title: payload.title, body: payload.body, url: `${appUrl()}${url}` }));
  // A job of its own, so WhatsApp being slow never sends the push and the email again.
  if (owner.phone) await enqueue("support.contact", { phone: owner.phone, text: `${payload.title}. ${payload.body}` });
}

