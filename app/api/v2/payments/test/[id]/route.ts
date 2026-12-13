import { after } from "next/server";
import { z } from "zod";
import { body, HttpError, json, route } from "@/server/http";
import { runJobs } from "@/server/jobs/run";
import { providerName } from "@/server/payments/provider";
import { sandboxAct } from "@/server/payments/sandbox";

/** The test gateway's page: the tester pays, declines or closes it. Test mode only. */
export const POST = route(async (request: Request, ctx: { params: Promise<{ id: string }> }) => {
  if (providerName() !== "sandbox") throw new HttpError(404, "Not found.");
  const { id } = await ctx.params;
  const input = await body(request, z.object({ outcome: z.enum(["paid", "failed", "dropped"]), failRenewals: z.boolean().optional() }));
  // The result goes out as a webhook (job sandbox.deliver), as a real gateway would send it.
  after(() => runJobs({ deadlineMs: 20_000 }).catch(() => undefined));
  return json(await sandboxAct(id, input.outcome, { failRenewals: input.failRenewals }));
});
