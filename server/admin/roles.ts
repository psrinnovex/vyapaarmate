import { teamCan, teamCanAny, teamRefusal, type Permission } from "@/features/team";
import { HttpError } from "@/server/http";
import { accessIn, type Grant } from "@/server/sync/visibility";

/** Lets an action through only for someone on the team whose role allows it (features/team.ts). */
export function requireTeamAction(grant: Grant, action: string) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can do this.");
  if (!teamCan(accessIn(grant), action)) throw new HttpError(403, teamRefusal(action));
}

/** Lets a read through only for someone on the team whose role sees any of these. */
export function requireTeamSees(grant: Grant, ...any: Permission[]) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  if (!teamCanAny(accessIn(grant), ...any)) throw new HttpError(403, teamRefusal(any[0]));
}
