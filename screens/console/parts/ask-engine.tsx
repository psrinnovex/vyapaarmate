"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, toast } from "@/ui/vm";

export interface Turn {
  id: number;
  q: string;
  spoken?: boolean;
  a: string;
  shown: number;
}

/**
 * Demo answers. They are worded as forecasts and suggestions from the shop's own orders; Mitra
 * never promises an outcome. Matched by keywords in English, Telugu or Hindi.
 */
const ANSWERS: { keys: RegExp; a: string }[] = [
  { keys: /tomorrow|make|prep|రేపు|कल/i, a: "Tomorrow is a Sunday. My forecast is 80 to 95 orders, a little below Saturday. Suggestion: about 60 to 70 masala dosa and 55 to 65 plates of idli, with coffee for about 130. Last Sunday idli ran out at 10:50 am, so a little extra batter may help. This is a range, not a promise; rain or a holiday can move it." },
  { keys: /regular|stopped|coming|miss/i, a: "Three regulars haven't ordered in over two weeks: Ramesh Kumar (usually Saturday mornings), Fathima Begum and Arjun Menon. Two of them agreed to offers. If you want, open Regulars and approve a short note to them; nothing is sent until you tap Approve." },
  { keys: /coffee|price|charge|rate/i, a: "Filter coffee is ₹25 and goes with 9 in 10 breakfasts. Similar tiffin centres nearby charge ₹25 to ₹35. A suggestion: try ₹30 for two weeks as a test and compare. My estimate is ₹800 to ₹1,500 more a week if fewer than 1 in 10 people skip it, but the test is what tells you." },
  { keys: /sales|drop|down|sold|అమ్మకాలు|बिक्री/i, a: "This week sales were ₹68,600, about 6% below last week. Most of the gap was Tuesday and Wednesday evenings, when it rained. Mornings were up 3%. Idli sold out early on 3 days; you may have missed about 40 orders." },
  { keys: /busy|staff|hour|rush/i, a: "Your busiest stretch is 7:30 to 9:30 am, with a smaller peak from 7 to 8:30 pm. Suggestion: two people on the counter in the morning rush. On weekends the morning peak starts about 20 minutes earlier." },
  { keys: /best|top|item|popular/i, a: "Masala dosa brings in the most money, then filter coffee and idli. Ghee podi dosa sells less but has the best margin. Pesarattu is steady on weekdays and drops on weekends." }
];
const FALLBACK = "I can answer questions about your own sales, items, customers and busy hours. Try one of the questions below, or ask in Telugu, Hindi or English. I only look at your shop's orders, nothing from other shops.";

export function answerFor(q: string) {
  return ANSWERS.find((x) => x.keys.test(q))?.a ?? FALLBACK;
}

export function speakTelugu(text: string) {
  if (!("speechSynthesis" in window)) {
    toast("This browser can't read aloud. Try Chrome on Android.", { tone: "info" });
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "te-IN";
  window.speechSynthesis.speak(u);
  toast("Reading aloud in Telugu", { tone: "info" });
}

/** The conversation: questions go in, answers stream in word by word. */
export function useAsk() {
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const seq = useRef(0);
  const streaming = thread.some((t) => t.shown < t.a.split(" ").length);

  useEffect(() => {
    if (!streaming) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(
      () => setThread((list) => list.map((x) => (x.shown < x.a.split(" ").length ? { ...x, shown: reduce ? x.a.split(" ").length : x.shown + 1 } : x))),
      reduce ? 0 : 45
    );
    return () => window.clearTimeout(t);
  }, [thread, streaming]);

  const send = (text: string, spoken = false) => {
    const q = text.trim();
    if (!q) {
      toast("Type a question first, or tap the microphone.", { tone: "info" });
      return;
    }
    if (streaming) return;
    setDraft("");
    const id = ++seq.current;
    setThread((list) => [...list, { id, q, spoken, a: answerFor(q), shown: 0 }]);
  };

  const voice = () => {
    if (listening) return setListening(false);
    setListening(true);
    window.setTimeout(() => {
      setListening(false);
      send("రేపు ఏమి ఎంత తయారు చేయాలి?", true);
    }, 1800);
  };

  return { draft, setDraft, listening, thread, send, voice };
}

const tel = { fontFamily: "'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Telugu', sans-serif" };

export function AskThread({ items }: { items: Turn[] }) {
  const end = useRef<HTMLDivElement>(null);
  const last = items[items.length - 1];
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [last?.shown, items.length]);
  if (!items.length) return null;
  return (
    <div style={{ display: "grid", gap: "10px", marginTop: "10px" }} aria-live="polite">
      {items.map((t) => {
        const words = t.a.split(" ");
        const done = t.shown >= words.length;
        return (
          <div key={t.id} style={{ display: "grid", gap: "10px" }}>
            <div className="arrive" style={{ justifySelf: "end", maxWidth: "270px", background: "#000", color: "#fff", borderRadius: "16px 16px 4px 16px", padding: "10px 12px", overflowWrap: "anywhere" }}>
              {t.spoken && (
                <p style={{ fontSize: "12px", color: "#a6ada3", display: "flex", gap: "6px", alignItems: "center" }}>
                  <Icon name="mic" size={13} />
                  Spoken, 0:03
                </p>
              )}
              <span style={{ ...(t.spoken ? tel : {}), fontWeight: "500", fontSize: "16px" }}>{t.q}</span>
              {t.spoken && <p style={{ fontSize: "12px", color: "#a6ada3", marginTop: "2px" }}>What should I make tomorrow, and how much?</p>}
            </div>
            <div style={{ maxWidth: "330px", background: "#f2f4f0", borderRadius: "16px 16px 16px 4px", padding: "12px 14px", fontSize: "15px", lineHeight: "1.45" }} aria-busy={!done}>
              <p>
                {words.slice(0, t.shown).map((w, i) => (
                  <span key={i} className="ask-word">
                    {w}{" "}
                  </span>
                ))}
                {!done && <span className="caret" aria-hidden />}
              </p>
              {done && (
                <p className="muted" style={{ fontSize: "12px", marginTop: "8px" }}>
                  A forecast from your shop&apos;s orders, not a promise. Nothing from other shops.
                </p>
              )}
            </div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}
