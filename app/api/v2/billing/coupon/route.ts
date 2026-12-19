import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { redeemCoupon } from "@/server/billing/coupons";
import { body, HttpError, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { shopIdInput } from "../schema";

/** An owner types a plan coupon: free days start now; a percentage is checked for the payment step. */
export const POST = route(async (request: Request) => {
  limit(request, "billing.coupon", 0.1, 5);
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput, code: z.string().trim().min(1).max(20) }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to use a code.");
  return json(await redeemCoupon(grant, shopId, input.code));
});
