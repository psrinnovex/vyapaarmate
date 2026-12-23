import { grantFor } from "@/server/auth/session";
import { invoice, requireBilling } from "@/server/billing/service";
import { invoiceLink } from "@/server/billing/links";
import { HttpError, json, route } from "@/server/http";

/** One GST invoice or credit note, with a link to its printable page (valid for a day). */
export const GET = route(async (request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const found = await invoice(id);
  if (!found) throw new HttpError(404, "No such invoice.");
  requireBilling(await grantFor(request), found.shop_id, true);
  return json({ ...found, issuedAt: new Date(found.issued_at).getTime(), url: invoiceLink(found.id) });
});
