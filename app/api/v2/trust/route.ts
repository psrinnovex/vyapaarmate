import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { trustOf } from "@/server/trust";

/** The signed-in customer's own record: whether they can pay at the counter now, and why not. */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const record = await trustOf(grant.phone);
  return json({ verified: Boolean(grant.phone), ...record });
});
