import { checkLocal, localStorageDriver } from "@/server/media/storage";
import { HttpError, json, route } from "@/server/http";

/** Development storage: receives an original the way S3 would, checking the signed slot. */
export const PUT = route(async (request: Request) => {
  const local = localStorageDriver();
  if (!local) throw new HttpError(404, "Not found.");
  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? "";
  const type = url.searchParams.get("type") ?? "";
  const bytes = Number(url.searchParams.get("bytes"));
  const exp = Number(url.searchParams.get("exp"));
  if (!/^o\/m_[a-f0-9]{16}$/.test(key) || !checkLocal(`put:${key}:${type}:${bytes}`, exp, url.searchParams.get("sig") ?? "")) throw new HttpError(403, "This upload link has expired. Try again.");
  if (request.headers.get("content-type") !== type) throw new HttpError(400, "The file type changed. Try again.");
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length !== bytes) throw new HttpError(400, "The upload was cut short. Try again.");
  await local.write("private", key, body);
  return json({ ok: true });
});
