import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { quoteFor, requireBilling, subscriptionOf } from "@/server/billing/service";
import { body, HttpError, json, route } from "@/server/http";
import { addonsInput, cycleInput, planInput, shopIdInput } from "../schema";

/** The exact amount a plan change costs now, line by line, with GST. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput, plan: planInput, cycle: cycleInput, addons: addonsInput }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to choose a plan.");
  requireBilling(grant, shopId);
  return json(quoteFor(await subscriptionOf(shopId), input, Date.now()));
});
