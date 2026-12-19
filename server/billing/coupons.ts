import type { PoolClient } from "pg";
import { DAY, PLAN_NAMES, type PaidPlan } from "@/features/billing/plans";
import { couponPattern, istDay, type Coupon } from "@/features/sync/model";
import { checkAttempts, failAttempt } from "@/server/auth/limits";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { commitSystem } from "@/server/sync/service";
import { PLATFORM } from "@/server/sync/store";
import type { Grant } from "@/server/sync/visibility";

/**
 * Plan coupons (the team makes them on the console, features/sync/model.ts coupon.add). An owner
 * types one on Plan and billing: a percentage comes off the plan's price for the first paid period
 * (start or upgrade, extras not included), free days start the plan at once with no payment. Each
 * business uses a code once; vm.coupon_use counts the uses, and the code's row shows the count.
 */

const shortDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

/** The code as typed, checked for this business (and plan, when one is chosen). Throws the reason it can't be used. */
export async function couponFor(shopId: string, typed: string, plan?: PaidPlan, now = Date.now()): Promise<Coupon> {
  const code = typed.trim().toUpperCase();
  if (!couponPattern.test(code)) throw new HttpError(400, "Check the code: it is 4 to 20 letters and digits.");
  // Codes can't be guessed: ten wrong ones a day for each business.
  const tries = `coupon:${shopId}`;
  await checkAttempts(tries, 10, 24 * 60);
  const [row] = await query<{ data: Coupon }>("SELECT data FROM vm.row WHERE tbl = 'coupons' AND id = $1", [code]);
  const coupon = row?.data;
  if (!coupon || !coupon.active) {
    await failAttempt(tries);
    throw new HttpError(404, `${code} isn't a working code. Check it with the person who gave it to you.`);
  }
  if (coupon.ends && coupon.ends < istDay(now)) throw new HttpError(409, `${code} ended on ${shortDate.format(Date.parse(`${coupon.ends}T12:00:00+05:30`))}.`);
  const [use] = await query<{ used: number; mine: boolean }>("SELECT count(*)::int AS used, bool_or(shop_id = $2) AS mine FROM vm.coupon_use WHERE code = $1", [code, shopId]);
  if (use?.mine) throw new HttpError(409, `Your business already used ${code}.`);
  if (coupon.limit !== null && (use?.used ?? 0) >= coupon.limit) throw new HttpError(409, `${code} has been used up.`);
  if (plan && coupon.plan !== plan) throw new HttpError(409, `${code} is for ${PLAN_NAMES[coupon.plan]}. Choose ${PLAN_NAMES[coupon.plan]} to use it.`);
  return coupon;
}

/** The amount a percentage code takes off one period's plan price, in paise. */
export const couponOff = (coupon: Coupon, planAmount: number) => (coupon.kind === "percent" ? Math.round((planAmount * coupon.value) / 100) : 0);

/** Counts one use for this business, inside the payment's transaction. False when it was already counted. */
export async function markCouponUsed(db: PoolClient, code: string, shopId: string, billingOrderId: string | null) {
  const { rowCount } = await db.query("INSERT INTO vm.coupon_use (code, shop_id, billing_order_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [code, shopId, billingOrderId]);
  return (rowCount ?? 0) > 0;
}

/** Puts the number of uses on the code's row, so the team sees it live. */
export async function showCouponUses(code: string) {
  const [use] = await query<{ used: number }>("SELECT count(*)::int AS used FROM vm.coupon_use WHERE code = $1", [code]);
  await commitSystem(PLATFORM, "coupon.used", `Coupon ${code} used ${use?.used ?? 0} times`, [{ table: "coupons", op: "patch", id: code, patch: { used: use?.used ?? 0 } }], "billing");
}

/**
 * An owner types a code on Plan and billing. Free days start the plan now, without payment, when the
 * business is on Free; a percentage is checked and left for the payment step to apply.
 */
export async function redeemCoupon(grant: Grant, shopId: string, typed: string, now = Date.now()) {
  const { requireBilling, subscriptionOf, syncShop, notifyOwner, longDate } = await import("./service");
  requireBilling(grant, shopId);
  const coupon = await couponFor(shopId, typed, undefined, now);
  if (coupon.kind === "percent") return { kind: "percent" as const, code: coupon.id, plan: coupon.plan, value: coupon.value };
  const sub = await subscriptionOf(shopId);
  if (sub.plan !== "free") throw new HttpError(409, `${coupon.id} gives free days from the Free plan. Use it when your ${PLAN_NAMES[sub.plan]} plan ends.`);
  const until = now + coupon.value * DAY;
  await tx(async (db) => {
    if (!(await markCouponUsed(db, coupon.id, shopId, null))) throw new HttpError(409, `Your business already used ${coupon.id}.`);
    await db.query(
      "UPDATE vm.subscription SET plan = $2, cycle = 'month', status = 'trialing', period_start = to_timestamp($3/1000.0), period_end = to_timestamp($4/1000.0), next_plan = NULL, cancel_at_end = false, reminded = '[]', updated_at = now() WHERE shop_id = $1",
      [shopId, coupon.plan, now, until]
    );
  });
  await showCouponUses(coupon.id);
  await syncShop(shopId);
  await notifyOwner(shopId, `${PLAN_NAMES[coupon.plan]} free until ${longDate(until)}`, `Code ${coupon.id} worked. No payment is needed for this time; after it you move to Free unless you choose a plan.`);
  return { kind: "days" as const, code: coupon.id, plan: coupon.plan, value: coupon.value, until };
}
