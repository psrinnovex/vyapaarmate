import { after } from "next/server";
import { json, route } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { receiveWebhook } from "@/server/payments/events";

/**
 * Cashfree callbacks for our own account: plan payments and UPI AutoPay. A shop's own payments come
 * to /api/v2/webhooks/cashfree/<shopId> instead, checked with that shop's key. The signature
 * (HMAC of timestamp + body with the secret) is checked first; each event is stored once (a repeat
 * is a no-op) and handled by a job, so a slow handler never makes Cashfree retry.
 */
export const POST = route(async (request: Request) => {
  const raw = await request.text();
  const count = await receiveWebhook("cashfree", raw, request.headers);
  after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  return json({ ok: true, events: count });
});
