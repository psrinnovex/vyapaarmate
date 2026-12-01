"use client";

import { useRef, useState } from "react";
import { Act, Icon, Inp, Sheet, toast } from "@/ui/vm";
import { date } from "@/features/sync/format";
import { setLocal, useLocal, type LocalTicket } from "./shop-ops-store";
import { intoList, stamp, useRowNav, useSlash } from "./shop-ops";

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

const SEED: LocalTicket[] = [
  { id: "T-20488", subject: "Customer paid twice", at: 0, status: "Answered" },
  { id: "T-20311", subject: "Change shop name", at: 0, status: "Closed" }
];

const rowStyle = (last: boolean) => ({ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: last ? 0 : "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }) as const;

export function HelpLive() {
  const local = useLocal();
  const nav = useRowNav();
  const [query, setQuery] = useState("");
  const [guide, setGuide] = useState<Guide | null>(null);
  const [chat, setChat] = useState(false);
  const [ticket, setTicket] = useState<LocalTicket | null>(null);
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useSlash(search);

  const q = query.trim().toLowerCase();
  const match = (text: string) => !q || text.toLowerCase().includes(q);
  const guides = GUIDES.filter((g) => match(`${g.title} ${g.steps.join(" ")}`));
  const tickets = [...local.tickets, ...SEED].filter((t) => match(`${t.id} ${t.subject}`));

  const send = () => {
    setTried(true);
    if (message.trim().length < 5) return;
    const t: LocalTicket = { id: `T-${20500 + local.tickets.length + 1}`, subject: message.trim().slice(0, 60), at: stamp(), status: "Waiting" };
    setLocal((s) => ({ tickets: [t, ...s.tickets] }));
    setChat(false);
    setMessage("");
    setTried(false);
    toast(`Sent. Support replies here as ${t.id}, usually within 30 minutes.`, { tone: "ok" });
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
          <span style={{ fontSize: "13px", color: "#a6ada3" }}>Telugu, Kannada, Hindi or English. A person joins when you ask.</span>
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
        {guides.length > 0 && <p style={{ fontWeight: "700", marginTop: "16px" }}>Guides</p>}
        <div style={{ marginTop: "6px" }}>
          {guides.map((g, i) => (
            <div key={g.title} data-row="" tabIndex={i === 0 ? 0 : -1} role="button" aria-haspopup="dialog" onClick={() => setGuide(g)} style={rowStyle(i === guides.length - 1)}>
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
        {tickets.length > 0 && <p style={{ fontWeight: "700", marginTop: "16px" }}>Your tickets</p>}
        <div style={{ marginTop: "6px" }}>
          {tickets.map((t, i) => (
            <div key={t.id} data-row="" tabIndex={-1} role="button" aria-haspopup="dialog" onClick={() => setTicket(t)} style={rowStyle(i === tickets.length - 1)}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                {t.id} {t.subject}
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {t.status === "Waiting" ? "Sent, waiting for a reply" : t.status === "Answered" ? "Replied 1 h ago" : "Closed 12 Nov"}
                </span>
              </span>
              <span className={`chip${t.status === "Answered" ? " new" : t.status === "Waiting" ? " wait" : ""}`}>{t.status}</span>
            </div>
          ))}
        </div>
        {!guides.length && !tickets.length && (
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
              {guide.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 8 }} onClick={() => setGuide(null)}>
              Done
            </button>
          </>
        )}
      </Sheet>
      <Sheet open={!!ticket} onClose={() => setTicket(null)} label={ticket ? `Ticket ${ticket.id}` : "Ticket"} dialog>
        {ticket && (
          <>
            <p className="d" style={{ fontSize: 24 }}>
              {ticket.id} {ticket.subject}
            </p>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
              {ticket.at ? `Sent ${date(ticket.at)}` : "From your earlier chats"}
            </p>
            <div className="panel" style={{ padding: 14, marginTop: 12, fontSize: 15 }}>
              {ticket.status === "Waiting"
                ? "We have your message. A person from support replies here, in your language."
                : ticket.status === "Answered"
                  ? "Support: Refund the second payment from your UPI app, then add its reference in Payments to check. Reply here if it doesn't show."
                  : "Support: Your shop name is updated everywhere. Closing this ticket."}
            </div>
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 14 }} onClick={() => setTicket(null)}>
              Close
            </button>
          </>
        )}
      </Sheet>
      <Sheet open={chat} onClose={() => setChat(false)} label="Chat with support" dialog>
        <div data-form="">
          <p className="d" style={{ fontSize: 24 }}>
            Chat with support
          </p>
          <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
            Write in Telugu, Kannada, Hindi or English. Demo: messages stay in this browser.
          </p>
          <label className="lbl" style={{ marginTop: 12 }}>
            Your question
            <Inp multiline rows={4} value={message} onChange={(e) => setMessage(e.target.value)} invalid={tried && message.trim().length < 5} aria-describedby={tried && message.trim().length < 5 ? "chat-err" : undefined} />
          </label>
          {tried && message.trim().length < 5 && (
            <p className="field-error" role="alert" id="chat-err" style={{ marginTop: 6 }}>
              Write a few words about what went wrong.
            </p>
          )}
          <button type="button" className="btn signal" data-submit="" style={{ width: "100%", marginTop: 14 }} onClick={send}>
            Send
          </button>
        </div>
      </Sheet>
    </div>
  );
}
