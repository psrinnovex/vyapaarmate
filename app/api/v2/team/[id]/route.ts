import { z } from "zod";
import { requireSession } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { listTeam, removePerson, updatePerson } from "@/server/team";

export const PATCH = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await requireSession(request);
  const input = await body(request, z.object({ name: z.string().max(80).optional(), job: z.string().max(30).optional() }));
  await updatePerson(session, (await params).id, input);
  return json({ people: await listTeam(session) });
});

/** Removes someone from the team and signs out all their devices. */
export const DELETE = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await requireSession(request);
  await removePerson(session, (await params).id);
  return json({ people: await listTeam(session) });
});
