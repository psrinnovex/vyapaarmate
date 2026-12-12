"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { Act, toast, useShortcuts } from "@/ui/vm";
import { useClient } from "@/features/sync/react";
import { date, inr, time } from "@/features/sync/format";
import type { Order } from "@/features/sync/model";
import { setLocal, useLocal } from "./shop-ops-store";
import { Count, OwnerSync, currentPerson, paidToday, useRowNav, useShopData, waitingOrders } from "./shop-ops";
import { FeeBalance } from "./fee-balance";

export function MoneyLive() {
  return (
    <OwnerSync>
      <Money />
    </OwnerSync>
  );
}

/** Records a payment the owner has seen arrive, and remembers who tapped. */
export function useReceive() {
  const client = useClient();
  const router = useRouter();
  return (order: Order, method: Order["method"] = order.method, ref?: string) => {
    const result = client.mutate("payment.record", { orderId: order.id, method, ref });
    if (!result.ok) {
      toast(result.error, { tone: "bad" });
      return false;
    }
    setLocal((s) => ({ taps: { ...s.taps, [order.id]: { by: currentPerson(), at: Date.now() } } }));
    toast(`${inr(order.total)} ${method === "CASH" ? "cash taken" : "received"} for #${order.token}`, {
      tone: "ok",
      action: { label: "View", onClick: () => router.push(`/console/money/payment/p_${result.id}`, { transitionTypes: ["nav-forward"] }) }
    });
    return true;
  };
}

const slide = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: "auto" }, exit: { opacity: 0, height: 0 } };

function Money() {
  const data = useShopData();
  const local = useLocal();
  const receive = useReceive();
  const nav = useRowNav();
  const reduce = useReducedMotion();
  const [all, setAll] = useState(false);

  const paid = useMemo(() => paidToday(data.payments, data.today).sort((a, b) => b.at - a.at), [data.payments, data.today]);
  const waiting = useMemo(
    () => waitingOrders(data.todays).sort((a, b) => (local.snoozed[a.id] ?? 0) - (local.snoozed[b.id] ?? 0) || a.createdAt - b.createdAt),
    [data.todays, local.snoozed]
  );
  const total = paid.reduce((s, p) => s + p.amount, 0);
  const upi = paid.filter((p) => p.method === "UPI").reduce((s, p) => s + p.amount, 0);
  const cash = total - upi;
  const shown = all ? paid : paid.slice(0, 6);
  const ready = data.ready;

  const shortcuts = useMemo(() => ({ r: () => waiting[0] && receive(waiting[0], waiting[0].method) }), [waiting, receive]);
  useShortcuts(shortcuts, ready && waiting.length > 0);

  return (
    <div className="ops">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "30px" }}>
          Money
        </h1>
        <span className="chip">Today, {data.now ? date(data.now).replace(/ \d{4}$/, "") : ""}</span>
      </div>
      <Count value={ready ? total : undefined} format={inr} className="num" style={{ display: "block", fontSize: "56px", lineHeight: "1", marginTop: "14px", minHeight: 56 }} />
      <p className="muted" style={{ fontSize: "14px" }}>
        confirmed today, from {ready ? paid.length : "…"} {paid.length === 1 ? "order" : "orders"}
      </p>
      <FeeBalance />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "14px" }}>
        <div className="panel" style={{ padding: "10px 12px" }}>
          <p className="muted" style={{ fontSize: "12px" }}>
            UPI to your bank
          </p>
          <Count value={ready ? upi : undefined} format={inr} className="num" style={{ display: "block", fontSize: "24px" }} />
        </div>
        <div className="panel" style={{ padding: "10px 12px" }}>
          <p className="muted" style={{ fontSize: "12px" }}>
            Cash
          </p>
          <Count value={ready ? cash : undefined} format={inr} className="num" style={{ display: "block", fontSize: "24px" }} />
        </div>
      </div>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "18px" }}>
        <span className="d" style={{ fontSize: "20px" }}>
          Waiting for your tap
        </span>
        <span className={`chip${waiting.length ? " wait" : " ok"}`}>{waiting.length}</span>
      </p>
      <p className="muted" style={{ fontSize: "13px" }}>
        Tap Received when your bank or soundbox says the money came.
      </p>
      <div style={{ marginTop: "6px" }}>
        <AnimatePresence initial={false}>
          {waiting.map((o, i) => (
            <motion.div key={o.id} layout={!reduce} {...slide} style={{ overflow: "hidden" }}>
              <div style={{ display: "flex", gap: "10px", alignItems: "center", padding: "10px 0", borderBottom: i === waiting.length - 1 ? 0 : "1px solid #dfe3dc" }}>
                <div style={{ flex: "1", minWidth: 0 }}>
                  <p>
                    <span className="num" style={{ fontSize: "18px" }}>
                      {inr(o.total)}
                    </span>{" "}
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "Online" : "Cash"}, #{o.token}
                    </span>
                  </p>
                  <p style={{ fontSize: "14px" }}>
                    {o.customer}, {o.method === "CASH" ? "at pickup" : time(o.createdAt)}
                    {local.snoozed[o.id] ? <span className="muted">, checking again</span> : null}
                  </p>
                </div>
                {o.method === "UPI" ? (
                  <>
                    <button
                      className="btn out sm"
                      type="button"
                      onClick={() => {
                        setLocal((s) => ({ snoozed: { ...s.snoozed, [o.id]: Date.now() } }));
                        toast(`#${o.token} stays here until your bank shows ${inr(o.total)}`, { tone: "info" });
                      }}
                    >
                      Not yet
                    </button>
                    <button className="btn signal sm" type="button" title={i === 0 ? "Received (R)" : "Received"} onClick={() => receive(o, "UPI")}>
                      Received
                    </button>
                  </>
                ) : (
                  <button className="btn signal sm" type="button" title={i === 0 ? "Cash taken (R)" : "Cash taken"} onClick={() => receive(o, "CASH")}>
                    Cash taken
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {ready && !waiting.length && (
          <p className="muted" style={{ fontSize: "14px", padding: "10px 0" }}>
            Nothing waiting. New UPI payments show here as they arrive.
          </p>
        )}
      </div>
      <p className="d" style={{ fontSize: "20px", marginTop: "16px" }}>
        Confirmed
      </p>
      <div onKeyDown={nav}>
        <AnimatePresence initial={false}>
          {shown.map((p, i) => (
            <motion.p
              key={p.id}
              layout={!reduce}
              {...slide}
              data-row=""
              data-href={`/console/money/payment/${p.id}`}
              tabIndex={i === 0 ? 0 : -1}
              aria-label={`${inr(p.amount)}, #${p.token} ${p.payer}, ${p.method === "UPI" ? "UPI" : p.method === "ONLINE" ? "online payment" : "cash"}, ${time(p.at)}. Enter for details.`}
              style={{ display: "flex", gap: "10px", padding: "8px 0", borderBottom: i === shown.length - 1 ? 0 : "1px solid #dfe3dc", fontSize: "14px", overflow: "hidden" }}
            >
              <Link className="ops-plain" tabIndex={-1} href={`/console/money/payment/${p.id}`} transitionTypes={["nav-forward"]} style={{ display: "contents" }}>
                <span className="num" style={{ fontSize: "17px", width: "76px", flexShrink: 0 }}>
                  {inr(p.amount)}
                </span>
                <span style={{ flex: "1", minWidth: 0 }}>
                  #{p.token} {p.payer}, {p.method === "UPI" ? "UPI" : p.method === "ONLINE" ? "online payment" : "cash"}
                </span>
                <span className="muted">{time(p.at)}</span>
              </Link>
            </motion.p>
          ))}
        </AnimatePresence>
        {paid.length > 6 && (
          <p style={{ fontSize: "14px", marginTop: "6px" }}>
            <Act onClick={() => setAll(!all)} style={{ fontWeight: 600 }}>
              {all ? "Show fewer" : `Show all ${paid.length}`}
            </Act>
          </p>
        )}
      </div>
      <div className="card" style={{ padding: "12px 14px", marginTop: "12px", display: "flex", gap: "12px", alignItems: "center" }}>
        <span style={{ flex: "1", fontSize: "14px" }}>
          <b>At closing:</b> match today&apos;s UPI against your bank statement in one screen.
        </span>
        <Link className="btn out sm" href="/console/close-day" transitionTypes={["nav-forward"]}>
          Close day
        </Link>
      </div>
      <p style={{ fontSize: "14px", marginTop: "10px" }}>
        <Link href="/console/money/check" transitionTypes={["nav-forward"]} style={{ fontWeight: 600 }}>
          Payments to check
        </Link>
      </p>
      <div style={{ height: 20 }} />
    </div>
  );
}
