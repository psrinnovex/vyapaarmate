/**
 * A photo as rows store it: "m_<id>.<width>x<height>.<colour>", for example
 * "m_3f9a0c2b7d1e4a5f.1280x853.8a6b4c". Enough to lay the photo out at its shape, paint its
 * average colour at once, and pick the right size, with no extra request. Business documents are
 * "m_<id>.doc" and are only opened through short signed links.
 */

export const WIDTHS = [160, 320, 640, 960, 1280] as const;
/** The sizes photos stored before December 2026 have (no 960, no own width). */
const OLD_WIDTHS = [160, 320, 640, 1280];
export const BLUR = 16;

/**
 * The long edge a photo is shrunk to on the device before it goes up. The server keeps sizes up to
 * 1280 px, so a menu item's photo needs no more than 1600: a quicker upload, the same clarity.
 */
export const uploadEdge = (purpose: string) => (purpose === "item" ? 1600 : 2048);

export interface PhotoRef {
  id: string;
  width: number;
  height: number;
  color: string;
}

const PATTERN = /^(m_[a-f0-9]{16})\.(\d{1,5})x(\d{1,5})\.([a-f0-9]{6})$/;

export function formatRef(ref: PhotoRef) {
  return `${ref.id}.${ref.width}x${ref.height}.${ref.color.replace(/^#/, "")}`;
}

export function parseRef(value: string | null | undefined): PhotoRef | null {
  const match = PATTERN.exec(value ?? "");
  if (!match) return null;
  return { id: match[1], width: Number(match[2]), height: Number(match[3]), color: `#${match[4]}` };
}

export const mediaIdOf = (value: string) => /^(m_[a-f0-9]{16})\./.exec(value)?.[1] ?? null;

/**
 * The sizes made for a photo of this width: every standard width it reaches, and its own width when
 * that sits well between two of them (a 1200 px wide photo keeps 1200, not just 960), or its own if smaller.
 */
export function widthsFor(width: number): number[] {
  const list: number[] = WIDTHS.filter((w) => w <= width);
  if (!list.length) return [Math.max(1, width)];
  const top = list[list.length - 1];
  if (width < WIDTHS[WIDTHS.length - 1] && width > top * 1.1) list.push(width);
  return list;
}

/** The sizes of a photo stored before the 960 and own-width sizes (shown if a new size is missing). */
export function oldWidthsFor(width: number): number[] {
  const list = OLD_WIDTHS.filter((w) => w <= width);
  return list.length ? list : [Math.max(1, width)];
}

export function mediaBase() {
  return (process.env.NEXT_PUBLIC_MEDIA_BASE || "/api/v2/media/file/public").replace(/\/$/, "");
}

/** Each size is stored as AVIF (smallest, newer browsers) and WebP (everything else, the phone app). */
export function photoUrl(ref: PhotoRef, width: number, base = mediaBase(), format: "webp" | "avif" = "webp") {
  return `${base}/i/${ref.id}/${width}.${format}`;
}
