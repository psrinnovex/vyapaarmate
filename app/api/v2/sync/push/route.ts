import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { push } from "@/server/sync/service";

/** Runs a device’s queued changes, in order. Each change is applied at most once. */
export const POST = route(async (request: Request) => {
  limit(request, "sync.push", 8, 40);
  const input = await body(request, z.object({ mutations: z.array(z.unknown()).max(50) }), 512 * 1024);
  const grant = await grantFor(request);
  const results = await push(grant, input.mutations);
  return json({ results: results.map((result) => ({ mutationId: result.mutationId, ok: result.ok, shopId: result.shopId, seq: result.seq, error: result.error })) });
});
