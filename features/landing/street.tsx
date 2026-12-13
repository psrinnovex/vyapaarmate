"use client";

import Link from "@/ui/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Signboard } from "@/ui/brand";

const shops = [
  {
    kind: "Tiffin centre",
    name: "Sri Sai Tiffins",
    local: "శ్రీ సాయి టిఫిన్స్",
    script: "te" as const,
    slug: "sri-sai-tiffins",
    points: ["Morning rush orders queue in the order they came", "Sold-out dishes leave the menu by themselves", "Regulars get a WhatsApp when breakfast is ready"]
  },
  {
    kind: "Salon",
    name: "Glow Salon",
    local: "ಗ್ಲೋ ಸಲೂನ್",
    script: "kn" as const,
    slug: "glow-salon",
    points: ["Customers book a slot from your link", "Bookings show on the chair-side phone at once", "See who has not been back in six weeks"]
  },
  {
    kind: "Kirana store",
    name: "Annapurna Kirana",
    local: "अन्नपूर्णा किराना",
    script: "hi" as const,
    slug: "annapurna-kirana",
    points: ["Customers send their list, you pack and mark it ready", "Pickup or delivery, with your own delivery fee", "Each UPI payment matched to its order"]
  },
  {
    kind: "Bakery",
    name: "Fresh Bakes",
    local: "ಫ್ರೆಶ್ ಬೇಕ್ಸ್",
    script: "kn" as const,
    slug: "fresh-bakes",
    points: ["Count puffs and cakes; they hide at zero", "Veg, egg and non-veg marks on every item", "Offer codes for your regulars"]
  },
  {
    kind: "Clinic",
    name: "Care Clinic",
    local: "కేర్ క్లినిక్",
    script: "te" as const,
    slug: "care-clinic",
    points: ["Patients book consultation slots instead of waiting", "Fees collected by UPI before the visit", "Only bookings and payments are kept, no medical records"]
  },
  {
    kind: "Cloud kitchen",
    name: "Spice Box",
    local: "స్పైస్ బాక్స్",
    script: "te" as const,
    slug: "spice-box",
    points: ["Your own ordering link next to the apps you use", "A fixed monthly plan and a flat fee per online order, no percentage", "Delivery updates on WhatsApp"]
  }
];

/** Shops along a street. On wide screens the page's scroll walks you down the street. */
export function Street() {
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const [distance, setDistance] = useState(0);
  const [walk, setWalk] = useState(false);
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -distance]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const measure = () => {
      const on = media.matches && !reduce;
      setWalk(on);
      if (track.current) setDistance(Math.max(0, track.current.scrollWidth - window.innerWidth + 48));
    };
    measure();
    media.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    return () => {
      media.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
    };
  }, [reduce]);

  return (
    <section id="shops" aria-labelledby="shops-title" className="border-t border-rule">
      <div ref={wrap} style={walk ? { height: `calc(100vh + ${distance}px)` } : undefined} className="relative">
        <div className={walk ? "sticky top-0 flex h-screen flex-col justify-center overflow-hidden" : ""}>
          <div className="mx-auto w-full max-w-[1240px] px-4 pt-20 sm:px-6 lg:pt-0">
            <h2 id="shops-title" className="max-w-3xl font-display text-[clamp(2.5rem,7vw,4.75rem)] font-[780] leading-[0.98] [font-stretch:100%] md:[font-stretch:108%]">
              Made for the shops on your street
            </h2>
            <p className="mt-5 max-w-xl text-[18px] text-smoke">The same counter, set up for how each kind of shop works. Open any of them to see its sample page.</p>
          </div>
          <motion.ol
            ref={track}
            style={walk ? { x } : undefined}
            className="scrollbar-none mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-16 sm:px-6 lg:snap-none lg:overflow-visible lg:pb-0 lg:pl-[max(24px,calc((100vw-1240px)/2+24px))]"
          >
            {shops.map((shop) => (
              <li key={shop.slug} className="w-[300px] shrink-0 snap-start sm:w-[340px]">
                <Link href={`/b/${shop.slug}`} className="group block rounded-card">
                  <div className="flex h-[118px] items-end">
                    <Signboard name={shop.name} local={shop.local} script={shop.script} size="md" className="transition-transform duration-300 ease-out group-hover:-translate-y-1" />
                  </div>
                  <div className="mt-5 rounded-card border border-rule bg-paper p-5 transition-colors duration-200 group-hover:border-ink">
                    <p className="font-display text-[24px] font-bold [font-stretch:106%]">{shop.kind}</p>
                    <ul className="mt-3 grid gap-2.5">
                      {shop.points.map((point) => (
                        <li key={point} className="flex gap-2.5 text-[16px] leading-snug">
                          <span className="mt-2 size-2 shrink-0 rounded-[2px] bg-signal" aria-hidden />
                          {point}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-5 text-[15px] font-semibold underline decoration-2 underline-offset-4">See the sample page</p>
                  </div>
                  <div className="mx-3 h-2 rounded-b-[8px] bg-counter" aria-hidden />
                </Link>
              </li>
            ))}
          </motion.ol>
        </div>
      </div>
    </section>
  );
}
