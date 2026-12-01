import { grantFor } from "@/server/auth/session";
import { HttpError, json, route } from "@/server/http";
import { privateUrl } from "@/server/media/service";

/** A five-minute link to a private document (the business it belongs to, and admins). */
export const GET = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!/^m_[a-f0-9]{16}$/.test(id)) throw new HttpError(404, "That document was not found.");
  const width = Number(new URL(request.url).searchParams.get("w")) || null;
  return json(await privateUrl(await grantFor(request), id, width));
});
