"use client";

import "@/screens/join/parts/forms.css";
import Link from "@/ui/link";
import { Icon, Act, Inp, PhoneScreen } from "@/ui/vm";
import { suggestions } from "@/features/mitra/answer";
import { AskThread, useAsk } from "./ask-engine";
import { mitraBoard } from "./mitra-live";

/** A question about VyapaarMate itself, answered by the server, beside the business's own questions. */
const APP_QUESTION = "How do customers pay me online?";

/** AI2 Ask (chat and voice) */
export function AskScreen() {
  const ask = useAsk();
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <Inp
                placeholder={ask.listening ? "Listening…" : "Ask about your shop"}
                type="text"
                aria-label="Ask about your shop"
                enterKeyHint="send"
                value={ask.draft}
                onChange={(e) => ask.setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    ask.send(ask.draft);
                  }
                }}
                style={{ flex: "1", background: "#f2f4f0", borderColor: "#f2f4f0" }}
                post={
                  ask.draft.trim() ? (
                    <button type="button" aria-label="Send" onClick={() => ask.send(ask.draft)} style={{ display: "flex", padding: "6px", color: "#06702a" }}>
                      <Icon name="share" size={20} />
                    </button>
                  ) : undefined
                }
              />
              <Act
                aria-label={ask.listening ? "Stop listening" : "Speak"}
                aria-pressed={ask.listening}
                className={ask.listening ? "listening" : undefined}
                onClick={ask.voice}
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "50%",
                  background: "#1ec926",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="mic" size={24} />
              </Act>
            </div>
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
          href="/console/mitra"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Mitra
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Your shop only
        </span>
      </div>
      <p className="muted" style={{ fontSize: "12px", marginTop: "0px" }}>
        Questions about your numbers are answered here, any time. Other questions: Free 10 a month, Growth 100, Pro 30 a day.
        {typeof ask.left === "number" ? ` ${ask.left} left this month.` : ""}
      </p>
      {!ask.thread.length && (
        <p style={{ fontSize: "15px", lineHeight: "1.45", marginTop: "12px" }}>
          Ask about your sales, orders, items, customers and payments, in Telugu, Hindi or English, by typing or speaking. Answers come from your shop&apos;s own records, nothing from other shops.
        </p>
      )}
      <AskThread items={ask.thread} lang={ask.lang} />
      <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        {[...suggestions(ask.shopKind), ...(ask.remote ? [APP_QUESTION] : [])].map((q) => (
          <button key={q} type="button" className="chip" disabled={ask.busy} onClick={() => ask.send(q)}>
            {q}
          </button>
        ))}
      </div>
    </PhoneScreen>
  );
}

/** The page's board: the screen inside the owner's sync. */
export const AskBoard = mitraBoard(AskScreen);
