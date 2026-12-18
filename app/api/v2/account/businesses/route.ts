import { z } from "zod";
import { requireSession } from "@/server/auth/session";
import { listBusinesses, switchBusiness } from "@/server/businesses";
import { body, json, route } from "@/server/http";

/** The businesses the signed-in person works on, each with its review status; `current` is this device's. */
export const GET = route(async (request: Request) => json({ businesses: await listBusinesses(await requireSession(request)) }));

/** Makes this device work on another of the owner's businesses. */
export const POST = route(async (request: Request) => {
  const session = await requireSession(request);
  const input = await body(request, z.object({ shopId: z.string().min(3).max(64) }));
  return json({ account: await switchBusiness(session, input.shopId) });
});
