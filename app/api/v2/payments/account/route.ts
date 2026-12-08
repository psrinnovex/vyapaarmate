import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, HttpError, json, route } from "@/server/http";
import { connect, disconnect, gatewayAccount } from "@/server/payments/orders";

/** The shop's own payment gateway account (Pro: payments checked automatically). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await gatewayAccount(grant, shopId));
});

/** Starts connecting: returns the gateway's onboarding page. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: z.string().max(64).optional(), returnTo: z.string().max(300).optional() }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await connect(grant, shopId, input.returnTo));
});

/** Stops taking payments through it; customers pay the shop's UPI ID again. */
export const DELETE = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await disconnect(grant, shopId));
});
