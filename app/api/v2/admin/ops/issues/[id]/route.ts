import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { issueDetail, setIssueStatus } from "@/server/ops/admin";

type Params = { params: Promise<{ id: string }> };

/** One issue: what it says, where, how often and who hit it (admin only). */
export const GET = route(async (request: Request, { params }: Params) => json(await issueDetail(await grantFor(request), (await params).id.slice(0, 64))));

/** Marks an issue resolved, muted or open again. A resolved issue that happens again reopens by itself. */
export const PATCH = route(async (request: Request, { params }: Params) => {
  const input = await body(request, z.object({ status: z.enum(["open", "resolved", "muted"]) }));
  return json(await setIssueStatus(await grantFor(request), (await params).id.slice(0, 64), input.status));
});
