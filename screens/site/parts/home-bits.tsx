"use client";

import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createContext, Fragment, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Seg } from "@/ui/vm";

/* ---------------------------------------------------------------------------------------------
   The street of shops: on wide screens the page scroll walks the row along; on phones, swipe.
   --------------------------------------------------------------------------------------------- */
export function StreetWalk({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = row.current;
    if (!el || reduce) return;
    const wide = matchMedia("(min-width: 900px)");
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!wide.matches) return;
        const box = el.getBoundingClientRect();
        const travel = window.innerHeight + box.height;
        const p = Math.min(1, Math.max(0, (window.innerHeight - box.top) / travel));
        el.scrollLeft = (el.scrollWidth - el.clientWidth) * Math.min(1, Math.max(0, (p - 0.25) / 0.5));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduce]);
  return (
    <div ref={row} className="s-street s-scroller" role="list" aria-label="Kinds of shop">
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------
   Monthly or yearly billing, shared by every price inside a <Billing>.
   --------------------------------------------------------------------------------------------- */
const BillingContext = createContext<{ yearly: boolean; setYearly: (y: boolean) => void }>({ yearly: false, setYearly: () => undefined });

export function Billing({ children }: { children: ReactNode }) {
  const [yearly, setYearly] = useState(false);
  return <BillingContext.Provider value={{ yearly, setYearly }}>{children}</BillingContext.Provider>;
}

export function BillingSeg() {
  const { yearly, setYearly } = useContext(BillingContext);
  return (
    <Seg
      label="Billing"
      index={yearly ? 1 : 0}
      onChange={(i) => setYearly(i === 1)}
      style={{ display: "inline-flex", padding: 4, background: "#f2f4f0", borderRadius: 10 }}
      onStyle={{ padding: "10px 18px", borderRadius: 7, background: "#fff", fontWeight: 700, textDecoration: "none" }}
      offStyle={{ padding: "10px 18px", color: "#5b6259", fontWeight: 600, textDecoration: "none", background: "transparent" }}
      items={[<Fragment key={0}>Monthly</Fragment>, <Fragment key={1}>Yearly, 2 months free</Fragment>]}
    />
  );
}

/** A rupee amount that counts up when first seen and counts to the new value when billing changes. */
export function Price({ monthly, yearly: perYear }: { monthly: number; yearly: number }) {
  const { yearly } = useContext(BillingContext);
  const to = yearly ? perYear : monthly;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);
  const shown = useRef(to);
  const target = useRef(to);
  const seen = useRef(false);
  const run = useRef<{ stop: () => void } | null>(null);
  const tween = (from: number, duration: number) => {
    run.current?.stop();
    run.current = animate(from, target.current, { duration, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => setValue((shown.current = Math.round(v))) });
  };
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    shown.current = 0;
    setValue(0);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        seen.current = true;
        tween(0, 0.9);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      run.current?.stop();
    };
    // Runs once: the first arrival.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    target.current = to;
    if (!reduce && seen.current) tween(shown.current, 0.6);
  }, [to, reduce]);
  return (
    <span ref={ref} aria-live="polite">
      ₹{(reduce ? to : value).toLocaleString("en-IN")}
    </span>
  );
}

/** Words that differ between monthly and yearly billing ("a month, ₹234.82 with GST"). */
export function Per({ monthly, yearly: perYear }: { monthly: ReactNode; yearly: ReactNode }) {
  const { yearly } = useContext(BillingContext);
  return <>{yearly ? perYear : monthly}</>;
}

/* ---------------------------------------------------------------------------------------------
   Questions: an accordion. Enter or Space opens; arrow keys, Home and End move between questions.
   --------------------------------------------------------------------------------------------- */
export function Questions({ items }: { items: { q: string; a: ReactNode }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const base = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (to: number) => buttons.current[(to + items.length) % items.length]?.focus();
  return (
    <div style={{ flex: "999 1 560px", minWidth: 0, borderTop: "2px solid #000" }}>
      {items.map((item, i) => {
        const expanded = open === i;
        return (
          <div key={item.q} style={{ borderBottom: "1px solid #dfe3dc" }}>
            <h3 style={{ margin: 0 }}>
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                id={`${base}-q${i}`}
                className="d s-qa-q"
                aria-expanded={expanded}
                aria-controls={`${base}-a${i}`}
                onClick={() => setOpen(expanded ? null : i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") move(i + 1);
                  else if (e.key === "ArrowUp") move(i - 1);
                  else if (e.key === "Home") move(0);
                  else if (e.key === "End") move(items.length - 1);
                  else return;
                  e.preventDefault();
                }}
              >
                {item.q}
                <span className="s-qa-sign" aria-hidden>
                  +
                </span>
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {expanded && (
                <motion.div
                  key="a"
                  id={`${base}-a${i}`}
                  role="region"
                  aria-labelledby={`${base}-q${i}`}
                  className="s-qa-a"
                  initial={reduce ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
                >
                  <div>{item.a}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
