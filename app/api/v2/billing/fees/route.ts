import { grantFor } from "@/server/auth/session";
import { feeSummary } from "@/server/billing/fees";
import { HttpError, json, route } from "@/server/http";

/** The business's VyapaarMate balance for per-order fees and its latest entries (owner, staff, team). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the business to see its balance.");
  return json(await feeSummary(grant, shopId));
});
