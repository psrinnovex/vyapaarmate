"use client";

import "@/screens/join/parts/forms.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, toast } from "@/ui/vm";
import { createStore } from "@/screens/join/parts/store";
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

interface Test {
  id: string;
  name: string;
  at: number;
}
export const testStore = createStore<{ running: Test[] }>("vm.mitra.tests.v1", { running: [] });

/** AI3: Try starts the two-week test; Skip hides the tip, both with a toast. */
export function TipActions() {
  const router = useRouter();
  const start = () => {
    testStore.set((cur) => ({ running: [{ id: `t${Date.now()}`, name: "Filter coffee ₹25 to ₹30", at: Date.now() }, ...cur.running.filter((t) => t.name !== "Filter coffee ₹25 to ₹30")] }));
    toast("Test started. Change the coffee price on your menu; we compare the next two weeks.", { tone: "ok", ms: 4500 });
    router.push("/console/insights/tests", { transitionTypes: ["nav-forward"] });
  };
  const skip = () => {
    toast("Skipped. Mitra won't suggest this again for two weeks.", { action: { label: "Undo", onClick: () => router.push("/console/mitra/tip", { transitionTypes: ["nav-back"] }) } });
    router.push("/console/mitra", { transitionTypes: ["nav-back"] });
  };
  return (
    <>
      <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={start} data-submit>
        Start the 2-week test
      </button>
      <button type="button" className="btn ghost sm" style={{ width: "100%" }} onClick={skip}>
        Not now
      </button>
    </>
  );
}

/** AI9: tests started from a tip appear at the top, running. */
export function RunningTests() {
  const { running } = testStore.use();
  return (
    <>
      {running.map((t) => (
        <tr key={t.id} className="arrive">
          <td>
            <b>{t.name}</b>
          </td>
          <td>{new Date(t.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</td>
          <td>Collecting days</td>
          <td>—</td>
          <td>
            <span className="chip new">Running</span>
          </td>
        </tr>
      ))}
    </>
  );
}

export function ListenTelugu({ text, className, style, children }: { text: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <button type="button" className={className} style={style} onClick={() => speakTelugu(text)}>
      {children}
    </button>
  );
}

/** A suggestion's action: tapped once it shows Done, with Undo in the toast. */
export function OnceButton({ label, done, message }: { label: string; done: string; message: string }) {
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
        setOn(true);
        toast(message, { tone: "ok", action: { label: "Undo", onClick: () => setOn(false) } });
      }}
    >
      {label}
    </button>
  );
}
