import { after } from "next/server";
import { json, route } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { receiveWebhook } from "@/server/payments/events";

/** Signed callbacks from the built-in test gateway (VM_PAYMENT_PROVIDER=sandbox). */
export const POST = route(async (request: Request) => {
  const raw = await request.text();
  const count = await receiveWebhook("sandbox", raw, request.headers);
  after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  return json({ ok: true, events: count });
});
