import { createHash } from "node:crypto";
import { query } from "@/server/db";
import { json } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { verifyCashfreeWebhookSignature } from "@/services/cashfree";
import { after } from "next/server";

/**
 * Cashfree payment callbacks for v2. The signature (HMAC of timestamp + body with the secret) is
 * checked first; each callback is stored once (a repeat is a no-op) and handled by a job, so a
 * slow handler never makes Cashfree retry.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const check = verifyCashfreeWebhookSignature(raw, request.headers.get("x-webhook-signature") ?? "", request.headers.get("x-webhook-timestamp") ?? "");
  if (!check.verified) return json({ error: "Invalid signature." }, { status: 401 });
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid body." }, { status: 400 });
  }
  const data = (payload.data ?? {}) as { payment?: { cf_payment_id?: string | number } };
  const eventId = String(data.payment?.cf_payment_id ?? createHash("sha256").update(raw).digest("hex"));
  const kind = String(payload.type ?? "unknown");
  const [stored] = await query<{ id: string }>(
    "INSERT INTO vm.webhook (provider, event_id, kind, payload) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, event_id) DO NOTHING RETURNING id",
    ["cashfree", `${kind}:${eventId}`, kind, raw]
  );
  if (stored) {
    await query("INSERT INTO vm.job (kind, payload, dedupe) VALUES ($1, $2, $3) ON CONFLICT (dedupe) DO NOTHING", ["webhook.cashfree", JSON.stringify({ webhookId: stored.id }), `webhook:${stored.id}`]);
    after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  }
  return json({ ok: true });
}
