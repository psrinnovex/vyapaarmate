"use client";

import { useState } from "react";
import { ChipFilter, toast } from "@/ui/vm";

const LANGS = ["English", "తెలుగు", "ಕನ್ನಡ", "हिन्दी"];

/** The language chips on legal pages. Only English is ready; the others say so plainly. */
export function LangChips() {
  const [i, setI] = useState(0);
  return (
    <>
      <ChipFilter label="Language" index={i} onChange={setI} items={LANGS.map((label) => ({ label }))} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 18 }} />
      {i > 0 && (
        <p className="chip wait s-wchip s-success" role="status" style={{ marginTop: 10 }}>
          The {LANGS[i]} version is being translated and checked by a lawyer. Showing English until then.
        </p>
      )}
    </>
  );
}

/** "Get it on Google Play": the apps are not listed yet, so the button says what to use meanwhile. */
export function StoreButton({ app }: { app: "customer" | "business" }) {
  return (
    <button
      type="button"
      className="btn ink lg"
      onClick={() =>
        toast(app === "customer" ? "The app is not on Google Play yet. Order from any shop's link in your browser meanwhile." : "VyapaarMate Business is not on Google Play yet. Use the business console in your browser meanwhile.", {
          tone: "info",
          ms: 5000
        })
      }
    >
      Get it on Google Play
    </button>
  );
}

/** W10 "Did this help?" */
export function Feedback() {
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  return (
    <div className="panel" style={{ padding: 18, marginTop: 28, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }} aria-live="polite">
      {answer === null ? (
        <>
          <b style={{ flex: 1 }}>Did this help?</b>
          <button className="btn out sm" type="button" onClick={() => setAnswer("yes")}>
            Yes
          </button>
          <button className="btn out sm" type="button" onClick={() => setAnswer("no")}>
            No
          </button>
        </>
      ) : answer === "yes" ? (
        <b className="s-success">Thanks for telling us.</b>
      ) : (
        <span className="s-success" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", flex: 1 }}>
          <b style={{ flex: "1 1 220px" }}>Sorry about that. A person can help.</b>
          <a className="btn signal sm" href="/me/help">
            Chat with support
          </a>
          <a className="btn out sm" href="/complaints">
            Raise a ticket
          </a>
        </span>
      )}
    </div>
  );
}
