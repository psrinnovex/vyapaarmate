import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { rejectPlanClaim } from "@/server/billing/direct";
import { body, json, route } from "@/server/http";

/** The team couldn't find a payment a shop says it made; the owner is told why. */
export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const input = await body(request, z.object({ reason: z.string().trim().min(3).max(200) }).strict());
  return json(await rejectPlanClaim(await grantFor(request), id, input.reason));
});
