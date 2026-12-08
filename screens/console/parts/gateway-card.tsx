"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { billing } from "@/features/billing/client";
import { syncMode } from "@/features/sync/runtime";
import { toast } from "@/ui/vm";

/**
 * B44 on real data: the Pro auto-confirm lane. The shop connects its own Cashfree account; then
 * customers can pay online and orders show Paid as soon as the money arrives (to the shop).
 */
export function GatewayCard() {
  const [state, setState] = useState<{ status: string; autoConfirm: boolean } | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (syncMode() !== "remote") return;
    let live = true;
    billing
      .account()
      .then((a) => live && setState(a))
      .catch(() => live && setState({ status: "none", autoConfirm: false }));
    billing
      .summary()
      .then((s) => live && setPlan(s.plan))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [version]);
  if (syncMode() !== "remote" || !state) return null;
  const go = async () => {
    setBusy(true);
    try {
      const { url } = await billing.connect("/console/settings/bank");
      window.location.href = url;
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
      setBusy(false);
    }
  };
  const off = async () => {
    setBusy(true);
    try {
      await billing.disconnect();
      toast("Disconnected. Customers pay your UPI ID again.", { tone: "ok" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const active = state.status === "active";
  return (
    <div className="card" style={{ padding: "16px", marginTop: "12px" }}>
      <p style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
        <b>Payments checked automatically</b>
        <span className={`chip${active ? " ok" : state.status === "suspended" ? " bad" : ""}`}>
          {active ? "On" : state.status === "onboarding" ? "Setting up" : state.status === "suspended" ? "Paused" : "Pro"}
        </span>
      </p>
      <p style={{ fontSize: "14px", marginTop: "4px" }}>
        {active
          ? "Customers can pay by UPI, card or netbanking through your own Cashfree account. Orders show Paid as soon as the money arrives, and cancelled orders are refunded automatically."
          : state.status === "onboarding"
            ? "Finish Cashfree's set-up: PAN, Aadhaar and your bank account. Until then customers pay your UPI ID."
            : state.status === "suspended"
              ? "Cashfree paused this account. Customers pay your UPI ID until it is sorted out with Cashfree."
              : "Connect your own Cashfree account. The money settles to your bank, never to us. Cashfree charges 0% on your first ₹20 lakh until 31 March 2027, then 1.95% + GST."}
      </p>
      <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        {active ? (
          <button type="button" className={`btn out sm${busy ? " busy" : ""}`} onClick={() => void off()}>
            Disconnect
          </button>
        ) : plan === "pro" ? (
          <>
            <button type="button" className={`btn signal sm${busy ? " busy" : ""}`} onClick={() => void go()}>
              {state.status === "onboarding" ? "Continue set-up" : "Connect Cashfree"}
            </button>
            {state.status === "onboarding" && (
              <button type="button" className="btn ghost sm" onClick={() => setVersion((v) => v + 1)}>
                Check again
              </button>
            )}
          </>
        ) : (
          <Link className="btn out sm" href="/console/settings/plan/change" transitionTypes={["nav-forward"]}>
            Comes with Pro
          </Link>
        )}
      </div>
    </div>
  );
}
