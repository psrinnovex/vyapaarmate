import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { exportPreRegistrations, listPreRegistrations, type PreFilter } from "@/server/preregister";

/** GET ?kind&todo&area&find&page: one page of the pre-registrations; with ?format=csv the whole filtered list as a file (Admins only). */
export const GET = route(async (request: Request) => {
  const grant = await grantFor(request);
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  const filter: PreFilter = { kind: kind === "shop" || kind === "customer" ? kind : null, todo: params.has("todo"), area: params.get("area"), find: params.get("find") ?? "", page: Number(params.get("page")) || 0 };
  if (params.get("format") !== "csv") return json(await listPreRegistrations(grant, filter));
  return new Response(await exportPreRegistrations(grant, filter), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="vyapaarmate-pre-registrations.csv"', "cache-control": "no-store" }
  });
});
