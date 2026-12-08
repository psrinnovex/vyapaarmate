import { after } from "next/server";
import { json, route } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { receiveWebhook } from "@/server/payments/events";

/**
 * Cashfree callbacks (payments, refunds, UPI AutoPay subscriptions, partner accounts). The signature
 * (HMAC of timestamp + body with the secret) is checked first; each event is stored once (a repeat
 * is a no-op) and handled by a job, so a slow handler never makes Cashfree retry.
 */
export const POST = route(async (request: Request) => {
  const raw = await request.text();
  const count = await receiveWebhook("cashfree", raw, request.headers);
  after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  return json({ ok: true, events: count });
});
