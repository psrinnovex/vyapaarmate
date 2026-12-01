import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { push } from "@/server/sync/service";
import { runJobs } from "@/server/jobs/run";
import { after } from "next/server";

/** Runs a device’s queued changes, in order. Each change is applied at most once. */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ mutations: z.array(z.unknown()).max(50) }), 512 * 1024);
  const grant = await grantFor(request);
  const results = await push(grant, input.mutations);
  // Changes that queued WhatsApp updates or notifications send them right after answering.
  if (results.some((r) => r.ok)) after(() => runJobs({ deadlineMs: 20_000 }).catch((error) => console.error("[jobs]", error)));
  return json({ results });
});
