import { parsePin } from "@/features/geo";
import { requireTeamAction } from "@/server/admin/roles";
import { grantFor } from "@/server/auth/session";
import { edgeFor } from "@/server/geo/places";
import { HttpError, json, route } from "@/server/http";

/** GET ?name=…&city=…&at=lat,lng: the area's edge on the map, or null where the map has none (the team opening an area). */
export const GET = route(async (request: Request) => {
  requireTeamAction(await grantFor(request), "platform.launch");
  const params = new URL(request.url).searchParams;
  const name = (params.get("name") ?? "").trim().slice(0, 60);
  const at = parsePin(params.get("at") ?? "");
  if (name.length < 2 || !at) throw new HttpError(400, "Give the area's name and a place in India as lat,lng");
  return json({ shape: await edgeFor(name, (params.get("city") ?? "").slice(0, 60), at) });
});
