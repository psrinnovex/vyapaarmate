import { checkOrder } from "@/server/billing/service";
import { HttpError, json, route } from "@/server/http";
import { PLAN_NAMES } from "@/features/billing/plans";

/**
 * Where a plan payment stands. The id is the payer's own link (16 random bytes), so the return page
 * works in any browser, signed in or not; it shows only the amount, plan and result.
 */
export const GET = route(async (_request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^bo_[a-f0-9]{16}$/.test(id)) throw new HttpError(404, "This payment doesn't exist.");
  const order = await checkOrder(id, null);
  return json({
    id: order.id,
    status: order.status,
    plan: order.plan,
    planName: PLAN_NAMES[order.plan],
    cycle: order.cycle,
    total: order.total_paise,
    method: order.method,
    failure: order.failure,
    periodEnd: new Date(order.period_end).getTime()
  });
});
