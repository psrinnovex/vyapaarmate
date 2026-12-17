"use client";

import Link from "@/ui/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Inp, Sheet, toast } from "@/ui/vm";
import { date, inr, phone } from "@/features/sync/format";
import { setLocal, useLocal } from "./shop-ops-store";
import { Count, OwnerSync, customerBySlug, firstName, useMutate, useRowNav, useShopData } from "./shop-ops";
import { DEFAULT_REMINDER, habits, lastVisit } from "./B30-customers-live";

export function CustomerLive() {
  return (
    <OwnerSync>
      <CustomerPage />
    </OwnerSync>
  );
}

const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

function CustomerPage() {
  const params = useParams<{ customer: string }>();
  const data = useShopData();
  const local = useLocal();
  const nav = useRowNav();
  const mutate = useMutate();
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState(DEFAULT_REMINDER);
  const [note, setNote] = useState<string | null>(null);
  const c = data.ready ? customerBySlug(data.customers, decodeURIComponent(params.customer ?? "")) : null;

  if (!data.ready) {
    return (
      <p className="muted" role="status">
        Getting the customer…
      </p>
    );
  }
  if (!c) {
    return (
      <div className="ops">
        <h1 className="d" style={{ fontSize: "32px" }}>
          Customer not found
        </h1>
        <p style={{ marginTop: 8 }}>We couldn&apos;t find this customer in your shop. They may have asked us to delete their data.</p>
        <Link className="btn out sm" style={{ marginTop: 14 }} href="/console/customers" transitionTypes={["nav-back"]}>
          All customers
        </Link>
      </div>
    );
  }
  const h = habits(data.world, c);
  const saved = local.notes[c.id] ?? "";
  const shownNote = note ?? saved;
  const usual = h.top.slice(0, 2).map((n, i) => (i ? n.toLowerCase() : n)).join(", ") || "Not yet known";

  const send = () => {
    if (mutate("message.remind", { shopId: data.shop.id, customerId: c.id, text })) {
      setSheet(false);
      toast(`Reminder queued for ${c.name}, WhatsApp settings shows it if it needs sending from your phone`, { tone: "ok" });
    }
  };

  return (
    <div className="ops">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          {c.name}
        </h1>
        <Link className="btn ghost sm" style={{ color: "#c21f1f" }} href="/console/settings/privacy" transitionTypes={["nav-forward"]}>
          Delete customer data
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        {phone(c.phone)}, first order {date(c.firstAt)}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Orders
          </p>
          <Count value={c.orders} format={(n) => String(Math.round(n))} className="num" style={{ display: "block", fontSize: "32px", lineHeight: "1.1" }} />
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Spent
          </p>
          <Count value={c.spent} format={inr} className="num" style={{ display: "block", fontSize: "32px", lineHeight: "1.1" }} />
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Usual order
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            {usual}
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Last seen
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            {lastVisit(c.lastAt, data.now)}
          </p>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 380px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>
            Orders
          </p>
          <div style={{ overflowX: "auto", marginTop: "8px" }}>
            <table className="tbl" style={{ minWidth: "440px" }}>
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th style={{ textAlign: "right" }}>Total</th>
                </tr>
              </thead>
              <tbody onKeyDown={nav}>
                {h.orders.map((o, i) => (
                  <tr key={o.id} data-row="" data-href={`/console/orders/${o.id}`} tabIndex={i === 0 ? 0 : -1} aria-label={`Order #${o.token}, ${inr(o.total)}. Enter to open.`}>
                    <td>
                      <Link href={`/console/orders/${o.id}`} transitionTypes={["nav-forward"]} tabIndex={-1}>
                        #{o.token}
                      </Link>
                    </td>
                    <td>{shortDay.format(o.createdAt)}</td>
                    <td>{o.lines.map((l, n) => `${n ? l.name.toLowerCase() : l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}`).join(", ")}</td>
                    <td style={{ textAlign: "right" }}>{inr(o.total)}</td>
                  </tr>
                ))}
                {!h.orders.length && (
                  <tr>
                    <td colSpan={4} className="muted">
                      Earlier orders are in Reports. None today.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        <section style={{ flex: "1 1 380px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>
            Consent
          </p>
          <div className="card" style={{ padding: "14px", marginTop: "8px" }}>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                Order updates on WhatsApp
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {c.updates ? `Agreed ${date(c.firstAt)}, at checkout` : "Never agreed"}
                </span>
              </span>
              <span className={`chip${c.updates ? " ok" : ""}`}>{c.updates ? "Yes" : "No"}</span>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                Offers on WhatsApp
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {c.offers ? `Agreed ${date(c.firstAt)}, at checkout` : "Never agreed"}
                </span>
              </span>
              <span className={`chip${c.offers ? " ok" : ""}`}>{c.offers ? "Yes" : "No"}</span>
            </div>
          </div>
          <button
            className="btn out sm"
            style={{ marginTop: "12px", opacity: c.offers ? 1 : 0.5, cursor: c.offers ? "pointer" : "not-allowed" }}
            type="button"
            aria-disabled={!c.offers}
            aria-describedby="consent-hint"
            onClick={() => c.offers && setSheet(true)}
          >
            Send a reminder
          </button>
          <p className="muted" id="consent-hint" style={{ fontSize: "13px", marginTop: "6px" }}>
            Reminders and offers go only to customers who agreed to offers. {c.offers ? `${firstName(c.name)} has.` : `${firstName(c.name)} hasn't.`}
          </p>
          <label className="lbl" style={{ marginTop: "14px" }}>
            Private note (only staff see it)
            <Inp
              value={shownNote}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (note === null || note.trim() === saved) return;
                setLocal((s) => ({ notes: { ...s.notes, [c.id]: note.trim() } }));
                setNote(null);
                toast("Note saved", { tone: "ok" });
              }}
              placeholder="Like: extra chutney, comes after 12:30"
              multiline
              style={{ height: "72px", alignItems: "flex-start" }}
            />
          </label>
        </section>
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} label={`Reminder to ${c.name}`} dialog>
        <div data-form="">
          <p className="d" style={{ fontSize: 24 }}>
            Reminder to {firstName(c.name)}
          </p>
          <label className="lbl" style={{ marginTop: 12 }}>
            Message
            <Inp multiline value={text} onChange={(e) => setText(e.target.value)} rows={3} invalid={text.trim().length < 8} />
          </label>
          <p className="hint" style={{ marginTop: 6 }}>
            Sent as “{data.shop.name}: {text.trim()}”. Meta&apos;s charge is about ₹1, billed to you.
          </p>
          <button type="button" className="btn signal" data-submit="" style={{ width: "100%", marginTop: 14 }} onClick={send}>
            Send on WhatsApp
          </button>
        </div>
      </Sheet>
    </div>
  );
}
