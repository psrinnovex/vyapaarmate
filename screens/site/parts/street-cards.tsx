"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * A kind of shop as a picture card that turns over. The front is the picture; the i button (or a
 * tap anywhere on the card) turns it to show what VyapaarMate does for that shop, with a link to
 * its page. One card is open at a time; Escape or the back button turns it back. With reduced
 * motion the sides cross-fade instead of turning.
 */

export interface StreetKind {
  kind: string;
  name: string;
  text: string;
  /** Picture: the main clay figure and two small ones around it. */
  art: [string, string, string];
  /** The card's background tint. */
  tint: string;
}

export function StreetCard({ s, open, onOpen, onClose }: { s: StreetKind; open: boolean; onOpen: () => void; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [hinted, setHinted] = useState(false);
  // The i button glows twice when the card first comes into view, so people know it opens.
  useEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHinted(true);
          io.disconnect();
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  return (
    <div ref={card} role="listitem" className={`flip${open ? " open" : ""}${hinted ? " hinted" : ""}`} style={{ ["--tint" as string]: s.tint }}>
      <div className="flip-inner">
        <button type="button" className="flip-face flip-front" aria-expanded={open} aria-label={`${s.name}: see what it does`} onClick={onOpen} tabIndex={open ? -1 : 0}>
          <span className="flip-art" aria-hidden>
            <img className="a1" src={`/clay/${s.art[0]}.png`} alt="" width={176} height={176} loading="lazy" />
            <img className="a2" src={`/clay/${s.art[1]}.png`} alt="" width={84} height={84} loading="lazy" />
            <img className="a3" src={`/clay/${s.art[2]}.png`} alt="" width={72} height={72} loading="lazy" />
          </span>
          <span className="flip-i" aria-hidden>
            i
          </span>
        </button>
        <div className="flip-face flip-back" aria-hidden={!open} inert={!open}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img src={`/clay/${s.art[0]}.png`} alt="" width={48} height={48} style={{ width: 48, height: 48 }} />
            <p className="d" style={{ fontSize: 26, flex: 1 }}>
              {s.name}
            </p>
            <button type="button" className="flip-close" aria-label="Turn the card back" onClick={onClose}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <p style={{ fontSize: 17, lineHeight: 1.5, marginTop: 14, flex: 1 }}>{s.text}</p>
          <Link className="btn signal" href={`/for/${s.kind}`} transitionTypes={["nav-forward"]} style={{ width: "100%" }}>
            See how it works
          </Link>
        </div>
      </div>
    </div>
  );
}

/** The row of cards; keeps one open at a time. */
export function StreetCards({ kinds }: { kinds: StreetKind[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      {kinds.map((s) => (
        <StreetCard key={s.kind} s={s} open={open === s.kind} onOpen={() => setOpen(s.kind)} onClose={() => setOpen(null)} />
      ))}
    </>
  );
}
