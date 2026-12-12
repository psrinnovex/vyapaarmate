"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Icon } from "@/ui/vm";
import { useLang } from "@/features/i18n/store";

export interface LegalSection {
  /** The anchor (#s0); links to /privacy#s4 open that section. */
  id: string;
  title: string;
  body: ReactNode;
}

const EASE = [0.2, 0.8, 0.2, 1] as const;
const WIDE = "(min-width: 1024px)";
const two = (n: number) => String(n).padStart(2, "0");

/**
 * A legal page (privacy, terms, seller agreement, refunds, accessibility).
 *
 * Phones and tablets: a picker stays under the header and opens a list of the sections; the chosen
 * section is the one shown, sliding in from the side it comes from, with the previous and next
 * ones at its end. Large screens: every section in one column with a guide beside it that follows
 * the reading, marks the section in view and shows how much is read. Printing shows everything.
 * Every section is in the page's HTML, so search engines and find-in-page see all of it.
 */
export function LegalPage({ head, sections, foot }: { head: ReactNode; sections: LegalSection[]; foot?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [ready, setReady] = useState(false);
  const [wide, setWide] = useState(false);
  const [progress, setProgress] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const lang = useLang();
  const n = sections.length;

  // Open the section the address names (#s4), and follow in-page links to other sections.
  useEffect(() => {
    const fromHash = () => {
      const i = sections.findIndex((s) => `#${s.id}` === window.location.hash);
      if (i >= 0) setActive(i);
      return i;
    };
    const i = fromHash();
    const media = window.matchMedia(WIDE);
    setWide(media.matches);
    setReady(true);
    if (i >= 0 && media.matches) requestAnimationFrame(() => document.getElementById(sections[i].id)?.scrollIntoView());
    const onMedia = () => setWide(media.matches);
    media.addEventListener("change", onMedia);
    window.addEventListener("hashchange", fromHash);
    return () => {
      media.removeEventListener("change", onMedia);
      window.removeEventListener("hashchange", fromHash);
    };
  }, [sections]);

  // Large screens: the guide follows the section in view and the share of the page read.
  useEffect(() => {
    if (!wide || !body.current) return;
    const els = sections.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) (e.target as HTMLElement).dataset.seen = "true";
      },
      { threshold: 0.08 }
    );
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = window.innerHeight * 0.32;
      let current = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= line) current = i;
      });
      // At the very end the last sections can't reach the line: the end counts as the last one.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = els.length - 1;
      setActive(current);
      const r = body.current!.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      setProgress(Math.min(1, Math.max(0, total > 0 ? -r.top / total + 0.02 : 1)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    els.forEach((el) => seen.observe(el));
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [wide, sections]);

  const choose = useCallback(
    (i: number) => {
      if (i < 0 || i >= n) return;
      const id = sections[i].id;
      window.history.replaceState(null, "", `#${id}`);
      if (wide) {
        document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        return;
      }
      setDir(i >= active ? "next" : "prev");
      setActive(i);
      // Bring the new section's start under the picker if the reader had scrolled past it.
      requestAnimationFrame(() => {
        const top = body.current?.getBoundingClientRect().top ?? 0;
        const under = pick.current?.getBoundingClientRect().bottom ?? 0;
        if (top < under + 8) window.scrollBy({ top: top - under - 8, behavior: reduce ? "auto" : "smooth" });
      });
    },
    [active, n, reduce, sections, wide]
  );

  return (
    <div className="s-legal" data-ready={ready || undefined} data-dir={dir}>
      <aside className="s-legal-rail" aria-label="On this page">
        <div className="s-legal-rail-card">
          <p className="s-legal-rail-head">
            <span>On this page</span>
            <span className="num">{Math.round(progress * 100)}% read</span>
          </p>
          <span className="s-legal-meter" aria-hidden>
            <i style={{ transform: `scaleX(${progress})` }} />
          </span>
          <ol>
            {sections.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={i === active ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    choose(i);
                  }}
                >
                  {i === active && <motion.span layoutId="legal-on" className="s-legal-on" transition={{ duration: reduce ? 0 : 0.32, ease: EASE }} />}
                  <span className="n">{two(i + 1)}</span>
                  <span className="t">{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
          <button type="button" className="btn out sm s-legal-print" onClick={() => window.print()}>
            <Icon name="print" size={18} />
            Print or save as PDF
          </button>
        </div>
      </aside>

      <article className="s-legal-doc">
        <header className="s-legal-head">
          {head}
          {lang !== "en" && (
            <p className="s-legal-lang" role="note">
              This page is translated for easy reading. The English version is the one that applies
            </p>
          )}
        </header>
        <Picker sections={sections} active={active} choose={choose} pickRef={pick} />
        <div className="s-legal-body" ref={body}>
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="s-legal-sec" data-on={i === active || undefined} aria-labelledby={`${s.id}-t`}>
              <p className="s-legal-num" aria-hidden>
                {two(i + 1)}
              </p>
              <h2 id={`${s.id}-t`} className="d">
                {s.title}
              </h2>
              <div className="s-legal-text">{s.body}</div>
              <nav className="s-legal-step" aria-label="More sections">
                {i > 0 ? (
                  <button type="button" className="s-legal-step-btn prev" onClick={() => choose(i - 1)}>
                    <span className="k">
                      <Icon name="back" size={16} />
                      Previous
                    </span>
                    <span className="t">{sections[i - 1].title}</span>
                  </button>
                ) : (
                  <span />
                )}
                {i < n - 1 && (
                  <button type="button" className="s-legal-step-btn next" onClick={() => choose(i + 1)}>
                    <span className="k">
                      Next
                      <Icon name="back" size={16} style={{ transform: "rotate(180deg)" }} />
                    </span>
                    <span className="t">{sections[i + 1].title}</span>
                  </button>
                )}
              </nav>
            </section>
          ))}
        </div>
        {foot}
      </article>
    </div>
  );
}

/** Phones and tablets: the section picker under the header. */
function Picker({ sections, active, choose, pickRef }: { sections: LegalSection[]; active: number; choose: (i: number) => void; pickRef: RefObject<HTMLDivElement | null> }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const reduce = useReducedMotion();
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const toggle = useRef<HTMLButtonElement>(null);
  const n = sections.length;

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => items.current[active]?.focus({ preventScroll: true }));
    const onDown = (e: PointerEvent) => {
      if (!pickRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, active, pickRef]);

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = items.current.findIndex((b) => b === document.activeElement);
    const go = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (go === null) return;
    e.preventDefault();
    items.current[(go + n) % n]?.focus();
  };

  return (
    <div className="s-legal-pick" ref={pickRef} data-open={open || undefined}>
      <button ref={toggle} type="button" className="s-legal-pick-btn" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
        <span className="s-legal-pick-text">
          <span className="s-legal-pick-meta">
            Section {active + 1} of {n}
          </span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={sections[active].id}
              className="s-legal-pick-title"
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE }}
            >
              {sections[active].title}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="s-legal-chev" aria-hidden>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
        <span className="s-legal-pick-bar" aria-hidden>
          <i style={{ transform: `scaleX(${(active + 1) / n})` }} />
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="shade"
              className="s-legal-shade"
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              key="menu"
              id={listId}
              className="s-legal-menu"
              role="menu"
              aria-label="Sections"
              onKeyDown={onListKey}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scaleY: 0.96 }}
              animate={{ opacity: 1, y: 0, scaleY: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scaleY: 0.96 }}
              transition={{ duration: reduce ? 0 : 0.24, ease: EASE }}
            >
              {sections.map((s, i) => (
                <motion.button
                  key={s.id}
                  ref={(el: HTMLButtonElement | null) => {
                    items.current[i] = el;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={i === active}
                  className="s-legal-item"
                  initial={reduce ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE, delay: reduce ? 0 : 0.03 + i * 0.024 }}
                  onClick={() => {
                    setOpen(false);
                    choose(i);
                    toggle.current?.focus({ preventScroll: true });
                  }}
                >
                  <span className="n">{two(i + 1)}</span>
                  <span className="t">{s.title}</span>
                  {i === active && <Icon name="check" size={18} />}
                </motion.button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
