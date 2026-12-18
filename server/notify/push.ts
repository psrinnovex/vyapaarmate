import { sha256 } from "@/server/auth/tokens";
import { query } from "@/server/db";
import { seal, unseal } from "@/server/secrets";

/**
 * Push notifications to the phone apps through Expo's push service (free; it forwards to Apple
 * and Google). VM_PUSH_DRIVER = log (development) | expo. EXPO_ACCESS_TOKEN is optional.
 */

export type PushTarget = { accountId: string } | { shopStaff: string } | { phone: string };

export interface PushMessage {
  to: PushTarget;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * A phone's push token is kept sealed (anyone holding one could send that phone notifications):
 * the row is found by a hash of the token, and the token itself is opened only to send.
 */
export const pushKey = (token: string) => `h:${sha256(token)}`;
export const sealPushToken = (token: string) => seal(token, "push");

type TokenRow = { token: string; token_sealed: string | null };

async function rowsFor(to: PushTarget) {
  if ("accountId" in to) return query<TokenRow>("SELECT token, token_sealed FROM vm.push_token WHERE account_id = $1", [to.accountId]);
  if ("shopStaff" in to) {
    return query<TokenRow>(
      `SELECT t.token, t.token_sealed FROM vm.push_token t JOIN vm.account a ON a.id = t.account_id
        WHERE t.app = 'business' AND a.disabled_at IS NULL
          AND ((a.shop_id = $1 AND a.role IN ('owner', 'staff')) OR (a.role = 'owner' AND EXISTS (SELECT 1 FROM vm.owner_shop o WHERE o.account_id = a.id AND o.shop_id = $1)))`,
      [to.shopStaff]
    );
  }
  return query<TokenRow>("SELECT t.token, t.token_sealed FROM vm.push_token t JOIN vm.account a ON a.id = t.account_id WHERE a.phone = $1 AND t.app = 'customer' AND a.disabled_at IS NULL", [to.phone]);
}

/** The phones to send to: each row's key and its opened token (older rows hold the plain token). */
async function tokensFor(to: PushTarget) {
  const out: { key: string; token: string }[] = [];
  for (const row of await rowsFor(to)) {
    try {
      out.push({ key: row.token, token: row.token_sealed ? unseal(row.token_sealed, "push") : row.token });
    } catch {
      // Sealed with a key that is gone: the phone registers again on its next launch.
    }
  }
  return out;
}

/** Sends to every phone of the target. Tokens Expo says are dead are removed. Returns how many were sent. */
export async function sendPush(message: PushMessage) {
  const phones = await tokensFor(message.to);
  const tokens = phones.map((p) => p.token);
  if (!tokens.length) return 0;
  const driver = process.env.VM_PUSH_DRIVER ?? (process.env.NODE_ENV === "production" ? "expo" : "log");
  if (driver === "log") {
    console.log(`[push] ${tokens.length} phone(s): ${message.title} — ${message.body}`);
    return tokens.length;
  }
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}) },
    // A business alert names its business, so an owner of several opens the right one when tapping it.
    body: JSON.stringify(tokens.map((to) => ({ to, title: message.title, body: message.body, data: { ...message.data, ...("shopStaff" in message.to ? { shopId: message.to.shopStaff } : {}) }, sound: "default", channelId: "orders", priority: "high" }))),
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Expo push answered ${response.status}`);
  const result = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const dead = (result.data ?? []).map((r, i) => (r.status === "error" && r.details?.error === "DeviceNotRegistered" ? phones[i].key : null)).filter(Boolean);
  if (dead.length) await query("DELETE FROM vm.push_token WHERE token = ANY($1::text[])", [dead]);
  return tokens.length - dead.length;
}
