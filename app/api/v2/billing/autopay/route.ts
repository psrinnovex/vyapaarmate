import { grantFor } from "@/server/auth/session";
import { stopAutopay } from "@/server/billing/service";
import { HttpError, json, route } from "@/server/http";

/** Turns UPI AutoPay off; the next period is paid by hand after a reminder. */
export const DELETE = route(async (request: Request) => {
  const grant = await grantFor(request);
  const shopId = new URL(request.url).searchParams.get("shopId") ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner.");
  return json(await stopAutopay(grant, shopId));
});
