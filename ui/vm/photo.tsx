"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { BLUR, parseRef, photoUrl, widthsFor } from "@/features/media/ref";

/**
 * A stored photo: laid out at its own shape (or `ratio`), painted in its average colour and a
 * blurred 16 px copy at once, then the right size fades in. Picks among the WebP sizes with
 * srcset, so a phone downloads a small one. Plain URLs (the demo's on-device photos) show as is.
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
  const widths = widthsFor(ref!.width);
  return (
    <span className={className} style={frame}>
      <span aria-hidden style={{ position: "absolute", inset: -8, backgroundImage: `url(${photoUrl(ref!, BLUR)})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(10px)", opacity: loaded === value ? 0 : 1, transition: "opacity 220ms ease" }} />
      <img
        src={photoUrl(ref!, widths[Math.min(1, widths.length - 1)])}
        srcSet={widths.map((w) => `${photoUrl(ref!, w)} ${w}w`).join(", ")}
        sizes={sizes}
        alt={alt}
        width={ref!.width}
        height={ref!.height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
        onLoad={() => setLoaded(value ?? null)}
        style={img}
      />
    </span>
  );
}
