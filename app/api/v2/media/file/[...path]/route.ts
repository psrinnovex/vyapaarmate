import { checkLocal, IMMUTABLE, localStorageDriver } from "@/server/media/storage";

/** Development storage: serves public photos (cached for a year) and private files with a signed link. */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const local = localStorageDriver();
  if (!local) return new Response("Not found", { status: 404 });
  const [area, ...rest] = (await params).path;
  const key = rest.join("/");
  if ((area !== "public" && area !== "private") || !/^(i|d)\/m_[a-f0-9]{16}\/(\d+\.(webp|avif)|document\.pdf)$/.test(key)) return new Response("Not found", { status: 404 });
  if (area === "private") {
    const url = new URL(request.url);
    if (!checkLocal(`get:${key}`, Number(url.searchParams.get("exp")), url.searchParams.get("sig") ?? "")) return new Response("This link has expired.", { status: 403 });
  }
  try {
    const file = await local.read(area, key);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": key.endsWith(".pdf") ? "application/pdf" : key.endsWith(".avif") ? "image/avif" : "image/webp",
        "Cache-Control": area === "public" ? IMMUTABLE : "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(key.endsWith(".pdf") ? { "Content-Disposition": "inline", "Content-Security-Policy": "sandbox" } : {})
      }
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
