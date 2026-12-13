import { after } from "next/server";
import { HttpError, json, route } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { receiveWebhook } from "@/server/payments/events";
import { shopProviderName } from "@/server/payments/provider";

/**
 * Callbacks from a shop's own Cashfree account (each order payment names this address). Checked with
 * that shop's own secret key, and only events about that shop's payments and refunds are kept.
 */
export const POST = route(async (request: Request, ctx: { params: Promise<{ shopId: string }> }) => {
  const { shopId } = await ctx.params;
  if (!/^[\w-]{1,64}$/.test(shopId) || shopProviderName() !== "cashfree") throw new HttpError(404, "Not found.");
  const raw = await request.text();
  const count = await receiveWebhook("cashfree", raw, request.headers, shopId);
  after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  return json({ ok: true, events: count });
});
