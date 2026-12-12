"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useSnapshot } from "@/features/sync/react";

/**
 * Quantity stepper drawn like the boards (black outline, − count +). Keys: ArrowUp/ArrowRight/+
 * add one, ArrowDown/ArrowLeft/− remove one, Delete/0 removes all. The count slides as it changes.
 */
export function Stepper({
  value,
  onChange,
  name,
  max = 50,
  size = "md"
}: {
  value: number;
  onChange: (next: number) => void;
  name: string;
  max?: number;
  size?: "sm" | "md" | "lg";
}) {
  const reduce = useReducedMotion();
  const dims = { sm: { h: 36, w: 30, f: 17 }, md: { h: 40, w: 36, f: 18 }, lg: { h: 56, w: 48, f: 22 } }[size];
  const onKey = (event: KeyboardEvent) => {
    const k = event.key;
    if (k === "ArrowUp" || k === "ArrowRight" || k === "+" || k === "=") {
      event.preventDefault();
      if (value < max) onChange(value + 1);
    } else if (k === "ArrowDown" || k === "ArrowLeft" || k === "-") {
      event.preventDefault();
      onChange(value - 1);
    } else if (k === "Delete" || k === "0") {
      event.preventDefault();
      onChange(0);
    }
  };
  const btn: CSSProperties = { width: dims.w, height: "100%", textAlign: "center", fontSize: size === "lg" ? 22 : 20, fontWeight: 600, background: "none", border: 0, color: "inherit", padding: 0, lineHeight: 1 };
  return (
    <div
      role="group"
      aria-label={`Quantity of ${name}`}
      onKeyDown={onKey}
      style={{ display: "inline-flex", alignItems: "center", height: dims.h, border: "2px solid #000", borderRadius: size === "lg" ? 10 : 6, flexShrink: 0, background: "#fff" }}
    >
      <button type="button" style={btn} aria-label={value === 1 ? `Remove ${name}` : `One less ${name}`} title="One less (−)" onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className="num" aria-live="polite" aria-atomic style={{ fontSize: dims.f, minWidth: size === "sm" ? 18 : 24, textAlign: "center", overflow: "hidden", position: "relative", height: "1.2em", display: "inline-block" }}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={value}
            style={{ display: "inline-block" }}
            initial={reduce ? false : { y: "70%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: "-70%", opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <button type="button" style={btn} aria-label={`One more ${name}`} title="One more (+)" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

/**
 * The boards' choice cards: the chosen one is a black-outlined slip with a filled dot, the others
 * plain cards. A real radio group (arrow keys move the choice), or checkboxes with `multiple`.
 */
export function Choices<T extends string>({
  options,
  value,
  onChange,
  label,
  multiple,
  style,
  gap = 8
}: {
  options: { value: T; title: ReactNode; sub?: ReactNode; disabled?: boolean; media?: ReactNode }[];
  value: T | T[] | null;
  onChange: (value: T) => void;
  label: string;
  multiple?: boolean;
  style?: CSSProperties;
  gap?: number;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  const firstOn = options.findIndex((o) => chosen(o.value));
  const move = (from: number, step: number) => {
    const n = options.length;
    for (let i = 1; i <= n; i++) {
      const j = (from + step * i + n) % n;
      if (!options[j].disabled) {
        refs.current[j]?.focus();
        if (!multiple) onChange(options[j].value);
        return;
      }
    }
  };
  return (
    <div role={multiple ? "group" : "radiogroup"} aria-label={label} style={{ display: "grid", gap, ...style }}>
      {options.map((o, i) => {
        const on = chosen(o.value);
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={on}
            disabled={o.disabled}
            tabIndex={multiple ? 0 : on || (firstOn === -1 && i === 0) ? 0 : -1}
            className={on ? "slip" : "card"}
            onClick={() => onChange(o.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                event.preventDefault();
                move(i, 1);
              } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
                event.preventDefault();
                move(i, -1);
              }
            }}
            style={{ padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", width: "100%", font: "inherit", color: "inherit", textAlign: "left", opacity: o.disabled ? 0.5 : 1 }}
          >
            {on ? (
              <span style={{ width: 22, height: 22, borderRadius: multiple ? 6 : "50%", border: "2px solid #000", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: multiple ? 2 : "50%", background: "#000", animation: "vm-pop var(--t2) var(--spring)" }} />
              </span>
            ) : (
              <span style={{ width: 22, height: 22, borderRadius: multiple ? 6 : "50%", border: "2px solid #7c847a", flexShrink: 0 }} />
            )}
            <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
              {o.sub ? <b>{o.title}</b> : o.title}
              {o.sub && (
                <>
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    {o.sub}
                  </span>
                </>
              )}
            </span>
            {o.media}
          </button>
        );
      })}
    </div>
  );
}

/** "Live" with the soundbox ring, or what the connection is doing right now. */
export function LiveBadge({ night }: { night?: boolean }) {
  const { status } = useSnapshot();
  const text = status === "live" ? "Live" : status === "offline" ? "Offline, saved" : status === "syncing" ? "Syncing" : "Connecting";
  return (
    <span style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600, color: night ? "#fff" : undefined }} role="status">
      <span className="live" style={status === "live" ? undefined : { background: "#7c847a", boxShadow: "none" }} />
      {text}
    </span>
  );
}

/** A grey block standing in for data that is still loading. */
export function Skeleton({ h = 20, w = "100%", style }: { h?: number; w?: number | string; style?: CSSProperties }) {
  return <span aria-hidden className="shop-skeleton" style={{ display: "block", height: h, width: w, ...style }} />;
}

/** Field error text, announced when it appears. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="field-error" role="alert">
      {children}
    </p>
  );
}

/** Things that arrive slide in and push the list. */
export function Arrive({ children, id, as = "div", style, className }: { children: ReactNode; id: string; as?: "div" | "li"; style?: CSSProperties; className?: string }) {
  const reduce = useReducedMotion();
  const M = as === "li" ? motion.li : motion.div;
  return (
    <M
      key={id}
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0, overflow: "hidden" }}
      transition={{ type: "spring", stiffness: 380, damping: 39 }}
      style={style}
      className={className}
    >
      {children}
    </M>
  );
}
