import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { cancel, resume } from "@/server/billing/service";
import { body, HttpError, json, route } from "@/server/http";
import { shopIdInput } from "../schema";

/** Cancel (B61): the plan stays until the period ends, then Free. DELETE undoes it. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await cancel(grant, shopId));
});

export const DELETE = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await resume(grant, shopId));
});
