"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Inp, Sheet } from "@/ui/vm";
import { count as fmtCount } from "@/features/sync/format";
import { HOUR, MIN } from "./data";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Washes an element green once (design system: a changed value flashes). */
export function flashEl(el: Element | null) {
  if (!el || reduced() || !("animate" in el)) return;
  (el as HTMLElement).animate([{ backgroundColor: "rgba(30,201,38,.28)" }, { backgroundColor: "rgba(30,201,38,0)" }], { duration: 900, easing: "ease-out" });
}

/** A number that counts to its new value and flashes when it changes. Null shows a dash. */
export function Num({ value, format = fmtCount, className = "num", style }: { value: number | null; format?: (n: number) => string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  // What is on screen now, set only as it is drawn: an effect that runs again (React's development
  // check, or a value that changes mid-count) starts from there instead of thinking it is done.
  const drawn = useRef<number | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (value === null) return;
    const from = drawn.current;
    if (from === value) return;
    if (from !== null) flashEl(ref.current);
    const start = from ?? 0;
    const draw = (n: number) => {
      drawn.current = n;
      setShown(n);
    };
    if (reduced() || start === value) {
      const raf = requestAnimationFrame(() => draw(value));
      return () => cancelAnimationFrame(raf);
    }
    const t0 = performance.now();
    const ms = from === null ? 700 : 420;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      draw(k >= 1 ? value : start + (value - start) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span ref={ref} className={className} style={{ borderRadius: 4, ...style }}>
      {shown === null ? "—" : format(Math.round(shown))}
    </span>
  );
}

/** A table row that slides in when it arrives and flashes when `sig` changes. */
export function Row({ sig, active, index, children, onClick, style }: { sig: string; active?: boolean; index?: number; children: ReactNode; onClick?: () => void; style?: CSSProperties }) {
  const ref = useRef<HTMLTableRowElement>(null);
  const prev = useRef(sig);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (prev.current !== sig) {
      prev.current = sig;
      ref.current?.querySelectorAll("td").forEach((td) => flashEl(td));
    }
  }, [sig]);
  return (
    <motion.tr
      ref={ref}
      layout={reduce ? false : "position"}
      initial={reduce ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
      transition={{ type: "spring", stiffness: 380, damping: 39 }}
      data-active={active || undefined}
      data-row={index}
      onClick={onClick}
      style={style}
      onAnimationComplete={() => undefined}
    >
      {children}
    </motion.tr>
  );
}

/** Rows that arrive after the data is ready slide in; the first batch just appears. */
export function Rows({ ready, children }: { ready: boolean; children: ReactNode }) {
  return (
    <AnimatePresence key={ready ? "ready" : "wait"} initial={false}>
      {children}
    </AnimatePresence>
  );
}

/** Same for a list of blocks (not table rows). */
export function Arrive({ children, style, className, active, index, href }: { children: ReactNode; style?: CSSProperties; className?: string; active?: boolean; index?: number; href?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      layout={reduce ? false : "position"}
      initial={reduce ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 39 }}
      className={className}
      style={style}
      data-active={active || undefined}
      data-row={index}
      data-href={href}
    >
      {children}
    </motion.div>
  );
}

/**
 * Console list keys: j/k or the arrow keys move the highlighted row, Enter opens it. Ignored while
 * typing, while a sheet is open, and when focus is on a button or link (Enter presses those).
 */
export function useRowNav(count: number, open: (index: number) => void, enabled = true) {
  const [active, setActive] = useState(-1);
  const current = count ? Math.min(active, count - 1) : -1;
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (document.querySelector(".sheet-panel")) return;
      if (event.key === "j" || event.key === "ArrowDown") {
        if (!count) return;
        event.preventDefault();
        setActive((a) => Math.min(count - 1, Math.max(-1, Math.min(a, count - 1)) + 1));
      } else if (event.key === "k" || event.key === "ArrowUp") {
        if (!count) return;
        event.preventDefault();
        setActive((a) => Math.max(0, Math.min(a, count - 1) - 1));
      } else if (event.key === "Enter" && current >= 0) {
        if (target.closest?.("a, button, [role=switch], [role=radio]")) return;
        event.preventDefault();
        openRef.current(current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, current, enabled]);
  useEffect(() => {
    if (current < 0) return;
    document.querySelector(`[data-row="${current}"]`)?.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
  }, [current]);
  return [current, setActive] as const;
}

/** A filter chip in the designed style; `on` turns it black. */
export function Chip({ on, onClick, children, label }: { on?: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button type="button" className={`chip${on ? " ink" : ""}`} aria-pressed={on ? true : false} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** Pick one value from a short list in a sheet. */
export function ChoiceSheet<T extends string>({ open, onClose, title, options, value, onPick }: { open: boolean; onClose: () => void; title: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void }) {
  return (
    <Sheet open={open} onClose={onClose} label={title} dialog>
      <p className="d" style={{ fontSize: 24 }}>
        {title}
      </p>
      <div role="radiogroup" aria-label={title} style={{ display: "grid", marginTop: 10 }}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            data-autofocus={o.value === value || undefined}
            onClick={() => {
              onPick(o.value);
              onClose();
            }}
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 4px", borderBottom: "1px solid #dfe3dc", fontSize: 16, fontWeight: o.value === value ? 700 : 500, background: "none", border: 0, borderBlockEnd: "1px solid #dfe3dc", width: "100%" }}
          >
            {o.label}
            {o.value === value && <span className="chip ok">Chosen</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function ConfirmBody({
  title,
  body,
  confirm,
  tone,
  reason,
  onConfirm,
  onClose
}: {
  title: string;
  body: ReactNode;
  confirm: string;
  tone: "danger" | "signal" | "ink";
  reason?: { label: string; placeholder?: string; initial?: string };
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(reason?.initial ?? "");
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const go = () => {
    if (reason && !text.trim()) {
      setError(`${reason.label} is needed, so the log shows why.`);
      field.current?.focus();
      return;
    }
    onConfirm(text.trim());
    onClose();
  };
  return (
    <div data-form>
      <p className="d" style={{ fontSize: 26 }}>
        {title}
      </p>
      <div style={{ fontSize: 15, marginTop: 8, lineHeight: 1.5 }}>{body}</div>
      {reason && (
        <label className="lbl" style={{ marginTop: 14 }}>
          {reason.label}
          <Inp
            ref={field as React.Ref<HTMLInputElement>}
            value={text}
            placeholder={reason.placeholder}
            invalid={!!error}
            data-autofocus
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError("");
            }}
            onBlur={() => reason && !text.trim() && text !== "" && setError(`${reason.label} is needed.`)}
            style={{ height: 48 }}
          />
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </label>
      )}
      <p className="hint" style={{ marginTop: 10 }}>
        This is written to the audit log with your name.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
        <button type="button" className="btn out" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={`btn ${tone}`} data-submit onClick={go}>
          {confirm}
        </button>
      </div>
    </div>
  );
}

/** A confirmation sheet for anything destructive. With `reason`, a reason is required. */
export function Confirm(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: ReactNode;
  confirm: string;
  tone?: "danger" | "signal" | "ink";
  reason?: { label: string; placeholder?: string; initial?: string };
  onConfirm: (reason: string) => void;
}) {
  const { open, onClose, title, tone = "danger" } = props;
  return (
    <Sheet open={open} onClose={onClose} label={title} dialog>
      <ConfirmBody {...props} tone={tone} />
    </Sheet>
  );
}

/** "2 h 10 min", "20 h", "26 days"; "Overdue" once the clock runs out. */
export function left(ms: number, maxHours = 48) {
  if (ms <= 0) return "Overdue";
  const minutes = Math.floor(ms / MIN);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(ms / HOUR);
  if (hours < maxHours) return hours < 10 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** "26 min", "3 h", "1 day" for how long something has waited. */
export function waited(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / MIN));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Enter sends, Shift+Enter makes a new line (message boxes). */
export function enterSends(send: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.altKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
}

/** Saves rows as a CSV file, made in the browser from what the screen shows. */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** One "label: value" line from the boards. */
export function KV({ k, children }: { k: string; children: ReactNode }) {
  return (
    <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
      <span className="muted">{k}</span>
      <span style={{ textAlign: "right" }}>{children}</span>
    </p>
  );
}

const dayMonth = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
export const dm = (at: number) => dayMonth.format(at);
