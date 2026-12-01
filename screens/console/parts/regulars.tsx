"use client";

import "@/screens/join/parts/forms.css";
import Link from "next/link";
import { useState } from "react";
import { Icon, PhoneScreen, Sheet, toast } from "@/ui/vm";
import { inr } from "@/screens/join/parts/checks";

const REGULARS = [
  { name: "Ravi Teja", first: "Ravi", usual: "idli and coffee", sub: "Last came 3 Nov. Usually idli and coffee, Sat mornings", chance: "low" },
  { name: "Swathi", first: "Swathi", usual: "ghee podi dosa", sub: "Last came 1 Nov. Usually ghee podi dosa", chance: "low" },
  { name: "Anil Reddy", first: "Anil", usual: "pesarattu", sub: "Last came 8 Nov. Usually pesarattu, weekdays", chance: "may" },
  { name: "Fathima", first: "Fathima", usual: "meals", sub: "Last came 6 Nov. Usually meals, lunch", chance: "may" }
] as const;

const message = (r: (typeof REGULARS)[number] | undefined) =>
  `We haven't seen you in a while, ${r?.first ?? "Ravi"}. Your ${r?.usual ?? "idli and coffee"} ${r?.usual === "meals" ? "are" : "is"} ready when you are: 10% off this Saturday with BACK10.`;

/** AI5 Regulars to bring back */
export function RegularsScreen() {
  const [picked, setPicked] = useState<string[]>(REGULARS.map((r) => r.name));
  const [ask, setAsk] = useState(false);
  const count = picked.length;
  const first = REGULARS.find((r) => picked.includes(r.name));
  const approve = () => {
    setAsk(false);
    const before = picked;
    setPicked([]);
    toast(`Sent to ${before.length} regulars. You'll see who came back in next week's report. Demo: nothing left this computer.`, { tone: "ok", ms: 5000 });
  };
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <button type="button" className="btn signal lg" style={{ width: "100%" }} disabled={!count} onClick={() => setAsk(true)}>
              {count ? `Send to ${count}, about ${inr(count * 86)} + GST` : "Tick who should get it"}
            </button>
            <p className="muted" style={{ fontSize: "12px", textAlign: "center" }}>
              Billed by Meta. You&apos;ll see who came back in next week&apos;s report.
            </p>
          </div>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{
            width: "44px",
            height: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: "-10px",
            color: "inherit",
          }}
          href="/console/mitra/week"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Bring regulars back
        </p>
        <span className="chip">Pro</span>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Only customers who agreed to offers from your shop. 9 others haven&apos;t, so we don&apos;t suggest messaging them.
      </p>
      <div style={{ marginTop: "8px" }} role="group" aria-label="Regulars to message">
        {REGULARS.map((r, i) => (
          <label key={r.name} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < REGULARS.length - 1 ? "1px solid #dfe3dc" : undefined, cursor: "pointer" }}>
            <span className="tick" style={{ alignItems: "center" }}>
              <input type="checkbox" className="sr-only" checked={picked.includes(r.name)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.name] : picked.filter((n) => n !== r.name))} />
              <span className={`box${picked.includes(r.name) ? " on" : ""}`} aria-hidden />
            </span>
            <span style={{ flex: "1", fontSize: "15px", lineHeight: "1.35" }}>
              <b>{r.name}</b>
              <br />
              <span className="muted" style={{ fontSize: "13px" }}>
                {r.sub}
              </span>
            </span>
            <span className={`chip ${r.chance === "low" ? "wait" : "new"}`}>{r.chance === "low" ? "Low chance alone" : "May come back"}</span>
          </label>
        ))}
      </div>
      <p className="muted" style={{ fontSize: "13px", marginTop: "6px" }}>
        And 8 more
      </p>
      <div style={{ background: "#ece5dd", borderRadius: "14px", padding: "12px", marginTop: "12px" }}>
        <div style={{ background: "#fff", borderRadius: "4px 12px 12px 12px", padding: "10px 12px", fontSize: "14px" }}>
          {message(first)}
          <p className="muted" style={{ fontSize: "11px", marginTop: "4px" }}>
            Reply STOP to stop offers.
          </p>
        </div>
      </div>
      <Sheet open={ask} onClose={() => setAsk(false)} label="Approve message" dialog>
        <p className="d" style={{ fontSize: "24px" }}>
          Send this to {count} {count === 1 ? "regular" : "regulars"}?
        </p>
        <p className="muted" style={{ fontSize: "14px", marginTop: "6px" }}>
          Each gets their own name and usual order. Nothing is sent until you approve.
        </p>
        <div className="panel" style={{ padding: "12px 14px", marginTop: "10px", fontSize: "15px", lineHeight: "1.45" }}>
          {message(first)}
        </div>
        <p style={{ fontSize: "14px", marginTop: "10px" }}>To: {picked.join(", ")}</p>
        <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
          <button type="button" className="btn signal lg" data-autofocus onClick={approve}>
            Approve and send
          </button>
          <button type="button" className="btn ghost" onClick={() => setAsk(false)}>
            Not now
          </button>
        </div>
      </Sheet>
    </PhoneScreen>
  );
}

