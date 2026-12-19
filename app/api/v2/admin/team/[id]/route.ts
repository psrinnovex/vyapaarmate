import { z } from "zod";
import { TEAM_ROLES, type TeamRole } from "@/features/team";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { changeRole, removeTeammate, resendInvite } from "@/server/admin/team";

type Params = { params: Promise<{ id: string }> };

const change = z.union([z.object({ role: z.enum(TEAM_ROLES as [string, ...string[]]) }).strict(), z.object({ resend: z.literal(true) }).strict()]);

/** An Admin changes someone's role, or sends their invite again. */
export const PATCH = route(async (request: Request, { params }: Params) => {
  const id = (await params).id.slice(0, 64);
  const input = await body(request, change);
  const grant = await grantFor(request);
  return json("resend" in input ? await resendInvite(grant, id, new URL(request.url).origin) : await changeRole(grant, id, input.role as TeamRole));
});

/** An Admin removes someone from the team, with the reason for the audit log. */
export const DELETE = route(async (request: Request, { params }: Params) => {
  const input = await body(request, z.object({ reason: z.string().max(400) }).strict());
  return json(await removeTeammate(await grantFor(request), (await params).id.slice(0, 64), input.reason));
});
