import { checkTopup } from "@/server/billing/topup";
import { query } from "@/server/db";
import { HttpError, json, route } from "@/server/http";

/**
 * Where a balance top-up stands. The id is the payer's own link (8 random bytes), so the return page
 * works in any browser, signed in or not; it shows only the amount, the result and the new balance.
 */
export const GET = route(async (_request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^ft_[a-f0-9]{16}$/.test(id)) throw new HttpError(404, "This payment doesn't exist.");
  const topup = await checkTopup(id);
  const [acc] = topup.status === "paid" ? await query<{ balance_paise: number }>("SELECT balance_paise FROM vm.fee_account WHERE shop_id = $1", [topup.shop_id]) : [];
  return json({ id: topup.id, status: topup.status, total: topup.amount_paise, failure: topup.failure, balance: acc?.balance_paise ?? null });
});
