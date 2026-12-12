import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { listIssues } from "@/server/ops/admin";

const STATUSES = ["open", "resolved", "muted", "all"] as const;
const SOURCES = ["", "web", "app", "server", "job"] as const;

/** Problems people hit, newest first; filter by status, where it came from, words or a shop (admin only). */
export const GET = route(async (request: Request) => {
  const url = new URL(request.url);
  const status = STATUSES.find((s) => s === url.searchParams.get("status")) ?? "open";
  const source = SOURCES.find((s) => s === (url.searchParams.get("source") ?? "")) ?? "";
  return json(await listIssues(await grantFor(request), { status, source, q: (url.searchParams.get("q") ?? "").slice(0, 80), shop: (url.searchParams.get("shop") ?? "").slice(0, 64) }));
});
