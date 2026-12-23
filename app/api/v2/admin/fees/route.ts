import { z } from "zod";
import { requireTeamSees } from "@/server/admin/roles";
import { grantFor } from "@/server/auth/session";
import { adjustBalance, feesAdmin } from "@/server/billing/fees";
import { body, json, route } from "@/server/http";

/** The team's view of order fees: this month's take and every balance, lowest first (the team). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  requireTeamSees(grant, "billing.see");
  return json(await feesAdmin());
});

/** A correction to a business's balance (after a dispute, goodwill), logged with who made it. */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ shopId: z.string().regex(/^[\w-]{2,64}$/), amountPaise: z.number().int().min(-5_000_000).max(5_000_000), note: z.string().trim().min(3).max(200) }).strict());
  return json(await adjustBalance(await grantFor(request), input.shopId, input.amountPaise, input.note));
});
