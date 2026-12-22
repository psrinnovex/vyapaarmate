import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { markContacted, removePreRegistration } from "@/server/preregister";

type Ctx = { params: Promise<{ id: string }> };

/** Marks that the team contacted this person, or takes the mark back. */
export const PATCH = route(async (request: Request, { params }: Ctx) => {
  const input = await body(request, z.object({ contacted: z.boolean() }).strict());
  await markContacted(await grantFor(request), (await params).id, input.contacted);
  return json({ ok: true });
});

/** Erases it, when the person asks. */
export const DELETE = route(async (request: Request, { params }: Ctx) => {
  await removePreRegistration(await grantFor(request), (await params).id);
  return json({ ok: true });
});
