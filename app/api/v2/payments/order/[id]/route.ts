import { HttpError, json, route } from "@/server/http";
import { checkOrderPayment } from "@/server/payments/orders";

/** Where an online order payment stands (the payer's own link). */
export const GET = route(async (_request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^op_[a-f0-9]{16}$/.test(id)) throw new HttpError(404, "This payment doesn't exist.");
  const p = await checkOrderPayment(id);
  return json({ id: p.id, status: p.status, total: p.amount_paise, orderId: p.order_id });
});
