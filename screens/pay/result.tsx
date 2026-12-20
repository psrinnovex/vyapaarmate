"use client";

import { useEffect, useState } from "react";
import { rupees } from "@/features/billing/plans";

/**
 * Back from the gateway: asks the server what happened (the link itself proves nothing), then
 * returns to the plan, the order or the app.
 */

interface Seen {
  status: string;
  total?: number;
  planName?: string;
  cycle?: string;
  failure?: string | null;
  periodEnd?: number;
  /** A balance top-up: the balance after it. */
  balance?: number | null;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

export function PayResult({ id, to }: { id: string; to: string }) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    let live = true;
    let tries = 0;
    const url = id.startsWith("bo_") ? `/api/v2/billing/orders/${id}` : id.startsWith("ft_") ? `/api/v2/billing/topups/${id}` : `/api/v2/payments/order/${id}`;
    const look = async () => {
      tries += 1;
      try {
        const res = await fetch(url, { cache: "no-store" });
        const data = (await res.json()) as Seen;
        if (!live) return;
        setSeen(data);
        if (data.status === "created" && tries < 30) window.setTimeout(look, 2000);
        else if (data.status === "created") setGaveUp(true);
      } catch {
        if (live && tries < 30) window.setTimeout(look, 3000);
      }
    };
    void look();
    return () => {
      live = false;
    };
  }, [id]);
  const done = seen && seen.status !== "created";
  const paid = seen?.status === "paid";
  useEffect(() => {
    // Apps get their answer straight back; the website waits for a tap.
    if (done && !to.startsWith("/")) window.location.href = `${to}${to.includes("?") ? "&" : "?"}payment=${id}&status=${seen?.status}`;
  }, [done, to, id, seen?.status]);
  const back = to.startsWith("/") ? to : `${to}${to.includes("?") ? "&" : "?"}payment=${id}&status=${seen?.status ?? "created"}`;
  return (
    <main style={{ maxWidth: "440px", margin: "0 auto", padding: "56px 20px", minHeight: "100dvh", display: "flex", flexDirection: "column", gap: "16px" }} aria-live="polite">
      {!done ? (
        <>
          <span className="live" aria-hidden="true" />
          <h1 className="d" style={{ fontSize: "30px" }}>
            {gaveUp ? "Still waiting for your bank" : "Checking your payment"}
          </h1>
          <p style={{ fontSize: "16px" }}>{gaveUp ? "If money left your account, it is confirmed within a few minutes, or your bank returns it within 5 working days. You can close this page." : "This takes a few seconds"}</p>
        </>
      ) : paid ? (
        <>
          <h1 className="d" style={{ fontSize: "30px" }}>
            Payment received
          </h1>
          <div className="slip" style={{ padding: "20px" }}>
            <p style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{seen?.planName ? `${seen.planName}, 1 ${seen.cycle}` : id.startsWith("ft_") ? "Added to your balance" : "Paid"}</span>
              <b className="num">{rupees(seen?.total ?? 0)}</b>
            </p>
            {seen?.periodEnd ? (
              <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
                Paid until {dateFmt.format(seen.periodEnd)}. Your GST invoice is in Plan and billing.
              </p>
            ) : null}
            {typeof seen?.balance === "number" ? (
              <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
                Your VyapaarMate balance is {rupees(seen.balance)}. Your GST invoice is in Money
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <h1 className="d" style={{ fontSize: "30px" }}>
            Payment didn&apos;t go through
          </h1>
          <p style={{ fontSize: "16px" }}>{seen?.failure ?? "Nothing was charged. If money left your account, your bank returns it within 5 working days."}</p>
        </>
      )}
      <a className="btn signal lg" style={{ marginTop: "auto" }} href={back}>
        {paid ? "Continue" : done ? "Back to try again" : "Back"}
      </a>
    </main>
  );
}
