import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, HttpError, json, route } from "@/server/http";
import { connectKeys, disconnect, gatewayAccount } from "@/server/payments/orders";

/** The shop's own Cashfree account (any plan: payments checked automatically). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await gatewayAccount(grant, shopId));
});

/** Saves the owner's own Cashfree App ID and secret key, after Cashfree accepts them. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: z.string().max(64).optional(), appId: z.string().min(1, "Add the App ID").max(100), secret: z.string().min(1, "Add the secret key").max(300) }), 4096);
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await connectKeys(grant, shopId, { appId: input.appId, secret: input.secret }));
});

/** Removes the keys; customers pay the shop's UPI ID again. */
export const DELETE = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await disconnect(grant, shopId));
});
