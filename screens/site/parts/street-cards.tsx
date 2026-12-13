"use client";

import Link from "@/ui/link";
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
  /** Picture: the main clay figure and two small ones beside it on the counter. */
  art: [string, string, string];
  /** The back wall's colour. */
  tint: string;
  /** The awning and counter colour. */
  accent: string;
  /** The name as it is painted on the shop, and its script. */
  local: string;
  lang: "te" | "kn" | "hi";
  /** What the shop's VyapaarMate shows right now (a line on the front). */
  status: string;
}

/** The kinds of shop on the home page. */
export const STREET: StreetKind[] = [
  { kind: "tiffin-centre", name: "Tiffin centre", local: "టిఫిన్ సెంటర్", lang: "te", status: "Open, 4 orders in the queue", art: ["steaming_bowl", "hot_beverage", "flatbread"], tint: "#fff1d9", accent: "#e8930c", text: "Rush-hour orders queue in arrival order; sold-out dishes leave the menu by themselves; regulars hear on WhatsApp when breakfast is ready." },
  { kind: "salon", name: "Salon", local: "ಸಲೂನ್", lang: "kn", status: "Next free slot 4:30 pm", art: ["barber_pole", "scissors", "nail_polish"], tint: "#f6ebf8", accent: "#a24db8", text: "Customers book a slot and a stylist; the front desk sees the day; regulars get a reminder the evening before." },
  { kind: "clinic", name: "Clinic", local: "क्लिनिक", lang: "hi", status: "Token 12 now, 5 waiting", art: ["stethoscope", "hospital", "pill"], tint: "#e8f3fd", accent: "#2f7fd0", text: "Book a consultation or join today's token queue; patients see their turn coming live; fees by UPI; no medical records kept." },
  { kind: "kirana", name: "Kirana store", local: "కిరాణా స్టోర్", lang: "te", status: "2 lists being packed", art: ["shopping_cart", "basket", "leafy_green"], tint: "#eaf7ec", accent: "#2a9d48", text: "Customers send their list; you pack it and mark it ready for pickup; each UPI payment is matched to its order." },
  { kind: "bakery", name: "Bakery", local: "ಬೇಕರಿ", lang: "kn", status: "Cake ready at 6 pm", art: ["birthday_cake", "bread", "shortcake"], tint: "#fdeef0", accent: "#d9506f", text: "Puffs for now and cakes for a date; today's batch leaves the menu at zero; customers hear when the cake is ready." },
  { kind: "cloud-kitchen", name: "Cloud kitchen", local: "क्लाउड किचन", lang: "hi", status: "3 tickets on the tablet", art: ["takeout_box", "pot_of_food", "curry_rice"], tint: "#fff6d6", accent: "#d69a00", text: "Your own link and your own customers; tickets on the kitchen tablet; customers hear when the food is on its way." }
];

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
    <div ref={card} role="listitem" className={`flip${open ? " open" : ""}${hinted ? " hinted" : ""}`} style={{ ["--tint" as string]: s.tint, ["--accent" as string]: s.accent }}>
      <div className="flip-inner">
        <button type="button" className="flip-face flip-front" aria-expanded={open} aria-label={`${s.name}: see what it does`} onClick={onOpen} tabIndex={open ? -1 : 0}>
          {/* A small shopfront: awning, lit back wall, and a counter the things stand on. */}
          <span className="sf-awning" aria-hidden />
          <span className="sf-status">
            <span className="sf-dot" aria-hidden />
            {s.status}
          </span>
          <span className="sf-scene" aria-hidden>
            <span className="sf-item i2">
              <img src={`/clay/${s.art[1]}.png`} alt="" width={76} height={76} loading="lazy" />
            </span>
            <span className="sf-item i1">
              <img src={`/clay/${s.art[0]}.png`} alt="" width={156} height={156} loading="lazy" />
            </span>
            <span className="sf-item i3">
              <img src={`/clay/${s.art[2]}.png`} alt="" width={64} height={64} loading="lazy" />
            </span>
          </span>
          <span className="sf-counter">
            <span className="sf-name" translate="no">
              <span className="sf-local" lang={s.lang}>
                {s.local}
              </span>
              <span className="sf-en">{s.name}</span>
            </span>
            <span className="flip-i" aria-hidden>
              i
            </span>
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
