"use client";

import { useMemo, useRef, useState } from "react";
import { Act, Icon, Inp, Sheet, Switch, toast } from "@/ui/vm";
import { date, time } from "@/features/sync/format";
import { Flash, useClient, useSnapshot } from "@/features/sync/react";
import type { Ticket } from "@/features/sync/model";
import { webReporter } from "@/features/ops/web-reporter";
import { intoList, OwnerSync, SHOP_ID, useRowNav, useSlash } from "./shop-ops";

interface Guide {
  title: string;
  length: string;
  steps: string[];
}

const GUIDES: Guide[] = [
  {
    title: "Take your first order",
    length: "3 min video",
    steps: ["Keep the counter screen open; new orders ring and show at the top.", "Tap Accept order (or press A on a computer). The customer gets a WhatsApp update.", "When it's ready, tap Mark ready. Tap Picked up when they collect it."]
  },
  {
    title: "Confirm UPI payments with Received",
    length: "2 min read",
    steps: ["Money goes straight to your bank; VyapaarMate never holds it.", "When your soundbox or bank app shows the amount, open Money and tap Received.", "Not there yet? Tap Not yet. At closing, Payments to check shows anything left."]
  },
  {
    title: "Print the QR standee",
    length: "2 min read",
    steps: ["Open QR and share kit.", "Choose the standee size and print it on thick paper.", "Customers scan it to open your shop page and order."]
  },
  {
    title: "Add a staff member",
    length: "1 min read",
    steps: ["Open Staff and roles and tap Add.", "Choose what they can do: cashier, manager or kitchen.", "They pick a 4-digit PIN for the counter screen."]
  }
];

const rowStyle = (last: boolean) => ({ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: last ? 0 : "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }) as const;

const STATUS: Record<Ticket["status"], { text: string; cls: string }> = {
  OPEN: { text: "With support", cls: "wait" },
  WAITING: { text: "Replied", cls: "new" },
  RESOLVED: { text: "Closed", cls: "" }
};

/** The browser and screen in plain words, without anything personal. */
function deviceWords() {
  if (typeof navigator === "undefined") return "Unknown device";
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "another system";
  return `${browser} on ${os}, screen ${window.innerWidth} x ${window.innerHeight}`;
}

/** What support sees with a question: device, version, connection and the last problems here. */
function deviceReport(status: string, pending: number) {
  const connection = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  const lines = [
    `Website: ${deviceWords()}`,
    `Version: ${(process.env.NEXT_PUBLIC_RELEASE_COMMIT ?? "local").slice(0, 12)}`,
    `Connection: ${navigator.onLine ? "online" : "offline"}${connection ? ` (${connection})` : ""}, sync ${status}${pending ? `, ${pending} changes waiting to send` : ""}`,
    `Page before help: ${document.referrer ? new URL(document.referrer).pathname : "not known"}`
  ];
  const recent = webReporter()?.recentIssues() ?? [];
  if (recent.length) {
    lines.push("Problems on this device:");
    for (const issue of recent.slice(-5)) lines.push(`- ${time(issue.at)} ${issue.message}${issue.place ? ` (${issue.place})` : ""}`);
  } else lines.push("No problems recorded on this device");
  return lines.join("\n");
}

export function HelpLive() {
  return (
    <OwnerSync>
      <Help />
    </OwnerSync>
  );
}

function Help() {
  const { world, status, pending } = useSnapshot();
  const client = useClient();
  const nav = useRowNav();
  const [query, setQuery] = useState("");
  const [guide, setGuide] = useState<Guide | null>(null);
  const [chat, setChat] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attach, setAttach] = useState(true);
  const [reply, setReply] = useState("");
  const [tried, setTried] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useSlash(search);

  const q = query.trim().toLowerCase();
  const match = (text: string) => !q || text.toLowerCase().includes(q);
  const guides = GUIDES.filter((g) => match(`${g.title} ${g.steps.join(" ")}`));
  const tickets = useMemo(
    () =>
      Object.values(world.tickets)
        .filter((t) => t.shopId === SHOP_ID && !t.phone)
        .sort((a, b) => (b.thread?.at(-1)?.at ?? b.at) - (a.thread?.at(-1)?.at ?? a.at)),
    [world.tickets]
  );
  const shown = tickets.filter((t) => match(`${t.subject} ${t.thread?.map((m) => m.text).join(" ") ?? ""}`));
  const ticket = openId ? (world.tickets[openId] ?? null) : null;
  const subjectBad = tried && subject.trim().length < 3;
  const messageBad = tried && message.trim().length < 5;

  const send = () => {
    setTried(true);
    if (subject.trim().length < 3 || message.trim().length < 5) return;
    const result = client.mutate("ticket.ask", { shopId: SHOP_ID, subject: subject.trim(), detail: message.trim(), ...(attach ? { device: deviceReport(status, pending.length) } : {}) });
    if (!result.ok) return;
    setChat(false);
    setSubject("");
    setMessage("");
    setTried(false);
    setOpenId(`tk_${result.id}`);
    toast("Sent. A person from support replies here, usually within 30 minutes", { tone: "ok" });
  };

  const answer = () => {
    if (!ticket || !reply.trim()) return;
    if (client.mutate("ticket.reply", { ticketId: ticket.id, text: reply.trim() }).ok) setReply("");
  };

  return (
    <div className="ops">
      <Act
        className="night"
        onClick={() => setChat(true)}
        style={{ display: "flex", gap: "12px", alignItems: "center", borderRadius: "14px", padding: "14px", marginTop: "8px", textDecoration: "none", color: "#fff" }}
      >
        <Icon name="chat" size={24} />
        <span style={{ flex: "1" }}>
          <b>Chat with support</b>
          <br />
          <span style={{ fontSize: "13px", color: "#a6ada3" }}>Telugu, Kannada, Hindi or English. A person replies here.</span>
        </span>
      </Act>
      <Inp
        ref={search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => intoList(e, list)}
        placeholder="Search help"
        aria-label="Search help"
        title="Search (/)"
        style={{ marginTop: "14px", gap: "10px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
        pre={<Icon name="search" size={20} />}
      />
      <div ref={list} onKeyDown={nav}>
        {shown.length > 0 && <p style={{ fontWeight: "600", marginTop: "16px" }}>Your questions</p>}
        <div style={{ marginTop: "6px" }}>
          {shown.map((t, i) => {
            const last = t.thread?.at(-1);
            const chip = STATUS[t.status];
            return (
              <div key={t.id} data-row="" tabIndex={i === 0 ? 0 : -1} role="button" aria-haspopup="dialog" onClick={() => setOpenId(t.id)} style={rowStyle(i === shown.length - 1)}>
                <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35", minWidth: 0 }}>
                  {t.subject}
                  <br />
                  <span className="muted" style={{ fontSize: "14px" }}>
                    {last ? `${last.by === "team" ? "Support" : "You"}, ${date(last.at)} ${time(last.at)}` : `Sent ${date(t.at)}`}
                  </span>
                </span>
                <Flash id={t.id}>
                  <span className={`chip ${chip.cls}`}>{chip.text}</span>
                </Flash>
              </div>
            );
          })}
        </div>
        {guides.length > 0 && <p style={{ fontWeight: "600", marginTop: "16px" }}>Guides</p>}
        <div style={{ marginTop: "6px" }}>
          {guides.map((g, i) => (
            <div key={g.title} data-row="" tabIndex={!shown.length && i === 0 ? 0 : -1} role="button" aria-haspopup="dialog" onClick={() => setGuide(g)} style={rowStyle(i === guides.length - 1)}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                {g.title}
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {g.length}
                </span>
              </span>
            </div>
          ))}
        </div>
        {!guides.length && !shown.length && (
          <p style={{ marginTop: 16 }}>
            Nothing matches “{query.trim()}”.{" "}
            <Act onClick={() => setChat(true)} style={{ fontWeight: 600 }}>
              Ask support instead
            </Act>
          </p>
        )}
      </div>
      <Sheet open={!!guide} onClose={() => setGuide(null)} label={guide?.title ?? "Guide"} dialog>
        {guide && (
          <>
            <p className="d" style={{ fontSize: 24 }}>
              {guide.title}
            </p>
            <ol style={{ marginTop: 12, paddingLeft: 22, display: "grid", gap: 8 }}>
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 8 }} onClick={() => setGuide(null)}>
              Done
            </button>
          </>
        )}
      </Sheet>
      <Sheet open={!!ticket} onClose={() => setOpenId(null)} label={ticket ? ticket.subject : "Question"} dialog>
        {ticket && (
          <>
            <p style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className={`chip ${STATUS[ticket.status].cls}`}>{STATUS[ticket.status].text}</span>
              <span className="muted" style={{ fontSize: 13 }}>
                Sent {date(ticket.at)}
              </span>
            </p>
            <p className="d" style={{ fontSize: 24, marginTop: 8, overflowWrap: "anywhere" }}>
              {ticket.subject}
            </p>
            <div style={{ display: "grid", gap: 8, marginTop: 12, maxHeight: "46dvh", overflowY: "auto" }} aria-live="polite">
              {(ticket.thread ?? []).map((m, i) => {
                const mine = m.by !== "team";
                return (
                  <div key={i} style={{ maxWidth: "88%", marginLeft: mine ? "auto" : 0, background: mine ? "#e7f8e5" : "#f2f4f0", borderRadius: 12, padding: "10px 12px" }}>
                    <p style={{ fontSize: 12, fontWeight: 600 }} className={mine ? "leaf" : undefined}>
                      {mine ? "You" : m.name}, {time(m.at)}
                    </p>
                    <p style={{ fontSize: 15, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</p>
                  </div>
                );
              })}
              {ticket.status === "OPEN" && (
                <p className="muted" style={{ fontSize: 13 }}>
                  Support has your message. Their reply shows here the moment they send it
                </p>
              )}
            </div>
            <label className="lbl" style={{ marginTop: 12 }}>
              {ticket.status === "RESOLVED" ? "Write to open it again" : "Reply"}
              <Inp
                multiline
                rows={2}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    answer();
                  }
                }}
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
              <button type="button" className="btn signal" onClick={answer} aria-disabled={!reply.trim()}>
                Send
              </button>
              <button type="button" className="btn out" onClick={() => setOpenId(null)}>
                Close
              </button>
            </div>
          </>
        )}
      </Sheet>
      <Sheet open={chat} onClose={() => setChat(false)} label="Chat with support" dialog>
        <div data-form="">
          <p className="d" style={{ fontSize: 24 }}>
            Chat with support
          </p>
          <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
            Write in Telugu, Kannada, Hindi or English
          </p>
          <label className="lbl" style={{ marginTop: 12 }}>
            In a few words
            <Inp type="text" value={subject} maxLength={80} placeholder="Payments not showing" onChange={(e) => setSubject(e.target.value)} invalid={subjectBad} />
          </label>
          {subjectBad && (
            <p className="field-error" role="alert" style={{ marginTop: 6 }}>
              Say in a few words what you need help with
            </p>
          )}
          <label className="lbl" style={{ marginTop: 12 }}>
            What happened
            <Inp multiline rows={4} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} invalid={messageBad} />
          </label>
          {messageBad && (
            <p className="field-error" role="alert" style={{ marginTop: 6 }}>
              Write a few words about what went wrong
            </p>
          )}
          <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, fontSize: 14 }}>
            <Switch on={attach} onChange={setAttach} label="Attach a device report" />
            <span>
              Attach a device report
              <span className="muted" style={{ display: "block", fontSize: 13 }}>
                Browser, version, connection and recent problems here; nothing personal
              </span>
            </span>
          </label>
          <button type="button" className="btn signal" data-submit="" style={{ width: "100%", marginTop: 14 }} onClick={send}>
            Send
          </button>
        </div>
      </Sheet>
    </div>
  );
}
