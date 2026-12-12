import { z } from "zod";
import { grantFor, publicAccount, readSession, sessionActive } from "@/server/auth/session";
import { body, HttpError, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { snapshot } from "@/server/sync/service";

const scope = z.object({
  shops: z.array(z.string().max(80)).max(50).default([]),
  slugs: z.array(z.string().max(80)).max(20).default([]),
  directory: z.boolean().default(false),
  mine: z.boolean().default(false),
  tokens: z.array(z.string().max(40)).max(20).default([])
});

/** Everything this person may see for the businesses asked for, and where each log stands. */
export const POST = route(async (request: Request) => {
  limit(request, "sync.snapshot", 1, 12);
  const input = await body(request, scope);
  const grant = await grantFor(request);
  if (input.shops.includes("*") && grant.role !== "admin") throw new HttpError(403, "Only admins can load every business.");
  const session = await readSession(request);
  return json({ ...(await snapshot(grant, input)), account: sessionActive(session) ? publicAccount(session.account) : null });
});
