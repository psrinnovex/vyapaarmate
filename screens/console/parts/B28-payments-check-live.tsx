"use client";

import { Fragment, useMemo, useState } from "react";
import { Inp, Seg, Sheet, toast } from "@/ui/vm";
import { syncMode } from "@/features/sync/runtime";
import { ago, inr, time } from "@/features/sync/format";
import type { Order } from "@/features/sync/model";
import { setLocal, useLocal, type Check } from "./shop-ops-store";
import { OwnerSync, currentPerson, stamp, useRowNav, useShopData } from "./shop-ops";
import { useReceive } from "./B26-money-live";

export function PaymentsCheckLive() {
  return (
    <OwnerSync>
      <PaymentsCheck />
    </OwnerSync>
  );
}

type Kind = "wait" | "orphan" | "twice" | "refund";
interface Issue {
  id: string;
  kind: Kind;
  at: number;
  when: string;
  who: string;
  amount: number;
  what: string;
  action: string;
  order?: Order;
  ref?: string;
}

const KINDS: [Kind, string][] = [
  ["wait", "Waiting for a Received tap"],
  ["orphan", "Payment without an order"],
  ["twice", "Paid twice"],
  ["refund", "Refund questions"]
];

const refPattern = /^\d{12}$/;

function PaymentsCheck() {
  const data = useShopData();
  const local = useLocal();
  const nav = useRowNav();
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<Issue | null>(null);

  const issues = useMemo<Issue[]>(() => {
    if (!data.ready) return [];
    const list: Issue[] = [];
    for (const o of data.todays) {
      if (o.pay !== "PENDING" || o.method !== "UPI" || o.status === "CANCELLED") continue;
      const what = o.claim?.open
        ? `Says paid ${ago(o.claim.at, data.now)}${o.claim.ref ? `, UPI reference ${o.claim.ref}` : ", no UPI reference"}`
        : o.claim
          ? "You said it hasn't arrived; the customer was told"
          : `Order placed ${ago(o.createdAt, data.now)}; nobody has tapped Received`;
      list.push({ id: `wait:${o.id}`, kind: "wait", at: o.claim?.open ? o.claim.at : o.createdAt, when: time(o.claim?.open ? o.claim.at : o.createdAt), who: `${o.customer}, #${o.token}`, amount: o.total, what, action: "Check bank and confirm", order: o, ref: o.claim?.ref || undefined });
    }
    // The examples below only show in the demo; with real data every row comes from real payments.
    if (syncMode() === "remote") {
      for (const p of data.payments) {
        if (p.status !== "REFUNDED") continue;
        list.push({ id: `refund:${p.id}`, kind: "refund", at: p.at, when: time(p.at), who: `${p.payer}, #${p.token}`, amount: p.amount, what: "Refund marked sent; check the customer got it", action: "Add UPI ref", order: data.world.orders[p.orderId] });
      }
      return list.sort((a, b) => b.at - a.at);
    }
    list.push({ id: "orphan:cf-43120", kind: "orphan", at: data.now - 49 * 60_000, when: time(data.now - 49 * 60_000), who: "Unknown, 98xxx 43120", amount: 6000, what: "Cashfree payment with no order (Pro)", action: "Match to an order", ref: "CF4431207712" });
    const anil = data.orders.filter((o) => o.status === "DELIVERED" && o.pay === "COMPLETED").sort((a, b) => (a.customer === "Anil Reddy" ? -1 : 0) - (b.customer === "Anil Reddy" ? -1 : 0) || a.createdAt - b.createdAt)[0];
    if (anil) list.push({ id: `twice:${anil.id}`, kind: "twice", at: data.now - 26 * 3_600_000, when: "Yesterday", who: `${anil.customer}, #${anil.token}`, amount: anil.total, what: "Two UPI payments for one order", action: "Refund one", order: anil });
    for (const p of data.payments) {
      if (p.status !== "REFUNDED") continue;
      list.push({ id: `refund:${p.id}`, kind: "refund", at: p.at, when: time(p.at), who: `${p.payer}, #${p.token}`, amount: p.amount, what: "Refund marked sent; customer says not received", action: "Add UPI ref", order: data.world.orders[p.orderId] });
    }
    return list.sort((a, b) => b.at - a.at);
  }, [data]);

  const openIssues = issues.filter((i) => !local.checks[i.id]);
  const cleared = Object.entries(local.checks).sort((a, b) => b[1].at - a[1].at);

  const clear = (issue: Issue, how: string) => {
    const check: Check = { at: stamp(), by: currentPerson(), how, who: issue.who, amount: issue.amount, kind: issue.kind };
    setLocal((s) => ({ checks: { ...s.checks, [issue.id]: check } }));
    setOpen(null);
    toast(`${issue.who}: ${how.toLowerCase()}`, {
      tone: "ok",
      action: issue.kind === "wait" ? undefined : { label: "Undo", onClick: () => reopen(issue.id) }
    });
  };
  const reopen = (id: string) =>
    setLocal((s) => {
      const checks = { ...s.checks };
      delete checks[id];
      return { checks };
    });

  return (
    <div className="ops">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Payments to check
        </h1>
        <Seg
          index={tab}
          onChange={setTab}
          label="Show"
          style={{ display: "inline-flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "0px", fontSize: "15px" }}
          onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" }}
          offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
          items={[<Fragment key={0}>Open {data.ready ? openIssues.length : ""}</Fragment>, <Fragment key={1}>Cleared</Fragment>]}
        />
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "6px" }}>
        Anything that doesn&apos;t add up between orders and money. Clear these before you close the day.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {KINDS.map(([kind, label]) => (
          <div key={kind} className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>
              {label}
            </p>
            <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
              {data.ready ? openIssues.filter((i) => i.kind === kind).length : "–"}
            </p>
          </div>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        {tab === 0 ? (
          <table className="tbl" style={{ minWidth: "960px" }}>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th style={{ textAlign: "right" }}>Amount</th>
                <th>What&apos;s wrong</th>
                <th></th>
              </tr>
            </thead>
            <tbody onKeyDown={nav}>
              {openIssues.map((issue, i) => (
                <tr key={issue.id} data-row="" tabIndex={i === 0 ? 0 : -1} onClick={() => setOpen(issue)} aria-label={`${issue.who}, ${inr(issue.amount)}: ${issue.what}. Enter to ${issue.action.toLowerCase()}.`}>
                  <td>{issue.when}</td>
                  <td>{issue.who}</td>
                  <td style={{ textAlign: "right" }}>
                    <b className="num" style={{ fontSize: "16px" }}>
                      {inr(issue.amount)}
                    </b>
                  </td>
                  <td>{issue.what}</td>
                  <td>
                    <button className={`btn ${issue.kind === "wait" ? "signal" : "out"} sm`} type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); setOpen(issue); }}>
                      {issue.action}
                    </button>
                  </td>
                </tr>
              ))}
              {data.ready && !openIssues.length && (
                <tr>
                  <td colSpan={5} className="muted">
                    Nothing to check. Everything adds up.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="tbl" style={{ minWidth: "760px" }}>
            <thead>
              <tr>
                <th>Checked</th>
                <th>Who</th>
                <th style={{ textAlign: "right" }}>Amount</th>
                <th>What was done</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cleared.map(([id, c]) => (
                <tr key={id}>
                  <td>
                    {time(c.at)}, {c.by}
                  </td>
                  <td>{c.who}</td>
                  <td style={{ textAlign: "right" }}>
                    <b className="num" style={{ fontSize: "16px" }}>
                      {c.amount !== undefined ? inr(c.amount) : ""}
                    </b>
                  </td>
                  <td>{c.how}</td>
                  <td>
                    {c.kind !== "wait" && (
                      <button className="btn ghost sm" type="button" onClick={() => reopen(id)}>
                        Reopen
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!cleared.length && (
                <tr>
                  <td colSpan={5} className="muted">
                    Nothing cleared yet today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.action ?? "Check payment"} dialog>
        {open && <IssueSheet key={open.id} issue={open} todays={data.todays} onClear={clear} onClose={() => setOpen(null)} />}
      </Sheet>
    </div>
  );
}

function IssueSheet({ issue, todays, onClear, onClose }: { issue: Issue; todays: Order[]; onClear: (i: Issue, how: string) => void; onClose: () => void }) {
  const receive = useReceive();
  const [ref, setRef] = useState("");
  const [tried, setTried] = useState(false);
  const pending = todays.filter((o) => o.pay === "PENDING" && o.status !== "CANCELLED");
  const [pick, setPick] = useState(pending[0]?.id ?? "");
  const needRef = issue.kind === "refund" || issue.kind === "twice";
  const refErr = ref.trim() === "" ? (needRef ? "Add the 12-digit UPI reference of the refund." : "") : refPattern.test(ref.trim()) ? "" : "A UPI reference has 12 digits.";
  const head = (
    <>
      <p className="d" style={{ fontSize: 24 }}>
        {issue.action}
      </p>
      <p style={{ marginTop: 6 }}>
        <b className="num" style={{ fontSize: 20 }}>
          {inr(issue.amount)}
        </b>{" "}
        {issue.who}
      </p>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        {issue.what}
      </p>
    </>
  );
  const refField = (label: string) => (
    <label className="lbl" style={{ marginTop: 14 }}>
      {label}
      <Inp value={ref} onChange={(e) => setRef(e.target.value.replace(/\D/g, "").slice(0, 12))} inputMode="numeric" placeholder="12 digits" invalid={tried && !!refErr} aria-describedby={tried && refErr ? "ref-err" : undefined} />
      {tried && refErr && (
        <p className="field-error" role="alert" id="ref-err">
          {refErr}
        </p>
      )}
    </label>
  );
  const markChecked = (
    <button type="button" className="btn ghost sm" style={{ width: "100%" }} onClick={() => onClear(issue, "Marked checked, no change")}>
      Mark checked
    </button>
  );

  if (issue.kind === "wait" && issue.order) {
    const order = issue.order;
    return (
      <div data-form="">
        {head}
        <p style={{ marginTop: 12, fontSize: 15 }}>Open your bank or UPI app. Is {inr(order.total)} from {order.customer} there?</p>
        {refField("UPI reference (optional)")}
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className="btn signal"
            data-submit=""
            onClick={() => {
              setTried(true);
              if (refErr) return;
              if (receive(order, "UPI", ref.trim() || undefined)) onClear(issue, `Confirmed in the bank${ref.trim() ? `, ref ${ref.trim()}` : ""}`);
            }}
          >
            Yes, it&apos;s in my bank
          </button>
          <button type="button" className="btn out" onClick={onClose}>
            Not yet
          </button>
        </div>
      </div>
    );
  }
  if (issue.kind === "orphan") {
    return (
      <div data-form="">
        {head}
        <p style={{ marginTop: 12, fontSize: 15 }}>Choose the order this money was for. Orders still waiting for payment:</p>
        <div role="radiogroup" aria-label="Orders waiting for payment" style={{ marginTop: 8, maxHeight: 220, overflow: "auto" }}>
          {pending.map((o) => (
            <label key={o.id} className="tick" style={{ padding: "8px 0", borderBottom: "1px solid #dfe3dc", alignItems: "center" }}>
              <input type="radio" name="match" checked={pick === o.id} onChange={() => setPick(o.id)} />
              <span style={{ flex: 1 }}>
                #{o.token} {o.customer}
              </span>
              <b className="num">{inr(o.total)}</b>
            </label>
          ))}
          {!pending.length && <p className="muted">No order is waiting for payment right now</p>}
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className="btn signal"
            disabled={!pick}
            onClick={() => {
              const order = pending.find((o) => o.id === pick);
              if (order && receive(order, "UPI", issue.ref)) onClear(issue, `Matched to #${order.token}`);
            }}
          >
            Match to this order
          </button>
          <button type="button" className="btn out" onClick={() => onClear(issue, "Not ours, refund sent")}>
            Not ours, I refunded it
          </button>
          {markChecked}
        </div>
      </div>
    );
  }
  return (
    <div data-form="">
      {head}
      <p style={{ marginTop: 12, fontSize: 15 }}>
        {issue.kind === "twice"
          ? `Send ${inr(issue.amount)} back to ${issue.who.split(",")[0]} from your UPI app, then add the refund's reference here.`
          : "Find the refund in your UPI app and add its reference, so the customer can trace it."}
      </p>
      {refField(issue.kind === "twice" ? "Refund UPI reference" : "UPI reference")}
      <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
        <button
          type="button"
          className="btn signal"
          data-submit=""
          onClick={() => {
            setTried(true);
            if (refErr) return;
            onClear(issue, issue.kind === "twice" ? `Refunded one, ref ${ref.trim()}` : `UPI ref ${ref.trim()} added`);
          }}
        >
          {issue.kind === "twice" ? "Refund sent" : "Save reference"}
        </button>
        {markChecked}
      </div>
    </div>
  );
}
