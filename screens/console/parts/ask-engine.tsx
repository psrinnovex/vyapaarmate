"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { askMitra, MitraError, speechLang } from "@/features/mitra/client";
import { BASIS, FALLBACK, type MitraAnswer } from "@/features/mitra/answer";
import { replyTo, welcome, type Here } from "@/features/mitra/converse";
import type { Topic } from "@/features/mitra/understand";
import { BUSINESS } from "@/features/sync/business";
import { useNow, useSnapshot } from "@/features/sync/react";
import { useLang } from "@/features/i18n/store";
import { syncMode } from "@/features/sync/runtime";
import Link from "@/ui/link";
import { Icon, toast } from "@/ui/vm";

export interface Turn {
  id: number;
  q: string;
  spoken?: boolean;
  /** The English of the demo's spoken sample question. */
  gloss?: string;
  a: string;
  shown: number;
  /** Waiting for Mitra's answer from the server. */
  pending?: boolean;
  /** What the answer rests on (server answers). */
  basis?: string;
  /** A message about Mitra itself (a limit, or Mitra unreachable), not an answer about the shop. */
  notice?: boolean;
  /** What was answered ("Sales this week"), so a misread question shows at once. */
  title?: string;
  /** The main figure in Telugu or Hindi, for a question asked in that language. */
  local?: string;
  /** Mitra's own reply to small talk (hello, thanks), with nothing about the shop in it. */
  chat?: boolean;
  /** What a numbers answer was about, so "and yesterday?" can ask it again. */
  topic?: Topic | null;
  /** An answer from VyapaarMate's help: a guide to read, and whether a person may be needed. */
  help?: { href?: string; link?: string; person: boolean };
}

/** A numbers answer from the shop's own records, as a turn. */
const fromRecords = (a: MitraAnswer): Partial<Turn> => ({ a: a.text, title: a.title, local: a.local, basis: BASIS[a.kind], topic: a.topic });

/** What Mitra says from its help. */
export const HELP_BASIS = "From VyapaarMate's own help, on this device.";

/** An answer worked out here, from the shop's records or from VyapaarMate's help, as a turn. */
const fromHere = (h: Here): Partial<Turn> =>
  h.kind === "local" ? fromRecords(h.answer) : { a: h.text, title: h.title, basis: HELP_BASIS, help: { href: h.href, link: h.link, person: h.person } };

/** Messages the server or the browser says as they are: a plan limit, Mitra switched off, no internet. */
const SAID = new Set([0, 429, 503]);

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

/** Reads an answer aloud in the language it is written in. */
export function speakAnswer(text: string, fallback: string) {
  if (!("speechSynthesis" in window)) {
    toast("This browser can't read aloud. Try Chrome on Android.", { tone: "info" });
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speechLang(text, fallback);
  window.speechSynthesis.speak(u);
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/** The browser's speech-to-text (Chrome and Edge, Safari 14.1 and later), if it has one. */
function recognition(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const words = (a: string) => a.split(" ");

/**
 * The conversation: questions go in, answers stream in word by word. The shared engine
 * (features/mitra/converse.ts, the same as the phone's) answers small talk and questions about the
 * shop's numbers in the browser, from its own records: exact counts and money, forecasts as ranges.
 * A question that needs thinking, or that it doesn't place, goes to the server (server/mitra) and
 * its language model. Voice uses the browser's speech-to-text in the app's language.
 */
export function useAsk() {
  const remote = syncMode() === "remote";
  const { world } = useSnapshot();
  const shopKind = world.shops[BUSINESS]?.kind;
  const lang = useLang();
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const [left, setLeft] = useState<number | null | undefined>(undefined);
  // Mitra's first message: worked out once the page is open (the clock is 0 before), from the shop's records.
  const clock = useNow(60_000);
  const opening = useMemo(() => (clock ? welcome({ world, shopId: BUSINESS, now: clock }, lang) : ""), [clock, world, lang]);
  const seq = useRef(0);
  const latest = useRef<Turn[]>([]);
  const ear = useRef<Recognition | null>(null);
  const streaming = thread.some((t) => !t.pending && t.shown < words(t.a).length);
  const busy = streaming || thread.some((t) => t.pending);

  useEffect(() => {
    latest.current = thread;
  }, [thread]);

  useEffect(() => () => ear.current?.stop(), []);

  useEffect(() => {
    if (!streaming) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(
      () => setThread((list) => list.map((x) => (!x.pending && x.shown < words(x.a).length ? { ...x, shown: reduce ? words(x.a).length : x.shown + 1 } : x))),
      reduce ? 0 : 45
    );
    return () => window.clearTimeout(t);
  }, [thread, streaming]);

  const settle = (id: number, change: Partial<Turn>) => setThread((list) => list.map((x) => (x.id === id ? { ...x, ...change, pending: false } : x)));

  const send = (text: string, spoken = false) => {
    const q = text.trim();
    if (!q) {
      toast("Type a question first, or tap the microphone", { tone: "info" });
      return;
    }
    const now = latest.current;
    if (now.some((t) => t.pending || t.shown < words(t.a).length)) return;
    setDraft("");
    const id = ++seq.current;
    const gloss = spoken && !remote ? "What should I make tomorrow, and how much?" : undefined;
    const answered = now.filter((t) => !t.pending && !t.notice && !t.chat);
    const prior = answered[answered.length - 1];
    const reply = replyTo(q, { world, shopId: BUSINESS, now: Date.now() }, { remote, last: prior ? { topic: prior.topic, answer: prior.a } : null });
    // Small talk and questions about the shop's numbers are answered here, with no network and no limit.
    if (reply.kind === "chat") {
      setThread((list) => [...list, { id, q, spoken, gloss, a: reply.text, chat: true, shown: 0 }]);
      return;
    }
    if (reply.kind === "local" || reply.kind === "help") {
      setThread((list) => [...list, { id, q, spoken, gloss, ...fromHere(reply), shown: 0 } as Turn]);
      return;
    }
    if (reply.kind === "none") {
      setThread((list) => [...list, { id, q, spoken, gloss, a: FALLBACK, shown: words(FALLBACK).length, notice: true }]);
      return;
    }
    const history = answered.map((t) => ({ q: t.q, a: t.a }));
    setThread((list) => [...list, { id, q, spoken, a: "", shown: 0, pending: true }]);
    askMitra(q, history)
      .then((r) => {
        setLeft(r.left);
        settle(id, { a: r.answer, basis: r.basis });
      })
      // The numbers answer when there is one; otherwise a limit or an outage said as it is, or what Mitra can always answer.
      .catch((e: MitraError) => {
        if (reply.fallback) return settle(id, { ...fromHere(reply.fallback), shown: 0 });
        const a = SAID.has(e.status) ? e.message : FALLBACK;
        settle(id, { a, notice: true, shown: words(a).length });
      });
  };

  const voice = () => {
    if (!remote) {
      if (listening) return setListening(false);
      setListening(true);
      window.setTimeout(() => {
        setListening(false);
        send("రేపు ఏమి ఎంత తయారు చేయాలి?", true);
      }, 1800);
      return;
    }
    if (ear.current) {
      ear.current.stop();
      return;
    }
    const Ear = recognition();
    if (!Ear) {
      toast("This browser can't listen. Use the microphone on your keyboard, or type your question", { tone: "info" });
      return;
    }
    const r = new Ear();
    r.lang = lang === "en" ? "en-IN" : `${lang}-IN`;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript?.trim();
      if (heard) send(heard, true);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("Allow the microphone for this site to ask by voice", { tone: "info" });
      else if (e.error === "no-speech") toast("Mitra didn't hear anything. Tap the microphone and speak", { tone: "info" });
      else if (e.error !== "aborted") toast("Mitra couldn't hear that. Try again, or type your question", { tone: "info" });
    };
    r.onend = () => {
      ear.current = null;
      setListening(false);
    };
    ear.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      ear.current = null;
      setListening(false);
    }
  };

  return { draft, setDraft, listening, thread, send, voice, busy, remote, left, lang, shopKind, opening };
}

export const tel = { fontFamily: "'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Telugu', sans-serif" };

export const indic = (t: string) => /[\u0900-\u0DFF]/.test(t);

export function AskThread({ items, lang = "en" }: { items: Turn[]; lang?: string }) {
  const end = useRef<HTMLDivElement>(null);
  const last = items[items.length - 1];
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [last?.shown, last?.pending, items.length]);
  if (!items.length) return null;
  return (
    <div style={{ display: "grid", gap: "10px", marginTop: "10px" }} aria-live="polite">
      {items.map((t) => {
        const list = words(t.a);
        const done = !t.pending && t.shown >= list.length;
        return (
          <div key={t.id} style={{ display: "grid", gap: "10px" }}>
            <div className="arrive" style={{ justifySelf: "end", maxWidth: "270px", background: "#000", color: "#fff", borderRadius: "16px 16px 4px 16px", padding: "10px 12px", overflowWrap: "anywhere" }}>
              {t.spoken && (
                <p style={{ fontSize: "12px", color: "#a6ada3", display: "flex", gap: "6px", alignItems: "center" }}>
                  <Icon name="mic" size={13} />
                  {t.gloss ? "Spoken, 0:03" : "Spoken"}
                </p>
              )}
              <span style={{ ...(indic(t.q) ? tel : {}), fontWeight: "500", fontSize: "16px" }}>{t.q}</span>
              {t.gloss && <p style={{ fontSize: "12px", color: "#a6ada3", marginTop: "2px" }}>{t.gloss}</p>}
            </div>
            <div style={{ maxWidth: "330px", background: "#f2f4f0", borderRadius: "16px 16px 16px 4px", padding: "12px 14px", fontSize: "15px", lineHeight: "1.45" }} aria-busy={!done}>
              {t.title && (
                <p className="muted" style={{ fontSize: "12px", marginBottom: "4px" }}>
                  {t.title}
                </p>
              )}
              {t.local && <p style={{ ...tel, fontSize: "17px", fontWeight: "500", marginBottom: "4px" }}>{t.local}</p>}
              <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere", ...(indic(t.a) ? tel : {}) }}>
                {t.pending && <span className="sr-only">Mitra is looking at your shop</span>}
                {list.slice(0, t.shown).map((w, i) => (
                  <span key={i} className="ask-word">
                    {w}{" "}
                  </span>
                ))}
                {!done && <span className="caret" aria-hidden />}
              </p>
              {done && !t.notice && !t.chat && (
                <p className="muted" style={{ fontSize: "12px", marginTop: "8px" }}>
                  {t.basis ?? BASIS.none}
                </p>
              )}
              {done && t.help && (t.help.href || t.help.person) && (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
                  {t.help.href && (
                    <a className="chip" href={t.help.href} target="_blank" rel="noopener">
                      {t.help.link ?? "Read the guide"}
                    </a>
                  )}
                  {t.help.person && (
                    <Link className="chip" href="/console/help">
                      Open Help
                    </Link>
                  )}
                </div>
              )}
              {done && t.basis && (
                <button type="button" className="chip" style={{ marginTop: "8px" }} onClick={() => speakAnswer(t.local ?? t.a, lang === "en" ? "en-IN" : `${lang}-IN`)}>
                  <Icon name="speaker" size={14} />
                  Listen
                </button>
              )}
            </div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}
