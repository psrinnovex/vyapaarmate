"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Inp, Sheet, toast } from "@/ui/vm";
import { useClient, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { ago, inr } from "@/features/sync/format";
import type { Order } from "@/features/sync/model";
import { matchAlert, parseAlert } from "@/features/pay/alerts";
import { autoKitchen } from "@/features/print/shop";
import { COUNTER_SHOP, OwnerSync, chime, useClock } from "./live";

/**
 * Money paid straight to the shop's UPI ID, checked live. When a customer says they paid (with the
 * UPI reference), every console page shows it with Received and Not yet; a payment alert from the
 * shop's UPI or bank app can be pasted to find and confirm the order by itself.
 */
export function PaymentClaims() {
  return (
    <OwnerSync>
      <Claims />
    </OwnerSync>
  );
}

const claimSort = (a: Order, b: Order) => (a.claim?.at ?? 0) - (b.claim?.at ?? 0);

function Claims() {
  const { world } = useSnapshot();
  const client = useClient();
  const path = usePathname();
  const now = useClock(30_000);
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState("");
  const [pick, setPick] = useState<Order[] | null>(null);
  const claims = useMemo(
    () => Object.values(world.orders).filter((o) => o.shopId === COUNTER_SHOP && o.pay === "PENDING" && o.status !== "CANCELLED" && o.claim?.open).sort(claimSort),
    [world.orders]
  );

  useSyncEvents(
    (event, own) => {
      if (own || event.kind !== "payment.claimed") return;
      chime("call");
      toast(event.summary, { tone: "info", ms: 9000, action: { label: "Check", onClick: () => setOpen(true) } });
    },
    []
  );
  // Close the sheet when nothing is left to check.
  useEffect(() => {
    if (!claims.length && !pick) setOpen(false);
  }, [claims, pick]);

  const received = (o: Order, via: "shop" | "alert" = "shop") => {
    const r = client.mutate("payment.record", { orderId: o.id, method: "UPI", via, ...(o.claim?.ref ? { ref: o.claim.ref } : {}) });
    if (r.ok) toast(`${inr(o.total)} UPI received for #${o.token}`, { tone: "ok" });
  };
  const notYet = (o: Order) => {
    const r = client.mutate("payment.unconfirmed", { orderId: o.id });
    if (r.ok) toast(`#${o.token}: ${o.customer} is told it hasn't arrived`, { tone: "info" });
  };
  const fromAlert = () => {
    const alert = parseAlert(paste);
    if (!alert) return toast("That message doesn't look like money received. Copy the whole alert from your UPI or bank app", { tone: "bad", ms: 5000 });
    const orders = Object.values(world.orders).filter((o) => o.shopId === COUNTER_SHOP);
    const match = matchAlert(alert, orders, Date.now());
    if (match.kind === "none") return toast(`No unpaid order of ${inr(alert.amount)} in the last two hours`, { tone: "info", ms: 5000 });
    if (match.kind === "many") return setPick(match.orders);
    const r = client.mutate("payment.record", { orderId: match.order.id, method: "UPI", via: "alert", ...(alert.ref ? { ref: alert.ref } : {}) });
    if (r.ok) {
      toast(`${inr(alert.amount)} matched to #${match.order.token}, ${match.order.customer}`, { tone: "ok" });
      setPaste("");
    }
  };

  // The counter screens show their own payment buttons; the floating button stays off the sign-in page.
  const hide = path.endsWith("/sign-in");
  if (hide) return null;
  return (
    <>
      {claims.length > 0 && !open && (
        <button type="button" className="btn signal pay-claims-fab" onClick={() => setOpen(true)} aria-live="polite">
          <span className="live" />
          {claims.length === 1 ? `#${claims[0].token} says paid ${inr(claims[0].total)}` : `${claims.length} payments to check`}
        </button>
      )}
      <Sheet open={open} onClose={() => (setOpen(false), setPick(null))} label="Payments to check">
        <p className="d" style={{ fontSize: 26 }}>
          Payments to check
        </p>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
          Open your UPI app. Tap Received only when the money shows there
        </p>
        <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
          {(pick ?? claims).map((o) => (
            <div key={o.id} className="card" style={{ padding: "12px 14px", display: "grid", gap: 8 }}>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                <b>
                  #{o.token} {o.customer}
                </b>
                <span className="num" style={{ fontSize: 20 }}>
                  {inr(o.total)}
                </span>
              </p>
              <p className="muted" style={{ fontSize: 14 }}>
                {o.claim?.ref ? `UPI reference ending ${o.claim.ref.slice(-4)}` : "No UPI reference given"}
                {o.claim?.at && now ? `, ${ago(o.claim.at, now)}` : ""}
                {o.claim && o.claim.tries > 0 ? `, asked again after ${o.claim.tries} check${o.claim.tries > 1 ? "s" : ""}` : ""}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: pick ? "1fr" : "1fr 1fr", gap: 8 }}>
                <button
                  type="button"
                  className="btn signal sm"
                  onClick={() => {
                    received(o, pick ? "alert" : "shop");
                    if (pick) {
                      setPick(null);
                      setPaste("");
                    }
                  }}
                >
                  {pick ? "This one" : "Received"}
                </button>
                {!pick && (
                  <button type="button" className="btn out sm" onClick={() => notYet(o)}>
                    Not yet
                  </button>
                )}
              </div>
            </div>
          ))}
          {pick && (
            <button type="button" className="btn ghost sm" onClick={() => setPick(null)}>
              None of these
            </button>
          )}
        </div>
        {!pick && (
          <label className="lbl" style={{ marginTop: 18 }}>
            Or paste a payment alert
            <Inp multiline rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="₹110.25 received from Ravi, UPI Ref 412345678901" />
            <span className="hint">From your UPI or bank app. The order with that amount or reference is marked paid</span>
          </label>
        )}
        {!pick && (
          <button type="button" className="btn out" style={{ marginTop: 10, width: "100%" }} disabled={!paste.trim()} onClick={fromAlert}>
            Find the order
          </button>
        )}
      </Sheet>
    </>
  );
}

/**
 * Kitchen tickets on the device set as the kitchen printer (Printer and bills): one per order, when
 * it is accepted on any device or billed at another counter. This device's own counter bills print
 * their ticket as they are saved.
 */
export function KitchenPrinter() {
  return (
    <OwnerSync>
      <Kitchen />
    </OwnerSync>
  );
}

function Kitchen() {
  const client = useClient();
  useSyncEvents(
    (event, own) => {
      if (event.kind !== "order.accepted" && !(event.kind === "order.billed" && !own)) return;
      const change = event.changes.find((c) => c.table === "orders");
      const world = client.getSnapshot().world;
      const order = change ? world.orders[change.id] : undefined;
      const shop = order ? world.shops[order.shopId] : undefined;
      if (order && shop) autoKitchen(order, shop);
    },
    [client]
  );
  return null;
}
