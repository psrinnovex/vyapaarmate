/**
 * A photo as rows store it: "m_<id>.<width>x<height>.<colour>", for example
 * "m_3f9a0c2b7d1e4a5f.1280x853.8a6b4c". Enough to lay the photo out at its shape, paint its
 * average colour at once, and pick the right size, with no extra request. Business documents are
 * "m_<id>.doc" and are only opened through short signed links.
 */

export const WIDTHS = [160, 320, 640, 1280] as const;
export const BLUR = 16;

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

/** The sizes made for a photo of this width: every standard width it reaches, or its own if smaller. */
export function widthsFor(width: number): number[] {
  const list: number[] = WIDTHS.filter((w) => w <= width);
  return list.length ? list : [Math.max(1, width)];
}

export function mediaBase() {
  return (process.env.NEXT_PUBLIC_MEDIA_BASE || "/api/v2/media/file/public").replace(/\/$/, "");
}

export function photoUrl(ref: PhotoRef, width: number, base = mediaBase()) {
  return `${base}/i/${ref.id}/${width}.webp`;
}
