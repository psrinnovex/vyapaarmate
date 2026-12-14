"use client";

import "@/screens/join/parts/forms.css";
import { useRouter } from "@/ui/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, toast } from "@/ui/vm";
import { createStore } from "@/screens/join/parts/store";
import type { PriceTip } from "@/features/mitra/engine";
import { lower } from "@/features/mitra/words";
import { inr } from "@/features/sync/format";
import { speakTelugu } from "./ask-engine";

/** A chart box whose coloured marks rise once when it first scrolls into view. */
export function DrawOnView({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = window.setTimeout(() => setDrawn(true), 0);
      return () => window.clearTimeout(t);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setDrawn(true);
        io.disconnect();
      }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`auto-draw${drawn ? " drawn" : ""}${className ? ` ${className}` : ""}`} style={style}>
      {children}
    </div>
  );
}

/** A price test started from a tip: the item and its old and new price (paise), so Mitra can measure it (features/mitra/engine testProgress). */
export interface Test {
  id: string;
  name: string;
  at: number;
  itemId: string;
  from: number;
  to: number;
}
/** Tests the owner started, and tips skipped until a time (ms), as the phone keeps them. */
export const testStore = createStore<{ running: Test[]; skipped: Record<string, number> }>(
  "vm.mitra.tests.v1",
  { running: [], skipped: {} },
  // Earlier versions saved sample tests with no item; they can't be measured, so they go.
  (merged) => (merged.running.every((t) => t.itemId) ? merged : { ...merged, running: merged.running.filter((t) => t.itemId) })
);

/** AI3: Try starts the two-week test for this tip; Skip hides it for two weeks, both with a toast. */
export function TipActions({ tip, running }: { tip: PriceTip; running: boolean }) {
  const router = useRouter();
  const name = `${tip.name} ${inr(tip.from)} to ${inr(tip.to)}`;
  const start = () => {
    testStore.set((cur) => ({ ...cur, running: [{ id: `t${Date.now()}`, name, itemId: tip.itemId, from: tip.from, to: tip.to, at: Date.now() }, ...cur.running.filter((t) => t.itemId !== tip.itemId)] }));
    toast(`Test started. Change ${lower(tip.name)} to ${inr(tip.to)} on your menu; Mitra compares the next two weeks.`, { tone: "ok", ms: 5000 });
    router.push("/console/insights/tests", { transitionTypes: ["nav-forward"] });
  };
  const skip = () => {
    testStore.set((cur) => ({ ...cur, skipped: { ...cur.skipped, [tip.id]: Date.now() + TWO_WEEKS } }));
    toast("Skipped. Mitra won't suggest this again for two weeks.", {
      action: {
        label: "Undo",
        onClick: () =>
          testStore.set((cur) => {
            const skipped = { ...cur.skipped };
            delete skipped[tip.id];
            return { ...cur, skipped };
          })
      }
    });
    router.push("/console/mitra", { transitionTypes: ["nav-back"] });
  };
  return (
    <>
      {running ? (
        <button type="button" className="btn out lg" style={{ width: "100%" }} onClick={() => router.push("/console/insights/tests", { transitionTypes: ["nav-forward"] })}>
          See the running test
        </button>
      ) : (
        <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={start} data-submit>
          Start the 2-week test
        </button>
      )}
      <button type="button" className="btn ghost sm" style={{ width: "100%" }} onClick={skip}>
        Not now
      </button>
    </>
  );
}

const TWO_WEEKS = 14 * 86_400_000;

export function ListenTelugu({ text, className, style, children }: { text: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <button type="button" className={className} style={style} onClick={() => speakTelugu(text)}>
      {children}
    </button>
  );
}

/** A suggestion's action: tapped once it shows Done, with Undo in the toast. */
export function OnceButton({ label, done, message, onDo, onUndo }: { label: string; done: string; message: string; onDo?: () => boolean; onUndo?: () => void }) {
  const [on, setOn] = useState(false);
  return on ? (
    <span className="chip ok arrive">
      <Icon name="check" size={14} />
      {done}
    </span>
  ) : (
    <button
      className="btn out sm"
      type="button"
      onClick={() => {
        if (onDo && !onDo()) return;
        setOn(true);
        toast(message, {
          tone: "ok",
          action: {
            label: "Undo",
            onClick: () => {
              onUndo?.();
              setOn(false);
            }
          }
        });
      }}
    >
      {label}
    </button>
  );
}
