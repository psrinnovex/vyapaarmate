import { teamCan, teamRefusal } from "@/features/team";
import { HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";

/** Lets an action through only for someone on the team whose role allows it (features/team.ts). */
export function requireTeamAction(grant: Grant, action: string) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can do this.");
  if (!teamCan(grant.job, action)) throw new HttpError(403, teamRefusal(action));
}
