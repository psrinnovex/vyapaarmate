import type { IconSize } from "@/features/festivals";
import { route } from "@/server/http";
import { iconPng } from "@/server/media/service";

const SIZES: Record<string, IconSize | 1024> = { "192.png": 192, "512.png": 512, "1024.png": 1024, "mask.png": "mask" };
/** A new picture has a new address, so a copy is kept for a year, on the phone and at the edge. */
const KEPT = "public, max-age=31536000, s-maxage=31536000, immutable";

/** An app icon the team uploaded, as a PNG (features/festivals.ts iconPath). Public, and only icons: no other photo opens here. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ ref: string; file: string }> }) => {
  const { ref, file } = await params;
  const size = SIZES[file];
  const icon = size ? await iconPng(ref, size) : null;
  if (!icon) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(icon), { headers: { "Content-Type": "image/png", "Cache-Control": KEPT, "X-Content-Type-Options": "nosniff" } });
});
