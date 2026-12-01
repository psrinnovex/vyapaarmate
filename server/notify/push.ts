import { query } from "@/server/db";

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

async function tokensFor(to: PushTarget) {
  if ("accountId" in to) return query<{ token: string }>("SELECT token FROM vm.push_token WHERE account_id = $1", [to.accountId]);
  if ("shopStaff" in to) {
    return query<{ token: string }>(
      "SELECT t.token FROM vm.push_token t JOIN vm.account a ON a.id = t.account_id WHERE a.shop_id = $1 AND a.role IN ('owner', 'staff') AND t.app = 'business' AND a.disabled_at IS NULL",
      [to.shopStaff]
    );
  }
  return query<{ token: string }>("SELECT t.token FROM vm.push_token t JOIN vm.account a ON a.id = t.account_id WHERE a.phone = $1 AND t.app = 'customer' AND a.disabled_at IS NULL", [to.phone]);
}

/** Sends to every phone of the target. Tokens Expo says are dead are removed. Returns how many were sent. */
export async function sendPush(message: PushMessage) {
  const tokens = (await tokensFor(message.to)).map((r) => r.token);
  if (!tokens.length) return 0;
  const driver = process.env.VM_PUSH_DRIVER ?? (process.env.NODE_ENV === "production" ? "expo" : "log");
  if (driver === "log") {
    console.log(`[push] ${tokens.length} phone(s): ${message.title} — ${message.body}`);
    return tokens.length;
  }
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}) },
    body: JSON.stringify(tokens.map((to) => ({ to, title: message.title, body: message.body, data: message.data ?? {}, sound: "default", channelId: "orders", priority: "high" }))),
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Expo push answered ${response.status}`);
  const result = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const dead = (result.data ?? []).map((r, i) => (r.status === "error" && r.details?.error === "DeviceNotRegistered" ? tokens[i] : null)).filter(Boolean);
  if (dead.length) await query("DELETE FROM vm.push_token WHERE token = ANY($1::text[])", [dead]);
  return tokens.length - dead.length;
}
