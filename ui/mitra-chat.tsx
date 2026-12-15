"use client";

import { useEffect, useRef, useState } from "react";
import { Inp, Switch } from "@/ui/vm";
import { starters, type Asker } from "@/features/support/mitra";
import { useMitraChat } from "@/features/support/chat";

/** What goes to a person: the chat so far (the rules work Mitra's replies out again), an added note, and a device report. */
export interface Handoff {
  asked: string[];
  detail: string;
  device?: string;
}

const MINE = {
  console: { background: "#e7f8e5", color: "#000" },
  shop: { background: "#000", color: "#fff" }
} as const;

/**
 * Help's chat: Mitra answers from VyapaarMate's help, and hands the chat to a person from support
 * when it needs one or when asked. `onHandoff` sends it and returns true once it is sent.
 */
export function MitraChat({
  asker,
  tone,
  fromShop,
  deviceReport,
  onHandoff
}: {
  asker: Asker;
  tone: keyof typeof MINE;
  fromShop?: (question: string) => string | null;
  deviceReport?: () => string;
  onHandoff: (handoff: Handoff) => boolean;
}) {
  const { lines, ask, reset, asked, last } = useMitraChat(asker, fromShop);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [detail, setDetail] = useState("");
  const [attach, setAttach] = useState(true);
  const [tried, setTried] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lines.length]);

  const submit = (text = draft) => {
    if (!text.trim()) return;
    ask(text);
    setDraft("");
  };
  const detailBad = tried && !asked.length && detail.trim().length < 5;
  const send = () => {
    setTried(true);
    if (!asked.length && detail.trim().length < 5) return;
    const ok = onHandoff({ asked, detail: detail.trim(), ...(deviceReport && attach ? { device: deviceReport() } : {}) });
    if (!ok) return;
    reset();
    setSending(false);
    setDetail("");
    setTried(false);
  };

  if (sending)
    return (
      <div data-form="">
        <p className="d" style={{ fontSize: 24 }}>
          Send to a person
        </p>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
          {asked.length ? "VyapaarMate support gets this chat with Mitra's answers and replies in Help" : "A person from VyapaarMate support replies in Help"}
        </p>
        <label className="lbl" style={{ marginTop: 12 }}>
          {asked.length ? "Anything to add (optional)" : "What do you need help with"}
          <Inp multiline rows={3} value={detail} maxLength={1000} onChange={(e) => setDetail(e.target.value)} invalid={detailBad} data-autofocus />
        </label>
        {detailBad && (
          <p className="field-error" role="alert" style={{ marginTop: 4 }}>
            Write a few words about what you need
          </p>
        )}
        {deviceReport && (
          <label style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12, fontSize: 14 }}>
            <Switch on={attach} onChange={setAttach} label="Attach a device report" />
            <span>
              Attach a device report
              <span className="muted" style={{ display: "block", fontSize: 13 }}>
                Browser, version, connection and recent problems here; nothing personal
              </span>
            </span>
          </label>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
          <button type="button" className="btn signal" data-submit="" onClick={send}>
            Send to support
          </button>
          <button type="button" className="btn out" onClick={() => setSending(false)}>
            Back to Mitra
          </button>
        </div>
      </div>
    );

  return (
    <>
      <p className="d" style={{ fontSize: 24 }}>
        Ask Mitra
      </p>
      <div ref={scroller} style={{ display: "grid", gap: 8, marginTop: 12, maxHeight: "46dvh", overflowY: "auto" }} aria-live="polite">
        {lines.map((line, i) =>
          line.from === "me" ? (
            <p key={i} style={{ justifySelf: "end", maxWidth: "85%", padding: "8px 12px", borderRadius: 12, fontSize: 15, whiteSpace: "pre-wrap", overflowWrap: "anywhere", ...MINE[tone] }}>
              {line.text}
            </p>
          ) : (
            <div key={i} style={{ justifySelf: "start", maxWidth: "88%", padding: "8px 12px", borderRadius: 12, background: "#f2f4f0" }}>
              <p style={{ fontSize: 12, fontWeight: 600 }} className="leaf">
                Mitra
              </p>
              {line.text && <p style={{ fontSize: 15, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{line.text}</p>}
              {line.reply?.href && (
                <p style={{ fontSize: 14, marginTop: 4 }}>
                  <a href={line.reply.href} target="_blank" rel="noopener" style={{ fontWeight: 600 }}>
                    {line.reply.link ?? "Read the guide"}
                  </a>
                </p>
              )}
              {line.reply?.note && line.reply.handoff !== "none" && <p style={{ fontSize: 14, marginTop: line.text ? 8 : 0 }}>{line.reply.note}</p>}
              {line.reply && line.reply === last && line.reply.handoff !== "none" && (
                <button type="button" className={`btn ${line.reply.handoff === "now" ? "signal" : "out"}`} style={{ marginTop: 8 }} onClick={() => setSending(true)}>
                  Send to a person
                </button>
              )}
            </div>
          )
        )}
      </div>
      {lines.length === 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {starters(asker).map((s) => (
            <button key={s} type="button" className="btn out" style={{ height: 36, fontSize: 14, padding: "0 12px" }} onClick={() => submit(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }} data-enter="native">
        <Inp value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())} placeholder="Ask Mitra" aria-label="Your question" data-autofocus />
        <button type="button" className="btn signal" onClick={() => submit()}>
          Send
        </button>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
        Mitra answers from VyapaarMate&apos;s help, in English for now
        <button type="button" onClick={() => setSending(true)} style={{ marginLeft: 8, fontWeight: 600, color: "inherit", textDecoration: "underline", padding: 0, background: "none", border: 0, cursor: "pointer", font: "inherit" }}>
          Talk to a person
        </button>
      </p>
    </>
  );
}
