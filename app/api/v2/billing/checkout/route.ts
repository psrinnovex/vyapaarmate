import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { startCheckout } from "@/server/billing/service";
import { body, HttpError, json, route } from "@/server/http";
import { addonsInput, couponInput, cycleInput, planInput, shopIdInput } from "../schema";

/** Starts paying for a plan: a one-time UPI payment or a UPI AutoPay mandate. Opens /pay/<id>. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(
    request,
    z.object({
      shopId: shopIdInput,
      plan: planInput,
      cycle: cycleInput,
      addons: addonsInput,
      method: z.enum(["once", "autopay"]).default("once"),
      returnTo: z.string().max(300).optional(),
      coupon: couponInput,
      billing: z.object({ name: z.string().max(120), address: z.string().max(300), gstin: z.string().max(15).nullable(), email: z.string().email().max(120).nullable() }).partial().optional()
    })
  );
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to choose a plan.");
  return json(await startCheckout(grant, { ...input, shopId }));
});
