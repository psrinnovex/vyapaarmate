import { grantFor } from "@/server/auth/session";
import { summary } from "@/server/billing/service";
import { HttpError, json, route } from "@/server/http";

/** The shop's plan, what renews when, extras, limits and invoices (B50, BA settings). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to see the plan.");
  return json(await summary(grant, shopId));
});
