import { grantFor } from "@/server/auth/session";
import { sameOwner } from "@/server/businesses";
import { json, route } from "@/server/http";

/** For VyapaarMate reviewers: the other businesses this business's owner runs or has sent. */
export const GET = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return json({ businesses: await sameOwner(await grantFor(request), id) });
});
