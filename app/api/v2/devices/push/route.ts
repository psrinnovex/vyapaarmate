import { z } from "zod";
import { query } from "@/server/db";
import { requireSession } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { pushKey, sealPushToken } from "@/server/notify/push";

/** The phone apps register their push token after sign-in (and again when it changes). */
export const POST = route(async (request: Request) => {
  const session = await requireSession(request);
  const input = await body(request, z.object({ token: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/, "That is not a push token."), platform: z.enum(["ios", "android"]), app: z.enum(["customer", "business"]) }));
  // Kept sealed, found by its hash (server/notify/push.ts); a plain copy from before is removed.
  await query("DELETE FROM vm.push_token WHERE token = $1", [input.token]);
  await query(
    `INSERT INTO vm.push_token (token, token_sealed, account_id, platform, app) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (token) DO UPDATE SET token_sealed = EXCLUDED.token_sealed, account_id = EXCLUDED.account_id, platform = EXCLUDED.platform, app = EXCLUDED.app, last_seen = now()`,
    [pushKey(input.token), sealPushToken(input.token), session.account.id, input.platform, input.app]
  );
  return json({ ok: true });
});

/** Signing out on a phone stops its notifications. */
export const DELETE = route(async (request: Request) => {
  const session = await requireSession(request);
  const token = new URL(request.url).searchParams.get("token") ?? "";
  await query("DELETE FROM vm.push_token WHERE token = ANY($1::text[]) AND account_id = $2", [[token, pushKey(token)], session.account.id]);
  return json({ ok: true });
});
