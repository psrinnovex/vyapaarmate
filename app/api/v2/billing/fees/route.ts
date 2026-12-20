import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { feeSummary } from "@/server/billing/fees";
import { startTopup } from "@/server/billing/topup";
import { body, HttpError, json, route } from "@/server/http";
import { shopIdInput } from "../schema";

/** The business's VyapaarMate balance for per-order fees and its latest entries (owner, staff, team). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the business to see its balance.");
  return json(await feeSummary(grant, shopId));
});

/** Starts a top-up paid online (owner only). Opens /pay/<id>; the balance updates when it goes through. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput, amountPaise: z.number().int().min(1).max(5_000_000), returnTo: z.string().max(300).optional() }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to top up.");
  return json(await startTopup(grant, { shopId, amountPaise: input.amountPaise, returnTo: input.returnTo }));
});
