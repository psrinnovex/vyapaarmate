import { z } from "zod";
import { requireSession } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { addPerson, listTeam } from "@/server/team";

/** The business's people (Staff and roles). */
export const GET = route(async (request: Request) => json({ people: await listTeam(await requireSession(request)) }));

/** Adds someone by phone number (a WhatsApp invite) or, with no number, by email (an email invite); they sign in with a code. */
export const POST = route(async (request: Request) => {
  const session = await requireSession(request);
  const input = await body(request, z.object({ name: z.string().max(80), phone: z.string().max(20).optional(), email: z.string().max(120).optional(), job: z.string().max(30) }));
  return json({ id: await addPerson(session, input), people: await listTeam(session) });
});
