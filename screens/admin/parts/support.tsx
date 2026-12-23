"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { useMemo, useState } from "react";
import { Act, Inp, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { useAccount } from "@/features/sync/account";
import { ago, inr, time } from "@/features/sync/format";
import { statusWord, type Order, type World } from "@/features/sync/model";
import { billingOf, HOUR, PLAN_LABEL, type Msg, type TicketStatus } from "./data";
import { PageLink, useAct, useCan, useOpens } from "./can";
import { Arrive, Chip, ChoiceSheet, dm, enterSends, KV, left, useRowNav } from "./kit";
import { useReady, useTickets, type TicketRow } from "./live";
import { useTeam } from "./team-live";

const first = (name: string) => name.replace(/^Dr\.\s*/, "").split(" ")[0];

function orderFor(world: World, t: TicketRow): Order | null {
  return t.linkedOrder ? (world.orders[t.linkedOrder] ?? null) : null;
}

function useThread(t: TicketRow | null) {
  const world = useSnapshot().world;
  if (!t) return { order: null, messages: [] as Msg[] };
  const order = orderFor(world, t);
  const said = t.thread.map((m, i): Msg => ({ id: `th${i}`, kind: m.by === "team" ? "us" : m.by === "mitra" ? "assistant" : "them", who: m.by === "mitra" ? "Mitra, from help" : m.name || t.from, text: m.text, at: m.at }));
  // What the asker first wrote, when the conversation doesn't start with it (the public forms, order reports).
  const opening: Msg[] = t.detail && t.thread[0]?.text !== t.detail ? [{ id: "detail", kind: "them", who: t.from, text: t.detail, at: t.at }] : [];
  const notes = Object.values(world.notes)
    .filter((n) => n.on === "ticket" && n.ref === t.id)
    .map((n): Msg => ({ id: n.id, kind: "note", who: n.by, text: n.text, at: n.at }));
  const messages = [...opening, ...said, ...notes].sort((a, b) => a.at - b.at);
  if (!messages.length) messages.push({ id: "subject", kind: "them", who: t.from, text: t.subject, at: t.at });
  return { order, messages };
}

function due(t: TicketRow, now: number) {
  if (t.status === "RESOLVED") return { text: "Resolved", tone: "ok" };
  const ms = t.at + t.meta.dueHours * HOUR - now;
  return { text: `${left(ms)} left`, tone: ms < 4 * HOUR ? "bad" : ms < 24 * HOUR ? "wait" : "" };
}

/** Who is signed in, and the teammate names to show for an assignee id. */
function useWho() {
  const { account } = useAccount();
  const { team } = useTeam();
  const me = account?.id ?? null;
  const name = (id: string | null) => (!id ? "Nobody" : id === me ? "You" : (team?.find((m) => m.id === id)?.name ?? "A former teammate"));
  return { me, team: team ?? [], name };
}

/** Ticket actions shared by the inbox and the ticket page, all through sync (the server checks roles and writes the audit log). */
function useTicketActions() {
  const act = useAct();
  const { name } = useWho();
  const setStatus = (t: TicketRow, status: TicketStatus) => t.status === status || act("ticket.status", { ticketId: t.id, status });
  return {
    reply(t: TicketRow, text: string, resolve = false) {
      // The reply reaches the shop or customer live, with a phone notification (or WhatsApp for a form).
      if (!act("ticket.reply", { ticketId: t.id, text })) return false;
      if (resolve) setStatus(t, "RESOLVED");
      toast(resolve ? `Reply sent to ${first(t.from)} and ${t.meta.ref} resolved` : `Reply sent to ${first(t.from)}`, { tone: "ok" });
      return true;
    },
    note(t: TicketRow, text: string) {
      if (!act("note.add", { on: "ticket", ref: t.id, text })) return false;
      toast("Internal note added, only the team sees it", { tone: "ok" });
      return true;
    },
    resolve(t: TicketRow) {
      if (!setStatus(t, "RESOLVED")) return;
      toast(`${t.meta.ref} resolved`, { tone: "ok" });
    },
    reopen(t: TicketRow) {
      if (!setStatus(t, "OPEN")) return;
      toast(`${t.meta.ref} is open again`, { tone: "info" });
    },
    assign(t: TicketRow, who: string | null) {
      if (!act("case.assign", { ticketId: t.id, assignee: who })) return;
      toast(who ? `${t.meta.ref} assigned to ${name(who) === "You" ? "you" : name(who)}` : `${t.meta.ref} is unassigned`, { tone: "ok" });
    },
    unlink(t: TicketRow) {
      if (!act("case.link", { ticketId: t.id, orderId: null })) return;
      toast(`Order unlinked from ${t.meta.ref}`, { tone: "info" });
    }
  };
}

function Bubble({ m, variant }: { m: Msg; variant: "inbox" | "ticket" }) {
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
  const { messages } = useThread(t);
  return (
    <AnimatePresence initial={false}>
      {messages.map((m) => (
        <Arrive key={m.id}>
          <Bubble m={m} variant={variant} />
        </Arrive>
      ))}
    </AnimatePresence>
  );
}

function AssignSheet({ t, open, onClose }: { t: TicketRow; open: boolean; onClose: () => void }) {
  const actions = useTicketActions();
  const { me, team } = useWho();
  const people = team.filter((m) => m.state === "active" && m.answers);
  return (
    <ChoiceSheet
      open={open}
      onClose={onClose}
      title={`Assign ${t.meta.ref}`}
      value={t.assignee ?? "nobody"}
      onPick={(v) => actions.assign(t, v === "nobody" ? null : v)}
      options={[...people.map((m) => ({ value: m.id, label: m.id === me ? `Me (${m.role})` : `${m.name}, ${m.role}` })), { value: "nobody", label: "Nobody" }]}
    />
  );
}

/** The reply box: Enter sends, Shift+Enter makes a new line. */
function Composer({ t, initial, placeholder, label, variant }: { t: TicketRow; initial: string; placeholder: string; label?: string; variant: "inbox" | "ticket" }) {
  const router = useRouter();
  const actions = useTicketActions();
  const can = useCan();
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const send = (mode: "reply" | "note" | "resolve") => {
    const clean = text.trim();
    if (!clean) {
      setError(mode === "note" ? "Write the note first" : "Write a reply first");
      return;
    }
    const ok = mode === "note" ? actions.note(t, clean) : actions.reply(t, clean, mode === "resolve");
    if (!ok) return;
    setText("");
    setError("");
    if (mode === "resolve") router.push("/admin/support", { transitionTypes: ["nav-back"] });
  };
  if (!can("ticket.reply")) return <p className="hint" style={{ marginTop: 16 }}>Your role reads tickets and doesn&apos;t answer them</p>;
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
  const actions = useTicketActions();
  const can = useCan();
  const opens = useOpens();
  const { me, name } = useWho();
  const [assigning, setAssigning] = useState(false);
  const { order } = useThread(t);
  const shop = t.shopId ? world.shops[t.shopId] : null;
  const plan = shop && (can("shops.see") || can("billing.see")) ? PLAN_LABEL[billingOf(shop).plan] : null;
  const mine = !!me && t.assignee === me;
  return (
    <>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <p className="d" style={{ fontSize: "24px", flex: "1 1 220px" }}>{t.subject}</p>
        <span className="chip">{t.meta.ref}</span>
        {can("case.assign") && (
          <button className="btn out sm" type="button" onClick={() => (mine || !can("ticket.reply") ? setAssigning(true) : actions.assign(t, me))}>
            {mine ? "Assigned to you" : can("ticket.reply") ? "Assign to me" : "Assign"}
          </button>
        )}
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
        {shop ? `${shop.name}, ${shop.area}.` : `${t.shopName}.`}
        {order ? ` Order #${order.token}, ${inr(order.total)}.` : ""}
        {plan ? ` Plan: ${plan}.` : ""}
        {t.assignee && !mine ? ` Assigned to ${name(t.assignee)}.` : ""}
      </p>
      {t.device && (
        <details className="panel" style={{ padding: "10px 14px", marginTop: "12px", fontSize: "14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Device report from {first(t.from)}</summary>
          <pre style={{ margin: "8px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit", fontSize: "13px", lineHeight: 1.5 }}>{t.device}</pre>
          {t.shopId && opens("/admin/health") && (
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
  const { me } = useWho();
  const [filter, setFilter] = useState<"open" | "waiting" | "mine">("open");
  const isMine = (t: TicketRow) => !!me && t.assignee === me && t.status !== "RESOLVED";
  const counts = {
    open: tickets.filter((t) => t.status === "OPEN").length,
    waiting: tickets.filter((t) => t.status === "WAITING").length,
    mine: tickets.filter(isMine).length
  };
  const list = tickets.filter((t) => (filter === "open" ? t.status === "OPEN" : filter === "waiting" ? t.status === "WAITING" : isMine(t)));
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
                      <b>{t.customer ? t.from : t.shopName}</b>
                      {d.text && <span className={`chip ${d.tone}`} style={{ height: "22px" }}>{d.text}</span>}
                    </span>
                    <span style={{ display: "block", fontSize: "14px", marginTop: "4px" }}>{t.subject}</span>
                    <span className="muted" style={{ fontSize: "13px" }}>
                      {`${t.meta.channel}, ${now ? ago(t.at, now) : ""}`}
                    </span>
                  </Link>
                </Arrive>
              );
            })}
          </AnimatePresence>
          {ready && !list.length && <p className="muted" style={{ padding: 12 }}>Nothing here, new tickets arrive at the top</p>}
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
  const can = useCan();
  const { me, name } = useWho();
  const [assigning, setAssigning] = useState(false);
  const t = tickets.find((x) => x.id === id || x.meta.ref === id.toUpperCase() || x.meta.ref === `#${id.toUpperCase()}`) ?? null;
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
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>{t.meta.ref} {t.subject}</h1>
      </div>
      <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
        <span className="chip">{t.customer ? "Customer" : "Shop owner"}: {t.from}</span>
        <span className="chip">Shop: {t.shopName}</span>
        {order && <span className="chip">Order #{order.token}</span>}
        {t.status === "RESOLVED" ? <span className="chip ok">Resolved</span> : t.status === "WAITING" ? <span className="chip new">Waiting on them</span> : <span className={`chip ${ms < 4 * HOUR ? "bad" : "wait"}`}>Reply due in {left(ms)}</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 340px", minWidth: "0" }}>
          <Thread t={t} variant="ticket" />
          <Composer key={t.id} t={t} initial="" placeholder={`Reply to ${first(t.from)}`} label={`Reply to ${first(t.from)}`} variant="ticket" />
        </section>
        <section style={{ flex: "1 1 340px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>Linked order</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            {order && shop ? (
              <>
                <KV k="Order"><PageLink style={{ fontWeight: "600" }} href={`/admin/orders?q=${order.id}`}>#{order.token}</PageLink></KV>
                <KV k="Total">{inr(order.total)}</KV>
                <KV k="Received tap">{pay ? `${time(pay.at)}, ${first(shop.owner)}` : "Not yet"}</KV>
                <KV k="Handed over">{handed ? time(handed.at) : statusWord(shop.kind, order.status, order.type)}</KV>
                <KV k="Timeline">{order.steps.map((s) => `${time(s.at)} ${s.status === "NEW" ? "placed" : statusWord(shop.kind, s.status, order.type).toLowerCase()}`).join(", ")}</KV>
                {can("case.link") && world.cases[t.id]?.orderId === order.id && (
                  <Act style={{ fontWeight: 600, marginTop: 6 }} onClick={() => actions.unlink(t)}>Unlink this order</Act>
                )}
              </>
            ) : (
              <p className="muted">
                {!can("orders.see") ? "Your role doesn't see orders" : can("case.link") ? <>No order linked. <Link href="/admin/orders" transitionTypes={["nav-forward"]}>Find it in Orders lookup</Link> and link it.</> : "No order linked"}
              </p>
            )}
          </div>
          <p className="d" style={{ fontSize: "20px", marginTop: "18px" }}>Ticket</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Kind">{t.meta.kind}</KV>
            <KV k="Opened">{dm(t.at)}, {time(t.at)}</KV>
            <KV k="Assigned">
              {name(t.assignee)}{" "}
              {can("case.assign") && (
                <Act style={{ fontWeight: 600, marginLeft: 6 }} onClick={() => (t.assignee === me || !can("ticket.reply") ? setAssigning(true) : actions.assign(t, me))}>
                  {t.assignee === me || !can("ticket.reply") ? "Change" : "Assign to me"}
                </Act>
              )}
            </KV>
            <KV k="Language">{t.meta.language}</KV>
          </div>
        </section>
      </div>
      <AssignSheet t={t} open={assigning} onClose={() => setAssigning(false)} />
    </>
  );
}
