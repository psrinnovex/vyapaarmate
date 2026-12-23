import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { couponFor } from "@/server/billing/coupons";
import { quoteFor, requireBilling, subscriptionOf } from "@/server/billing/service";
import { body, HttpError, json, route } from "@/server/http";
import { addonsInput, couponInput, cycleInput, planInput, shopIdInput } from "../schema";

/** The exact amount a plan change costs now, line by line, with GST and a coupon's discount. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput, plan: planInput, cycle: cycleInput, addons: addonsInput, coupon: couponInput }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to choose a plan.");
  requireBilling(grant, shopId, true);
  const coupon = input.coupon ? await couponFor(shopId, input.coupon, input.plan) : null;
  return json(quoteFor(await subscriptionOf(shopId), { ...input, coupon }, Date.now()));
});
