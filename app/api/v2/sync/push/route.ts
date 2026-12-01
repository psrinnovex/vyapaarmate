import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { push } from "@/server/sync/service";

/** Runs a device’s queued changes, in order. Each change is applied at most once. */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ mutations: z.array(z.unknown()).max(50) }), 512 * 1024);
  const grant = await grantFor(request);
  return json({ results: await push(grant, input.mutations) });
});
