import { query } from "@/server/db";
import { requireSession } from "@/server/auth/session";
import { HttpError, json, route } from "@/server/http";

/**
 * Deletes the signed-in customer's login. Only right after a fresh code (within 10 minutes of
 * signing in). Orders stay with the shops as bills, without the login. Business owners close
 * their business with support instead.
 */
export const POST = route(async (request: Request) => {
  const session = await requireSession(request);
  if (session.account.role !== "customer") throw new HttpError(403, "Business and team accounts are closed by VyapaarMate support.");
  const [fresh] = await query<{ ok: boolean }>("SELECT created_at > now() - interval '10 minutes' AS ok FROM vm.session WHERE token_hash = $1", [session.tokenHash]);
  if (!fresh?.ok) throw new HttpError(401, "Confirm with a new code first.");
  await query("DELETE FROM vm.account WHERE id = $1", [session.account.id]);
  return json({ ok: true });
});
