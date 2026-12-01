import { grantFor } from "@/server/auth/session";
import { HttpError, json, route } from "@/server/http";
import { finishUpload } from "@/server/media/service";

export const maxDuration = 60;

/** The original is uploaded: check it and make the sizes. Answers with the photo reference. */
export const POST = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!/^m_[a-f0-9]{16}$/.test(id)) throw new HttpError(404, "That upload was not found.");
  return json(await finishUpload(await grantFor(request), id));
});
