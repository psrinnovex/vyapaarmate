"use client";

import "@/screens/join/parts/forms.css";
import Link from "@/ui/link";
import { Icon, Act, Inp, PhoneScreen } from "@/ui/vm";
import { AskThread, useAsk, speakTelugu } from "./ask-engine";

const DEMO_SUGGESTED = ["What should I make tomorrow?", "Which regulars stopped coming?", "Is my coffee price right?"];
const REMOTE_SUGGESTED = ["How were sales this week?", "What should I make tomorrow?", "Which regulars stopped coming?", "How do customers pay me online?"];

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
        Free: 10 questions a month by text. Growth: 100, by voice too. Pro: 30 a day.
        {typeof ask.left === "number" ? ` ${ask.left} left this month.` : ""}
      </p>
      {ask.remote ? (
        !ask.thread.length && (
          <p style={{ fontSize: "15px", lineHeight: "1.45", marginTop: "12px" }}>
            Ask anything about your shop or about VyapaarMate, in your own language, by typing or speaking. Answers come from your shop&apos;s own records, nothing from other shops.
          </p>
        )
      ) : (
        <div style={{ display: "grid", gap: "10px", marginTop: "8px" }}>
          <div
            style={{
              justifySelf: "end",
              maxWidth: "270px",
              background: "#000",
              color: "#fff",
              borderRadius: "16px 16px 4px 16px",
              padding: "10px 12px",
            }}
          >
            <p style={{ fontSize: "12px", color: "#a6ada3", display: "flex", gap: "6px", alignItems: "center" }}>
              <Icon name="mic" size={13} />
              Spoken, 0:04
            </p>
            <span
              style={{
                fontFamily: "'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Telugu', sans-serif",
                fontWeight: "500",
                fontSize: "16px",
              }}
            >
              ఈ వారం అమ్మకాలు ఎందుకు తగ్గాయి?
            </span>
            <p style={{ fontSize: "12px", color: "#a6ada3", marginTop: "2px" }}>Why did sales drop this week?</p>
          </div>
          <div
            style={{
              maxWidth: "330px",
              background: "#f2f4f0",
              borderRadius: "16px 16px 16px 4px",
              padding: "12px 14px",
              fontSize: "15px",
              lineHeight: "1.45",
            }}
          >
            <p>
              Sales were <b>₹68,600</b>, down ₹4,100 (6%) on last week.
            </p>
            <p style={{ marginTop: "6px" }}>
              Most of the drop was <b>Tuesday and Wednesday evenings</b>, when it rained; mornings were up 3%.
            </p>
            <div style={{ display: "flex", gap: "4px", alignItems: "flex-end", height: "76px", marginTop: "10px" }}>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "50px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Mon
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "31px", borderRadius: "3px 3px 0 0", background: "#c21f1f" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Tue
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "34px", borderRadius: "3px 3px 0 0", background: "#c21f1f" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Wed
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "52px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Thu
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "58px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Fri
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "70px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Sat
                </span>
              </div>
              <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
                <span style={{ width: "100%", height: "55px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
                <span className="muted" style={{ fontSize: "10.5px" }}>
                  Sun
                </span>
              </div>
            </div>
            <p style={{ marginTop: "8px" }}>Idli sold out early on 3 days. You may have missed about 40 orders.</p>
            <p className="muted" style={{ fontSize: "12px", marginTop: "8px" }}>
              From 466 orders in your shop. Nothing from other shops.
            </p>
            <Act className="chip" style={{ marginTop: "8px", textDecoration: "none" }} onClick={() => speakTelugu("ఈ వారం అమ్మకాలు అరవై ఎనిమిది వేల ఆరు వందల రూపాయలు. గత వారం కంటే ఆరు శాతం తక్కువ.")}>
              <Icon name="speaker" size={14} />
              <span
                style={{
                  fontFamily: "'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Telugu', sans-serif",
                  fontWeight: "600",
                  fontSize: "13px",
                }}
              >
                తెలుగులో వినండి
              </span>
            </Act>
          </div>
        </div>
      )}
      <AskThread items={ask.thread} lang={ask.lang} />
      <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        {(ask.remote ? REMOTE_SUGGESTED : DEMO_SUGGESTED).map((q) => (
          <button key={q} type="button" className="chip" disabled={ask.busy} onClick={() => ask.send(q)}>
            {q}
          </button>
        ))}
      </div>
    </PhoneScreen>
  );
}

