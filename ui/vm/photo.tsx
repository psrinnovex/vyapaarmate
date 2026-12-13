"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { BLUR, oldWidthsFor, parseRef, photoUrl, widthsFor } from "@/features/media/ref";

/**
 * A stored photo: laid out at its own shape (or `ratio`), painted in its average colour and a
 * blurred 16 px copy at once, then the right size fades in. Picks among the sizes with srcset, as
 * AVIF where the browser reads it and WebP otherwise, so a phone downloads a small file. A photo
 * stored before the AVIF and 960 px sizes falls back to its WebP sizes. Plain URLs (the demo's
 * on-device photos) show as is.
 */
export function Photo({
  value,
  alt,
  sizes = "100vw",
  ratio,
  fit = "cover",
  priority = false,
  className,
  style,
  fallback = null
}: {
  value: string | null | undefined;
  alt: string;
  sizes?: string;
  ratio?: string;
  fit?: "cover" | "contain";
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
  fallback?: ReactNode;
}) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [old, setOld] = useState<string | null>(null);
  const ref = parseRef(value);
  const plain = !ref && value && /^(data:image\/|blob:|https?:\/\/|\/)/.test(value) ? value : null;
  if (!ref && !plain) return <>{fallback}</>;
  const frame: CSSProperties = { position: "relative", display: "block", overflow: "hidden", aspectRatio: ratio ?? (ref ? `${ref.width} / ${ref.height}` : undefined), background: ref?.color ?? "#eef0ec", ...style };
  const img: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, opacity: loaded === value ? 1 : 0, transition: "opacity 220ms ease" };
  if (plain) {
    return (
      <span className={className} style={frame}>
        <img src={plain} alt={alt} style={{ ...img, opacity: 1 }} />
      </span>
    );
  }
  const legacy = old === value;
  const widths = legacy ? oldWidthsFor(ref!.width) : widthsFor(ref!.width);
  const set = (format: "webp" | "avif") => widths.map((w) => `${photoUrl(ref!, w, undefined, format)} ${w}w`).join(", ");
  return (
    <span className={className} style={frame}>
      <span aria-hidden style={{ position: "absolute", inset: -8, backgroundImage: `url(${photoUrl(ref!, BLUR)})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(10px)", opacity: loaded === value ? 0 : 1, transition: "opacity 220ms ease" }} />
      <picture>
        {!legacy && <source type="image/avif" srcSet={set("avif")} sizes={sizes} />}
        <img
          src={photoUrl(ref!, widths[Math.min(1, widths.length - 1)])}
          srcSet={set("webp")}
          sizes={sizes}
          alt={alt}
          width={ref!.width}
          height={ref!.height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onLoad={() => setLoaded(value ?? null)}
          onError={() => !legacy && setOld(value ?? null)}
          style={img}
        />
      </picture>
    </span>
  );
}

/**
 * A shop's logo as a rounded square, set beside its name. With `cover` it falls back to the
 * shop's front photo; with `monogram`, to the first letter on a black signboard square, so a
 * header keeps its shape before the owner adds a picture.
 */
export function ShopLogo({
  shop,
  size = 44,
  cover = false,
  monogram = false,
  style
}: {
  shop: { name?: string; logo?: string | null; cover?: string | null } | null | undefined;
  size?: number;
  cover?: boolean;
  monogram?: boolean;
  style?: CSSProperties;
}) {
  const value = shop?.logo || (cover ? shop?.cover : null) || null;
  const box: CSSProperties = { width: size, height: size, borderRadius: Math.max(6, Math.round(size * 0.22)), flexShrink: 0, ...style };
  const letter = (shop?.name ?? "").trim().charAt(0).toUpperCase();
  const fallback =
    monogram && letter ? (
      <span
        aria-hidden
        style={{
          ...box,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#000",
          color: "#1ec926",
          fontFamily: "var(--font-anek), Anek, Arial, sans-serif",
          fontWeight: 700,
          fontSize: Math.round(size * 0.5),
          lineHeight: 1
        }}
      >
        {letter}
      </span>
    ) : null;
  return <Photo value={value} alt="" ratio="1 / 1" sizes={`${size}px`} style={{ ...box, border: "1px solid #dfe3dc" }} fallback={fallback} />;
}

/**
 * A shop's logo with its name beside it in plain black text: the local-script name on top when
 * there is one, then the English name. Where a logo stands, the name is not set on a second black
 * board next to it; shops without a logo keep their signboard (ShopBoard).
 */
export function ShopMark({
  shop,
  size = 15,
  logo,
  cover = false,
  monogram = false,
  oneLine = false,
  sub,
  style
}: {
  shop: { name?: string; local?: string | null; script?: string | null; logo?: string | null; cover?: string | null } | null | undefined;
  /** Font size of the name in px. */
  size?: number;
  /** Logo size in px; by default it matches the height of the name. */
  logo?: number;
  cover?: boolean;
  monogram?: boolean;
  /** Only the English name, cut with an ellipsis (top bars). */
  oneLine?: boolean;
  /** A muted line under the name (kind, area). */
  sub?: string | null;
  style?: CSSProperties;
}) {
  const local = !oneLine && shop?.local ? shop.local : null;
  const lines = (local ? 2 : 1) + (sub ? 1 : 0);
  const logoSize = logo ?? Math.round(lines === 1 ? size * 2.2 : lines === 2 ? size * 2.7 : size * 3.2);
  return (
    <span className="mark" style={{ gap: logoSize >= 48 ? 12 : 10, visibility: shop ? undefined : "hidden", ...style }}>
      <ShopLogo shop={shop} size={logoSize} cover={cover} monogram={monogram} />
      <span className="mark-name" translate="no">
        {local && (
          <span className="loc" lang={shop?.script ?? undefined} style={{ fontSize: size }}>
            {local}
          </span>
        )}
        <span className={`en${oneLine ? " one" : ""}`} style={{ fontSize: local ? Math.max(12, size - 1) : size }}>
          {shop?.name || "Your business"}
        </span>
        {sub && (
          <span className="mark-sub" style={{ fontSize: Math.max(12, size - 3) }}>
            {sub}
          </span>
        )}
      </span>
    </span>
  );
}
