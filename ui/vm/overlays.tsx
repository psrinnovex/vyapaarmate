"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icon";
import { useShortcuts } from "./keyboard";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32 };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not(.sr-only), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useMounted() {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false
  );
}

/** Keeps Tab inside a dialog and returns focus to where it came from when it closes. */
function useFocusTrap(open: boolean, panel: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const el = panel.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    window.setTimeout(() => (first ?? el)?.focus({ preventScroll: true }), 30);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
      if (!items.length) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (event.shiftKey && document.activeElement === a) {
        event.preventDefault();
        z.focus();
      } else if (!event.shiftKey && document.activeElement === z) {
        event.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open, panel]);
}

/**
 * A bottom sheet (a centred dialog on wide screens with `dialog`). Opens with a spring, closes on
 * Escape, a tap outside, or a drag down. Focus stays inside while it is open.
 */
export function Sheet({
  open,
  onClose,
  children,
  label,
  dialog = false
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
  dialog?: boolean;
}) {
  const mounted = useMounted();
  const panel = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 900px)");
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  useFocusTrap(open, panel);
  useShortcuts({ Escape: () => open && onClose() }, open);
  if (!mounted) return null;
  const asDialog = dialog && wide;
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            onClick={onClose}
          />
          <motion.div
            key="panel"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            className={`sheet-panel vm${asDialog ? " as-dialog" : ""}`}
            initial={asDialog ? { opacity: 0, scale: 0.96, x: "-50%", y: "-46%" } : { y: "100%" }}
            animate={asDialog ? { opacity: 1, scale: 1, x: "-50%", y: "-50%" } : { y: 0 }}
            exit={asDialog ? { opacity: 0, scale: 0.97, x: "-50%", y: "-48%" } : { y: "100%" }}
            transition={reduce ? { duration: 0 } : SPRING}
            drag={asDialog ? false : "y"}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 600) onClose();
            }}
          >
            {!asDialog && <div className="sheet-grip" onPointerDown={(e) => drag.start(e)} aria-hidden />}
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * A design board that is a bottom sheet over another screen. The screen underneath is shown dimmed;
 * closing goes back (or to `closeHref`).
 */
export function SheetScreen({ under, children, closeHref, label = "Sheet" }: { area?: string; under?: ReactNode; children: ReactNode; closeHref?: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (open) return;
    const t = window.setTimeout(() => {
      if (closeHref) router.push(closeHref);
      else if (window.history.length > 1) router.back();
      else router.push("/");
    }, 220);
    return () => window.clearTimeout(t);
  }, [open, closeHref, router]);
  return (
    <div className="vm" style={{ minHeight: "100dvh" }}>
      <div aria-hidden inert style={{ maxWidth: 560, margin: "0 auto", padding: "20px 20px 0" }}>
        {under}
      </div>
      <Sheet open={open} onClose={close} label={label}>
        {children}
      </Sheet>
    </div>
  );
}

// ---------- toasts ----------
type ToastItem = { id: number; text: ReactNode; tone?: "ok" | "bad" | "info"; action?: { label: string; onClick: () => void } };
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();
let seq = 0;
const emit = () => listeners.forEach((l) => l());

/** Shows a short message at the bottom of the screen for a few seconds. */
export function toast(text: ReactNode, options: { tone?: ToastItem["tone"]; action?: ToastItem["action"]; ms?: number } = {}) {
  const id = ++seq;
  toasts = [...toasts, { id, text, tone: options.tone, action: options.action }].slice(-3);
  emit();
  window.setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, options.ms ?? 3200);
}

export function Toaster() {
  const items = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
    () => toasts
  );
  const reduce = useReducedMotion();
  return (
    <div className="toast-stack vm" style={{ background: "transparent" }} role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            className="toast"
            initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={SPRING}
          >
            {t.tone === "ok" && <Icon name="check" size={18} style={{ color: "#1ec926" }} />}
            {t.tone === "bad" && <Icon name="alert" size={18} style={{ color: "#ff8a8a" }} />}
            {t.tone === "info" && <Icon name="info" size={18} />}
            <span style={{ flex: 1 }}>{t.text}</span>
            {t.action && (
              <button type="button" onClick={t.action.onClick} style={{ color: "#1ec926", fontWeight: 700 }}>
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** "?" opens a list of the page's keyboard shortcuts. */
export function ShortcutHelp({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState(false);
  useShortcuts({ "?": () => setOpen(true), "shift+?": () => setOpen(true) });
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Keyboard shortcuts" dialog>
      <p className="d" style={{ fontSize: 24 }}>
        Keyboard shortcuts
      </p>
      <div style={{ marginTop: 12, display: "grid", gap: 2 }}>
        {items.map(([keys, what]) => (
          <p key={keys} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "8px 0", borderBottom: "1px solid #dfe3dc", fontSize: 15 }}>
            <span>{what}</span>
            <span style={{ display: "flex", gap: 4 }}>
              {keys.split(" ").map((k) => (
                <kbd key={k} className="key">
                  {k}
                </kbd>
              ))}
            </span>
          </p>
        ))}
      </div>
      <button type="button" className="btn out" style={{ width: "100%", marginTop: 16 }} onClick={() => setOpen(false)}>
        Close
      </button>
    </Sheet>
  );
}
