"use client";

import "@/screens/join/parts/forms.css";
import { useEffect, useRef, type CSSProperties } from "react";
import Link from "@/ui/link";
import { Icon, Act, Inp, PhoneScreen } from "@/ui/vm";
import { suggestions } from "@/features/mitra/answer";
import { AskThread, indic, tel, useAsk } from "./ask-engine";
import { mitraBoard } from "./mitra-live";

/** A question about VyapaarMate itself, answered from VyapaarMate's help, beside the business's own questions. */
const APP_QUESTION = "How do customers pay me online?";

/** The round button beside the field: Send once something is typed, the microphone before. */
const ROUND: CSSProperties = {
  flex: "none",
  width: "52px",
  height: "52px",
  borderRadius: "50%",
  background: "#1ec926",
  color: "#000",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

/**
 * The conversation's box keeps its last lines in view when it gets shorter or taller (the phone
 * keyboard opening or closing): its bottom edge stays put, as in a messaging app.
 */
function useBottomAnchor() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let height = el.clientHeight;
    const watch = new ResizeObserver(() => {
      el.scrollTop += height - el.clientHeight;
      height = el.clientHeight;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return box;
}

/** AI2 Ask (chat and voice). The top bar, the title row and the field stay put; the conversation scrolls. */
export function AskScreen() {
  const ask = useAsk();
  const conversation = useBottomAnchor();
  const typed = ask.draft.trim() !== "";
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      fill
      bottom={
        <div data-console-dock style={{ display: "flex", gap: "8px", alignItems: "center" }}>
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
            style={{ flex: "1", height: "52px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
          />
          {typed ? (
            // The field keeps focus (and the phone keyboard stays open) when Send is tapped.
            <button
              type="button"
              aria-label="Send"
              disabled={ask.busy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ask.send(ask.draft)}
              style={{ ...ROUND, opacity: ask.busy ? 0.45 : 1 }}
            >
              <Icon name="send" size={22} />
            </button>
          ) : (
            <Act
              aria-label={ask.listening ? "Stop listening" : "Speak"}
              aria-pressed={ask.listening}
              className={ask.listening ? "listening" : undefined}
              onClick={ask.voice}
              style={ROUND}
            >
              <Icon name="mic" size={24} />
            </Act>
          )}
        </div>
      }
    >
      <div data-head style={{ display: "flex", alignItems: "center", gap: "4px", margin: "0 -16px", padding: "0 16px 4px" }}>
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
      <div ref={conversation} data-scroll style={{ margin: "0 -16px", padding: "4px 16px 16px" }}>
        <p className="muted" style={{ fontSize: "12px" }}>
          Questions about your numbers and about using VyapaarMate are answered here, any time. Other questions: Free 10 a month, Growth 100, Pro 30 a day.
          {typeof ask.left === "number" ? ` ${ask.left} left this month.` : ""}
        </p>
        {ask.opening && (
          <p
            className="arrive"
            style={{ maxWidth: "330px", marginTop: "12px", background: "#f2f4f0", borderRadius: "16px 16px 16px 4px", padding: "12px 14px", fontSize: "15px", lineHeight: "1.45", ...(indic(ask.opening) ? tel : {}) }}
          >
            {ask.opening}
          </p>
        )}
        <AskThread items={ask.thread} lang={ask.lang} />
        <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
          {[...suggestions(ask.shopKind), APP_QUESTION].map((q) => (
            <button key={q} type="button" className="chip" disabled={ask.busy} onClick={() => ask.send(q)}>
              {q}
            </button>
          ))}
        </div>
      </div>
    </PhoneScreen>
  );
}

/** The page's board: the screen inside the owner's sync. */
export const AskBoard = mitraBoard(AskScreen);
