import { z } from "zod";
import { TEAM_ROLES } from "@/features/team";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { inviteTeammate, listTeam } from "@/server/admin/team";
import { limit } from "@/server/ops/limit";

/** The VyapaarMate team: everyone on it, their role and when they were last seen. */
export const GET = route(async (request: Request) => json({ team: await listTeam(await grantFor(request)) }));

/** An Admin invites someone by work email; they choose a password from the emailed link. */
export const POST = route(async (request: Request) => {
  limit(request, "admin.team", 0.2, 5);
  const input = await body(
    request,
    z.object({ name: z.string().max(200), email: z.string().max(200), role: z.enum(TEAM_ROLES as [string, ...string[]]), languages: z.string().max(200).default("") }).strict()
  );
  return json(await inviteTeammate(await grantFor(request), input as Parameters<typeof inviteTeammate>[1], new URL(request.url).origin));
});
