"use client";

import "@/screens/join/parts/forms.css";
import { useEffect, useState } from "react";
import { billing, type GatewayAccount } from "@/features/billing/client";
import { syncMode } from "@/features/sync/runtime";
import { istDate } from "@/screens/join/parts/checks";
import { Field, FieldError, FormProvider, useLocalForm } from "@/screens/join/parts/form";
import { Sheet, toast } from "@/ui/vm";

const SIGN_UP = "https://merchant.cashfree.com/merchants/signup";
const NONE: GatewayAccount = { status: "none", mode: null, appId: null, checkedAt: null, site: "", autoConfirm: false };
const row = { display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" } as const;

const appIdCheck = (v: string) => (!v.trim() ? "Add the App ID" : /^[A-Za-z0-9_-]{6,80}$/.test(v.trim()) ? null : "Copy the App ID exactly as Cashfree shows it");
const secretCheck = (v: string) => (!v.trim() ? "Add the secret key" : /^[A-Za-z0-9_\-.]{8,200}$/.test(v.trim()) ? null : "Copy the secret key exactly as Cashfree shows it");

/**
 * B44 on real data: the shop's own Cashfree account, on every plan. The owner pastes the App ID
 * and secret key from their own Cashfree dashboard; customers then pay online into that account,
 * orders show Paid by themselves and cancelled orders are refunded through it. VyapaarMate holds no
 * gateway account for the shop's money.
 */
export function GatewayCard() {
  const [state, setState] = useState<GatewayAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { form, vals, reset } = useLocalForm({ appId: "", secret: "" });
  useEffect(() => {
    if (syncMode() !== "remote") return;
    let live = true;
    billing
      .account()
      .then((a) => live && setState(a))
      .catch(() => live && setState(NONE));
    return () => {
      live = false;
    };
  }, []);
  if (syncMode() !== "remote" || !state) return null;

  const start = () => {
    reset({ appId: "", secret: "" });
    setError(null);
    setOpen(true);
  };
  const save = async () => {
    if (busy || !form.validateAll()) return;
    setBusy(true);
    setError(null);
    try {
      const next = await billing.connect({ appId: String(vals.appId).trim(), secret: String(vals.secret).trim() });
      setState(next);
      setOpen(false);
      reset({ appId: "", secret: "" });
      toast("Cashfree connected. Customers can pay online now", { tone: "ok" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      setState(await billing.disconnect());
      toast("Keys removed. Customers pay your UPI ID again", { tone: "ok" });
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  const active = state.status === "active";
  const paused = state.status === "suspended";
  const site = state.site || (typeof window === "undefined" ? "" : window.location.origin);
  return (
    <div className="card" style={{ padding: "16px", marginTop: "12px" }}>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <b>Payments checked automatically</b>
        <span style={{ display: "flex", gap: "4px" }}>
          {active && state.mode === "sandbox" ? <span className="chip wait">Test keys</span> : null}
          <span className={`chip${active ? " ok" : paused ? " bad" : ""}`}>{active ? "On" : paused ? "Paused" : "Off"}</span>
        </span>
      </p>
      <p style={{ fontSize: "14px", marginTop: "4px", lineHeight: "1.45" }}>
        {active
          ? "Customers can pay by UPI, card or netbanking into your own Cashfree account. Orders show Paid as soon as the money arrives, and cancelled orders are refunded automatically."
          : paused
            ? "Cashfree refused your saved keys, so customers pay your UPI ID for now. Add your current keys to turn it back on."
            : "Connect your own Cashfree account and customers can pay by UPI, card or netbanking. Orders show Paid by themselves, refunds go back automatically, and the money settles to your bank, never to us."}
      </p>
      {active || paused ? (
        <div style={{ fontSize: "15px", marginTop: "8px" }}>
          <p style={row}>
            <span className="muted">Cashfree App ID</span>
            <span className="num" style={{ overflowWrap: "anywhere" }}>
              {state.appId}
            </span>
          </p>
          {state.checkedAt ? (
            <p style={row}>
              <span className="muted">Checked with Cashfree</span>
              <span>{istDate(state.checkedAt)}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        <button type="button" className={`btn ${active ? "out" : "signal"} sm`} onClick={start}>
          {active || paused ? "Replace keys" : "Add your Cashfree keys"}
        </button>
        {active || paused ? (
          <button type="button" className={`btn ghost sm${busy ? " busy" : ""}`} onClick={() => void remove()}>
            Remove keys
          </button>
        ) : null}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label="Your Cashfree keys" dialog>
        <FormProvider form={form}>
          <form
            data-form
            style={{ display: "grid", gap: "12px" }}
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <p className="d" style={{ fontSize: "24px" }}>
              Your Cashfree keys
            </p>
            <ol style={{ display: "grid", gap: "8px", paddingLeft: "20px", fontSize: "14px", lineHeight: "1.45" }}>
              <li>
                <a href={SIGN_UP} target="_blank" rel="noreferrer" style={{ fontWeight: 600, color: "inherit" }}>
                  Sign up at Cashfree
                </a>{" "}
                with your business PAN and bank account. Cashfree checks your KYC, usually within a few working days.
              </li>
              <li>In Cashfree&apos;s dashboard, switch to Production, open Developers, then API keys, and generate your keys.</li>
              <li>
                Open Developers, then Whitelisting, and add <b style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{site}</b> as your website, so the payment page opens for your
                customers.
              </li>
              <li>Paste the App ID and secret key below.</li>
            </ol>
            <Field name="appId" label="App ID" check={appIdCheck} autoComplete="off" spellCheck={false} autoCapitalize="off" />
            <Field name="secret" label="Secret key" check={secretCheck} type="password" autoComplete="off" spellCheck={false} autoCapitalize="off" />
            <p className="muted" style={{ fontSize: "13px", lineHeight: "1.45" }}>
              We check the keys with Cashfree before saving. The secret key is stored encrypted and is never shown again. Cashfree charges its own fee on each payment;
              VyapaarMate takes nothing from it.
            </p>
            {error ? <FieldError>{error}</FieldError> : null}
            <button type="submit" className={`btn signal lg${busy ? " busy" : ""}`}>
              Check and save
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </form>
        </FormProvider>
      </Sheet>
    </div>
  );
}
