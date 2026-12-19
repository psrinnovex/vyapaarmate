import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { listAudit, recordAudit } from "@/server/admin/audit";
import { HttpError } from "@/server/http";

/** The team's audit log, newest first, for the last `days` days (at most a year). */
export const GET = route(async (request: Request) => {
  const days = Number(new URL(request.url).searchParams.get("days") ?? 7) || 7;
  return json({ entries: await listAudit(await grantFor(request), days) });
});

/** A download from the team console (a CSV of the log or a list) is itself written in the log. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can do this.");
  const input = await body(request, z.object({ what: z.string().min(3).max(120) }).strict());
  await recordAudit({ grant, kind: "export", did: `Exported ${input.what}`, on: "Team console" });
  return json({ ok: true });
});
