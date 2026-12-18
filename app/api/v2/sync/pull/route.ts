import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { query } from "@/server/db";
import { body, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { pull } from "@/server/sync/service";
import { sweepDueJobs } from "@/server/jobs/kick";

/** Catches up on the businesses a device follows: the events it may see after each cursor. */
export const POST = route(async (request: Request) => {
  limit(request, "sync.pull", 4, 30);
  const input = await body(request, z.object({ cursors: z.record(z.string().max(80), z.number().int().min(0)), tokens: z.array(z.string().max(40)).max(20).default([]) }));
  const grant = await grantFor(request);
  if (input.tokens.length) {
    const rows = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = $1 AND data->>$2 = ANY($3::text[])", ["orders", "publicToken", input.tokens]);
    grant.orderIds = new Set(rows.map((r) => r.id));
  }
  sweepDueJobs();
  return json(await pull(grant, input.cursors));
});
