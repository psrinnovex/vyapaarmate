"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "@/ui/link";
import { cardPhotos, placeLine, waysOf } from "@/features/shop-card";
import type { Shop } from "@/features/sync/model";
import { Flash } from "@/features/sync/react";
import { Icon, Photo } from "@/ui/vm";
import { kindWord } from "./data";

/** The shop's logo in a rounded square, or its first letter until it has one. */
export function ShopFace({ shop, size }: { shop: Pick<Shop, "logo" | "name">; size: number }) {
  const r = Math.round(size / 4);
  return shop.logo ? (
    <Photo value={shop.logo} alt="" ratio="1 / 1" sizes={`${size}px`} style={{ width: size, flexShrink: 0, borderRadius: r, border: "1px solid #dfe3dc" }} />
  ) : (
    <span aria-hidden style={{ width: size, height: size, flexShrink: 0, borderRadius: r, display: "grid", placeItems: "center", background: "#e7f8e5", color: "#06702a", fontFamily: "var(--font-anek)", fontSize: Math.round(size / 2), fontWeight: 600, lineHeight: 1 }}>
      {shop.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Photos to swipe through one at a time, with dots for where you are; on a computer, arrows step
 * through them. With `href` each photo links there and is hidden from screen readers (the card's
 * own link carries the words); otherwise each photo is described by `alt`.
 */
export function PhotoStrip({
  photos,
  ratio,
  sizes,
  name,
  href,
  alt,
  priority = false,
  inset = 8,
  style,
  children,
}: {
  photos: string[];
  ratio: string;
  sizes: string;
  name: string;
  href?: string;
  alt?: (i: number) => string;
  priority?: boolean;
  inset?: number;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const step = (by: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: (page + by) * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className="shop-card-photos" style={{ position: "relative", aspectRatio: ratio, background: "#f2f4f0", overflow: "hidden", ...style }}>
      <div
        ref={strip}
        className="shop-card-strip"
        onScroll={(e) => {
          const el = e.currentTarget;
          const at = Math.min(photos.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
          if (at !== page) setPage(at);
        }}
      >
        {photos.map((id, i) => {
          const photo = <Photo value={id} alt={href ? "" : (alt?.(i) ?? "")} ratio={ratio} sizes={sizes} priority={priority && i === 0} style={{ width: "100%", height: "100%" }} />;
          return href ? (
            <Link key={id} href={href} tabIndex={-1} aria-hidden style={{ flex: "0 0 100%", scrollSnapAlign: "start", display: "block", height: "100%" }} transitionTypes={["nav-forward"]}>
              {photo}
            </Link>
          ) : (
            <div key={id} style={{ flex: "0 0 100%", scrollSnapAlign: "start", height: "100%" }}>
              {photo}
            </div>
          );
        })}
      </div>
      {children}
      {photos.length > 1 ? (
        <>
          <span aria-hidden style={{ position: "absolute", right: inset, bottom: inset, display: "flex", gap: 4, padding: "4px 6px", borderRadius: 999, background: "rgb(0 0 0 / .5)", pointerEvents: "none" }}>
            {photos.map((id, i) => (
              <span key={id} style={{ width: 5, height: 5, borderRadius: 3, background: i === page ? "#fff" : "rgb(255 255 255 / .5)" }} />
            ))}
          </span>
          {page > 0 && (
            <button type="button" className="shop-card-step" style={{ left: 8 }} aria-label={`Previous photo of ${name}`} onClick={() => step(-1)}>
              <Icon name="back" size={16} />
            </button>
          )}
          {page < photos.length - 1 && (
            <button type="button" className="shop-card-step" style={{ right: 8 }} aria-label={`Next photo of ${name}`} onClick={() => step(1)}>
              <Icon name="back" size={16} style={{ transform: "rotate(180deg)" }} />
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}

/**
 * A shop in Find a shop, as many to a row as the width allows: its photos to swipe through with the logo on them, then its name
 * in English and in its own script, what it is, how far, whether it is open and how to order. On a
 * computer, arrows step through the photos. A shop without photos yet shows its logo, or its first letter.
 */
export function ShopPhotoCard({ shop, km, line, href, first = false, corner }: { shop: Shop; km: number | null; line: { ok: boolean; text: string }; href: string; first?: boolean; /** Over the photos' top right: a heart to unsave, say. */ corner?: ReactNode }) {
  const photos = cardPhotos(shop);
  const place = placeLine(shop, km, kindWord[shop.kind]);
  const ways = waysOf(shop);

  return (
    <article className="card shop-card" style={{ overflow: "hidden" }}>
      <div style={{ position: "relative" }}>
        {photos.length ? (
          <PhotoStrip photos={photos} ratio="4 / 3" sizes="(max-width: 359px) 100vw, (max-width: 560px) 50vw, 180px" name={shop.name} href={href} priority={first}>
            {shop.logo ? (
              <span aria-hidden style={{ position: "absolute", left: 8, bottom: 8, padding: 2, borderRadius: 8, background: "#fff", pointerEvents: "none" }}>
                <Photo value={shop.logo} alt="" ratio="1 / 1" sizes="28px" style={{ width: 28, borderRadius: 6 }} />
              </span>
            ) : null}
          </PhotoStrip>
        ) : (
          <Link href={href} tabIndex={-1} aria-hidden style={{ display: "grid", placeItems: "center", aspectRatio: "4 / 3", background: "#f2f4f0", textDecoration: "none" }} transitionTypes={["nav-forward"]}>
            <ShopFace shop={shop} size={56} />
          </Link>
        )}
        {corner ? <div style={{ position: "absolute", top: 8, right: 8 }}>{corner}</div> : null}
      </div>

      <Link className="shop-card-body" href={href} transitionTypes={["nav-forward"]}>
        <b style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: "#000", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{shop.name}</b>
        {shop.local ? (
          <span className="shop-card-local" lang={shop.script}>
            {shop.local}
          </span>
        ) : null}
        <span className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {place}
        </span>
        <Flash id={shop.id}>
          <span className={`shop-card-status${line.ok ? " leaf" : ""}`} style={{ color: line.ok ? undefined : "#c21f1f" }}>
            {line.text}
          </span>
        </Flash>
        {ways.length ? (
          <span className="muted shop-card-ways">{ways.join(", ")}</span>
        ) : null}
      </Link>
    </article>
  );
}
