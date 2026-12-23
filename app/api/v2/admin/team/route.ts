import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { inviteTeammate, listTeam } from "@/server/admin/team";
import { listRoles } from "@/server/admin/team-roles";
import { limit } from "@/server/ops/limit";

/** The VyapaarMate team: everyone on it with their role and when they were last seen, and what each role may do. */
export const GET = route(async (request: Request) => json({ team: await listTeam(await grantFor(request)), roles: await listRoles() }));

/** An Admin adds someone by work email; they choose a password from the emailed link. */
export const POST = route(async (request: Request) => {
  limit(request, "admin.team", 0.2, 5);
  const input = await body(request, z.object({ name: z.string().max(200), email: z.string().max(200), role: z.string().max(60), languages: z.string().max(200).default("") }).strict());
  return json(await inviteTeammate(await grantFor(request), input, new URL(request.url).origin));
});
