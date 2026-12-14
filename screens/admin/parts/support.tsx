"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { useMemo, useState } from "react";
import { Act, Inp, toast } from "@/ui/vm";
import { useClient, useNow, useSnapshot } from "@/features/sync/react";
import { ago, inr, time } from "@/features/sync/format";
import { statusWord, type Order, type World } from "@/features/sync/model";
import { billingOf, HOUR, MIN, PLAN_LABEL, type Msg, type TicketStatus } from "./data";
import { Arrive, Chip, ChoiceSheet, dm, enterSends, KV, left, useRowNav } from "./kit";
import { useReady, useTickets, type TicketRow } from "./live";
import { audit, newId, update, useAdmin } from "./store";

const first = (name: string) => name.replace(/^Dr\.\s*/, "").split(" ")[0];

function orderFor(world: World, t: TicketRow): Order | null {
  if (t.linkedOrder && world.orders[t.linkedOrder]) return world.orders[t.linkedOrder];
  if (!t.meta.orderToken || !t.shopId) return null;
  return Object.values(world.orders).find((o) => o.shopId === t.shopId && o.token === t.meta.orderToken) ?? null;
}

function seedThread(t: TicketRow, order: Order | null): Msg[] {
  const amount = order ? inr(order.total) : "₹1,046";
  switch (t.id) {
    case "t_1":
      return [
        { id: "s1", kind: "them", who: t.from, after: 0, text: `A customer says she paid ${amount} twice. I see only one Received tap in the app.` },
        { id: "s2", kind: "us", who: "You", after: 14, text: `Payments go straight to your UPI ID, so we cannot see your bank. Please check your bank app for two credits of ${amount}${order ? ` around ${time(order.createdAt)}` : ""}. If both are there, refund one from your UPI app and mark it here.` },
        { id: "s3", kind: "card", who: "", after: 14, text: "" }
      ];
    case "t_2":
      return [
        { id: "s1", kind: "them", who: t.from, after: 0, text: "How do I block Sunday slots? We are closed on Sundays from next week." },
        { id: "s2", kind: "us", who: "You", after: 25, text: "Open Bookings, then Staff hours, and switch Sunday off for everyone. Tell us if any Sunday slot still shows." }
      ];
    case "t_3":
      return [{ id: "s1", kind: "them", who: t.from, after: 0, text: "Can we get a WhatsApp template for delivery delays? Rain is slowing our riders today." }];
    case "T-2291":
      return [
        { id: "s1", kind: "them", who: t.from, after: 0, text: "I paid ₹174.30 at 12:40 but the app said waiting for the shop for 15 minutes. Ref 433912877001." },
        { id: "s2", kind: "assistant", who: "Support assistant", after: 0, text: "Thanks, Kavya. I've asked Sri Sai Tiffins to check their bank app for that reference." },
        { id: "s3", kind: "note", who: "Sravani", after: 6, text: "Shop confirmed at 12:41 via Received; customer app showed it late because of her network. No money issue." }
      ];
    case "t_k88":
      return [
        { id: "s1", kind: "them", who: t.from, after: 0, text: "My order #88 at Spice Box shows handed over but I never got it. I paid ₹240 by UPI." },
        { id: "s2", kind: "assistant", who: "Support assistant", after: 0, text: "Sorry, Kavya. We have logged this as a complaint and will reply within 48 hours." }
      ];
    default:
      return [{ id: "s1", kind: "them", who: t.from, after: 0, text: t.subject }];
  }
}

function useThread(t: TicketRow | null) {
  const world = useSnapshot().world;
  const admin = useAdmin();
  if (!t) return { order: null, messages: [] as (Msg & { at: number })[] };
  const order = orderFor(world, t);
  const notes = (admin.thread[t.id] ?? []).filter((m) => !t.thread || m.kind === "note").map((m) => ({ ...m, at: m.at ?? 0 }));
  // A real ticket shows its synced conversation (the team's internal notes stay on this computer).
  const said = t.thread
    ? t.thread.map((m, i): Msg & { at: number } => ({ id: `th${i}`, kind: m.by === "team" ? "us" : m.by === "mitra" ? "assistant" : "them", who: m.by === "mitra" ? "Mitra, from help" : m.name || t.from, text: m.text, at: m.at }))
    : seedThread(t, order).map((m) => ({ ...m, at: t.at + (m.after ?? 0) * MIN }));
  const messages = [...said, ...notes].sort((a, b) => a.at - b.at);
  return { order, messages };
}

function due(t: TicketRow, now: number) {
  if (t.status === "RESOLVED") return { text: "Resolved", tone: "ok" };
  const ms = t.at + t.meta.dueHours * HOUR - now;
  return { text: `${left(ms)} left`, tone: ms < 4 * HOUR ? "bad" : ms < 24 * HOUR ? "wait" : "" };
}

/** Ticket actions shared by the inbox and the ticket page. */
function useTicketActions() {
  const client = useClient();
  const setStatus = (t: TicketRow, status: TicketStatus) => {
    if (t.local) update((s) => ({ ...s, tickets: { ...s.tickets, [t.id]: { ...s.tickets[t.id], status } } }));
    else if (t.status !== status) {
      const res = client.mutate("ticket.status", { ticketId: t.id, status });
      if (!res.ok) return false;
    }
    return true;
  };
  const post = (t: TicketRow, kind: "us" | "note", text: string) => {
    const msg: Msg = { id: newId(), kind, who: kind === "us" ? "You" : "Admin", text, at: Date.now() };
    update((s) => ({ ...s, thread: { ...s.thread, [t.id]: [...(s.thread[t.id] ?? []), msg] } }));
  };
  return {
    reply(t: TicketRow, text: string, resolve = false) {
      if (t.local) {
        post(t, "us", text);
        setStatus(t, resolve ? "RESOLVED" : "WAITING");
      } else {
        // The reply reaches the shop or customer live, with a phone notification.
        if (!client.mutate("ticket.reply", { ticketId: t.id, text }).ok) return;
        if (resolve) client.mutate("ticket.status", { ticketId: t.id, status: "RESOLVED" });
      }
      audit(resolve ? "Replied and resolved ticket" : "Replied to ticket", t.meta.ref, "ticket");
      toast(resolve ? `Reply sent to ${first(t.from)} and ${t.meta.ref} resolved.` : `Reply sent to ${first(t.from)} on ${t.meta.channel.includes("WhatsApp") ? "WhatsApp" : "the app"}.`, { tone: "ok" });
    },
    note(t: TicketRow, text: string) {
      post(t, "note", text);
      audit("Added internal note", t.meta.ref, "ticket");
      toast("Internal note added. Only the team sees it.", { tone: "ok" });
    },
    resolve(t: TicketRow) {
      if (!setStatus(t, "RESOLVED")) return;
      audit("Resolved ticket", t.meta.ref, "ticket");
      toast(`${t.meta.ref} resolved`, { tone: "ok" });
    },
    reopen(t: TicketRow) {
      if (!setStatus(t, "OPEN")) return;
      audit("Reopened ticket", t.meta.ref, "ticket");
      toast(`${t.meta.ref} is open again`, { tone: "info" });
    },
    assign(t: TicketRow, who: string | null) {
      update((s) => ({ ...s, tickets: { ...s.tickets, [t.id]: { ...s.tickets[t.id], assignee: who } } }));
      audit(who ? "Assigned ticket" : "Unassigned ticket", who ? `${t.meta.ref} to ${who === "Admin" ? "themselves" : who}` : t.meta.ref, "ticket");
      toast(who ? `${t.meta.ref} assigned to ${who === "Admin" ? "you" : who}.` : `${t.meta.ref} is unassigned.`, { tone: "ok" });
    }
  };
}

function Bubble({ m, variant, order, t }: { m: Msg & { at: number }; variant: "inbox" | "ticket"; order: Order | null; t: TicketRow }) {
  const world = useSnapshot().world;
  if (m.kind === "card") {
    const shop = order ? world.shops[order.shopId] : null;
    return (
      <div className="card" style={{ padding: "12px 14px", fontSize: "14px", maxWidth: "520px" }}>
        <b>Order #{order?.token ?? t.meta.orderToken} timeline</b>
        <br />
        {order && shop
          ? order.steps.map((s) => `${time(s.at)} ${s.status === "NEW" ? "placed" : statusWord(shop.kind, s.status, order.type).toLowerCase()}`).join(", ")
          : "11:48 am placed, 11:49 am accepted, 11:52 am payment marked received by Rakesh (owner phone), 12:10 pm picked up."}
      </div>
    );
  }
  const mine = m.kind !== "them";
  const bg = m.kind === "note" ? "#fff1d6" : mine ? "#e7f8e5" : "#f2f4f0";
  if (variant === "inbox")
    return (
      <div className={mine ? "adm-thread" : "panel adm-thread"} style={{ padding: "12px 14px", maxWidth: "520px", ...(mine ? { marginLeft: "auto", borderRadius: "14px", background: bg } : null) }}>
        <p style={{ fontSize: "13px" }} className={m.kind === "us" ? "leaf" : "muted"}>
          {m.kind === "note" ? `Internal note, ${m.who}` : m.who}, {time(m.at)}
        </p>
        <p style={{ fontSize: "15px", whiteSpace: "pre-wrap" }}>{m.text}</p>
      </div>
    );
  return (
    <div className="adm-thread" style={{ maxWidth: "560px", margin: mine ? "10px 0 0 auto" : "10px 0 0 0", background: bg, borderRadius: "14px", padding: "12px 14px" }}>
      <p style={{ fontSize: "13px", fontWeight: "600" }}>
        {m.kind === "note" ? `Internal note, ${m.who}` : m.who} <span className="muted" style={{ fontWeight: "400" }}>{time(m.at)}</span>
      </p>
      <p style={{ fontSize: "15px", marginTop: "4px", whiteSpace: "pre-wrap" }}>{m.text}</p>
    </div>
  );
}

function Thread({ t, variant }: { t: TicketRow; variant: "inbox" | "ticket" }) {
  const { order, messages } = useThread(t);
  return (
    <AnimatePresence initial={false}>
      {messages.map((m) => (
        <Arrive key={m.id}>
          <Bubble m={m} variant={variant} order={order} t={t} />
        </Arrive>
      ))}
    </AnimatePresence>
  );
}

const TEAM_PICK = ["Admin", "Sravani", "Manjunath", "Pooja"];

function AssignSheet({ t, open, onClose }: { t: TicketRow; open: boolean; onClose: () => void }) {
  const actions = useTicketActions();
  const admin = useAdmin();
  const names = admin.base ? admin.team.map((m) => m.name) : TEAM_PICK;
  return (
    <ChoiceSheet
      open={open}
      onClose={onClose}
      title={`Assign ${t.meta.ref}`}
      value={t.assignee ?? "nobody"}
      onPick={(v) => actions.assign(t, v === "nobody" ? null : v)}
      options={[...names.map((n) => ({ value: n, label: n === "Admin" ? "Me (Admin)" : n })), { value: "nobody", label: "Nobody" }]}
    />
  );
}

/** The reply box: Enter sends, Shift+Enter makes a new line. */
function Composer({ t, initial, placeholder, label, variant }: { t: TicketRow; initial: string; placeholder: string; label?: string; variant: "inbox" | "ticket" }) {
  const router = useRouter();
  const actions = useTicketActions();
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const send = (mode: "reply" | "note" | "resolve") => {
    const clean = text.trim();
    if (!clean) {
      setError(mode === "note" ? "Write the note first." : "Write a reply first.");
      return;
    }
    if (mode === "note") actions.note(t, clean);
    else actions.reply(t, clean, mode === "resolve");
    setText("");
    setError("");
    if (mode === "resolve") router.push("/admin/support", { transitionTypes: ["nav-back"] });
  };
  const box = (
    <Inp
      value={text}
      placeholder={placeholder}
      aria-label={label ?? placeholder}
      invalid={!!error}
      onChange={(e) => {
        setText(e.target.value);
        if (error) setError("");
      }}
      onKeyDown={enterSends(() => send("reply"))}
      multiline
      style={variant === "inbox" ? { height: "80px", alignItems: "flex-start", padding: "12px" } : { height: "96px", alignItems: "flex-start" }}
    />
  );
  const err = error && <p className="field-error" role="alert" style={{ marginTop: 6 }}>{error}</p>;
  if (variant === "inbox")
    return (
      <div style={{ marginTop: "auto", paddingTop: "16px" }}>
        {box}
        {err}
        <div style={{ display: "flex", gap: "8px", marginTop: "8px", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button className="btn ghost sm" type="button" onClick={() => send("note")}>Add internal note</button>
          {t.status === "RESOLVED" ? (
            <button className="btn out sm" type="button" onClick={() => actions.reopen(t)}>Reopen</button>
          ) : (
            <button className="btn out sm" type="button" onClick={() => actions.resolve(t)}>Resolve</button>
          )}
          <button className="btn signal sm" type="button" title="Send reply (Enter)" onClick={() => send("reply")}>Send reply</button>
        </div>
      </div>
    );
  return (
    <>
      <label className="lbl" style={{ marginTop: "14px" }}>
        {label}
        {box}
      </label>
      {err}
      <p className="hint" style={{ marginTop: 6 }}>Enter sends, Shift+Enter starts a new line</p>
      <div style={{ display: "flex", gap: "10px", marginTop: "10px", flexWrap: "wrap" }}>
        <button className="btn signal sm" type="button" onClick={() => send("resolve")}>Send and resolve</button>
        <button className="btn out sm" type="button" title="Send (Enter)" onClick={() => send("reply")}>Send</button>
        <button className="btn ghost sm" type="button" onClick={() => send("note")}>Add internal note</button>
        {t.status === "RESOLVED" && <button className="btn ghost sm" type="button" onClick={() => actions.reopen(t)}>Reopen</button>}
      </div>
    </>
  );
}

function Preview({ t }: { t: TicketRow }) {
  const world = useSnapshot().world;
  const admin = useAdmin();
  const actions = useTicketActions();
  const [assigning, setAssigning] = useState(false);
  const { order } = useThread(t);
  const shop = t.shopId ? world.shops[t.shopId] : null;
  const plan = shop ? PLAN_LABEL[billingOf(shop, !!admin.suspended[shop.id], admin.approved[shop.id]).plan] : null;
  const mine = t.assignee === "Admin";
  return (
    <>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <p className="d" style={{ fontSize: "24px", flex: "1 1 220px" }}>{t.subject}</p>
        <span className="chip">{t.meta.ref}</span>
        <button className="btn out sm" type="button" onClick={() => (mine ? setAssigning(true) : actions.assign(t, "Admin"))}>
          {mine ? "Assigned to you" : "Assign to me"}
        </button>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
        {shop ? `${shop.name}, ${shop.area}.` : `${t.shopName}.`}
        {order ? ` Order #${order.token}, ${inr(order.total)}.` : t.meta.orderToken ? ` Order #${t.meta.orderToken}.` : ""}
        {plan ? ` Plan: ${plan}.` : ""}
        {t.assignee && !mine ? ` Assigned to ${t.assignee}.` : ""}
      </p>
      {t.device && (
        <details className="panel" style={{ padding: "10px 14px", marginTop: "12px", fontSize: "14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Device report from {first(t.from)}</summary>
          <pre style={{ margin: "8px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit", fontSize: "13px", lineHeight: 1.5 }}>{t.device}</pre>
          {t.shopId && (
            <Link href={`/admin/health?shop=${encodeURIComponent(t.shopId)}`} transitionTypes={["nav-forward"]} style={{ fontSize: "13px", fontWeight: 600 }}>
              Problems at this shop
            </Link>
          )}
        </details>
      )}
      <div style={{ display: "grid", gap: "10px", marginTop: "16px" }}>
        <Thread t={t} variant="inbox" />
      </div>
      <Composer key={t.id} t={t} initial="" placeholder={`Reply to ${first(t.from)}`} variant="inbox" />
      <AssignSheet t={t} open={assigning} onClose={() => setAssigning(false)} />
    </>
  );
}

export function SupportInbox() {
  const router = useRouter();
  const tickets = useTickets();
  const ready = useReady();
  const now = useNow(30_000);
  const [filter, setFilter] = useState<"open" | "waiting" | "mine">("open");
  const counts = {
    open: tickets.filter((t) => t.status === "OPEN").length,
    waiting: tickets.filter((t) => t.status === "WAITING").length,
    mine: tickets.filter((t) => t.assignee === "Admin" && t.status !== "RESOLVED").length
  };
  const list = tickets.filter((t) => (filter === "open" ? t.status === "OPEN" : filter === "waiting" ? t.status === "WAITING" : t.assignee === "Admin" && t.status !== "RESOLVED"));
  const [active, setActive] = useRowNav(list.length, (i) => list[i] && router.push(`/admin/support/${list[i].id}`, { transitionTypes: ["nav-forward"] }));
  const [pinned, setPinned] = useState<string | null>(null);
  const selected = (active >= 0 ? list[active] : null) ?? tickets.find((t) => t.id === pinned) ?? list[0] ?? null;

  return (
    <>
      <section className="adm-split" style={{ flex: "1 1 320px", borderRight: "1px solid #dfe3dc", padding: "20px 16px" }}>
        <h1 className="d" style={{ fontSize: "30px" }}>Support inbox</h1>
        <div role="toolbar" aria-label="Which tickets" style={{ display: "flex", gap: "6px", marginTop: "12px", flexWrap: "wrap" }}>
          {([["open", "Open"], ["waiting", "Waiting on them"], ["mine", "Mine"]] as const).map(([k, label]) => (
            <Chip
              key={k}
              on={filter === k}
              onClick={() => {
                setFilter(k);
                setActive(-1);
              }}
            >
              {label} {ready ? counts[k] : ""}
            </Chip>
          ))}
        </div>
        <div style={{ marginTop: "12px" }}>
          <AnimatePresence key={ready ? "r" : "w"} initial={false}>
            {list.map((t, i) => {
              const on = t === selected;
              const d = now ? due(t, now) : { text: "", tone: "" };
              return (
                <Arrive key={t.id} index={i}>
                  <Link
                    style={{ display: "block", padding: "12px", borderRadius: on ? "10px" : undefined, background: on ? "#f2f4f0" : undefined, borderBottom: on ? undefined : "1px solid #dfe3dc", textDecoration: "none", boxShadow: i === active ? "inset 3px 0 0 #000" : undefined }}
                    href={`/admin/support/${t.id}`}
                    transitionTypes={["nav-forward"]}
                    onFocus={() => setPinned(t.id)}
                    onMouseEnter={() => setPinned(t.id)}
                  >
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <b>{t.local ? t.from : t.shopName}</b>
                      {d.text && <span className={`chip ${d.tone}`} style={{ height: "22px" }}>{d.text}</span>}
                    </span>
                    <span style={{ display: "block", fontSize: "14px", marginTop: "4px" }}>{t.subject}</span>
                    <span className="muted" style={{ fontSize: "13px" }}>
                      {t.meta.kind === "Complaint" ? `Customer complaint, ticket ${t.meta.ref}` : `${t.meta.channel}, ${now ? ago(t.at, now) : ""}`}
                    </span>
                  </Link>
                </Arrive>
              );
            })}
          </AnimatePresence>
          {ready && !list.length && <p className="muted" style={{ padding: 12 }}>Nothing here. New tickets arrive at the top.</p>}
        </div>
      </section>
      <section style={{ flex: "999 1 420px", minWidth: "0", padding: "20px 20px", display: "flex", flexDirection: "column" }}>
        {selected ? <Preview key={selected.id} t={selected} /> : <p className="muted">{ready ? "Pick a ticket to read it." : "Loading tickets…"}</p>}
      </section>
    </>
  );
}

// ---------- A12 Ticket ----------
export function TicketPage({ id }: { id: string }) {
  const tickets = useTickets();
  const ready = useReady();
  const world = useSnapshot().world;
  const now = useNow(30_000);
  const actions = useTicketActions();
  const [assigning, setAssigning] = useState(false);
  const t = tickets.find((x) => x.id === id || x.meta.ref === id) ?? null;
  const order = useMemo(() => (t ? orderFor(world, t) : null), [world, t]);
  if (!ready) return <p className="muted">Loading the ticket…</p>;
  if (!t)
    return (
      <div>
        <h1 className="d" style={{ fontSize: 32 }}>Ticket not found</h1>
        <p className="muted" style={{ marginTop: 8 }}>No ticket has the number {id}.</p>
        <Link className="btn out sm" style={{ marginTop: 14 }} href="/admin/support" transitionTypes={["nav-back"]}>Back to the inbox</Link>
      </div>
    );
  const shop = t.shopId ? world.shops[t.shopId] : null;
  const ms = t.at + t.meta.dueHours * HOUR - (now || t.at);
  const pay = order ? Object.values(world.payments).find((p) => p.orderId === order.id) : null;
  const handed = order?.steps.find((s) => s.status === "DELIVERED");
  const draft = t.id === "T-2291" ? "Your payment was confirmed by the shop at 12:41 pm and the order was handed over. Sorry for the wait on screen." : "";
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>{t.meta.ref} {t.subject}</h1>
      </div>
      <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
        <span className="chip">{t.local ? "Customer" : "Shop owner"}: {t.from}</span>
        <span className="chip">Shop: {t.shopName}</span>
        {(order || t.meta.orderToken) && <span className="chip">Order #{order?.token ?? t.meta.orderToken}</span>}
        {t.status === "RESOLVED" ? <span className="chip ok">Resolved</span> : t.status === "WAITING" ? <span className="chip new">Waiting on them</span> : <span className={`chip ${ms < 4 * HOUR ? "bad" : "wait"}`}>Reply due in {left(ms)}</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 340px", minWidth: "0" }}>
          <Thread t={t} variant="ticket" />
          <Composer key={t.id} t={t} initial={draft} placeholder={`Reply to ${first(t.from)}`} label={`Reply to ${first(t.from)}`} variant="ticket" />
        </section>
        <section style={{ flex: "1 1 340px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>Linked order</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            {order && shop ? (
              <>
                <KV k="Order"><Link style={{ fontWeight: "600" }} href={`/admin/orders?q=${order.id}`} transitionTypes={["nav-forward"]}>#{order.token}</Link></KV>
                <KV k="Total">{inr(order.total)}</KV>
                <KV k="Received tap">{pay ? `${time(pay.at)}, ${first(shop.owner)}` : "Not yet"}</KV>
                <KV k="Handed over">{handed ? time(handed.at) : statusWord(shop.kind, order.status, order.type)}</KV>
              </>
            ) : t.id === "T-2291" ? (
              <>
                <KV k="Order"><Link style={{ fontWeight: "600" }} href="/admin/orders" transitionTypes={["nav-forward"]}>#142</Link></KV>
                <KV k="Total">₹174.30</KV>
                <KV k="Received tap">12:41 pm, Venkata</KV>
                <KV k="Handed over">12:55 pm</KV>
              </>
            ) : (
              <p className="muted">
                {t.meta.orderToken ? `Order #${t.meta.orderToken} is not in this demo. ` : "No order linked. "}
                <Link href="/admin/orders" transitionTypes={["nav-forward"]}>Find it in Orders lookup</Link> and link it.
              </p>
            )}
          </div>
          <p className="d" style={{ fontSize: "20px", marginTop: "18px" }}>Ticket</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Kind">{t.meta.kind}</KV>
            <KV k="Opened">{dm(t.at)}, {time(t.at)}</KV>
            <KV k="Assigned">
              {t.assignee ? (t.assignee === "Admin" ? "You" : t.assignee) : "Nobody"}{" "}
              <Act style={{ fontWeight: 600, marginLeft: 6 }} onClick={() => (t.assignee === "Admin" ? setAssigning(true) : actions.assign(t, "Admin"))}>
                {t.assignee === "Admin" ? "Change" : "Assign to me"}
              </Act>
            </KV>
            <KV k="Language">{t.meta.language}</KV>
          </div>
        </section>
      </div>
      <AssignSheet t={t} open={assigning} onClose={() => setAssigning(false)} />
    </>
  );
}
