import { z } from "zod";
import { removeRole, saveRole } from "@/server/admin/team-roles";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";

const name = z.string().max(80);

/** An Admin changes what a role may do, or adds a role. Everyone with it signs in again. */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ name, team: name, access: z.array(z.string().max(40)).max(60), add: z.boolean() }).strict());
  return json(await saveRole(await grantFor(request), input));
});

/** An Admin puts a ready-made role back as it came, or removes one the team added. */
export const DELETE = route(async (request: Request) => {
  const input = await body(request, z.object({ name }).strict());
  return json(await removeRole(await grantFor(request), input.name));
});
