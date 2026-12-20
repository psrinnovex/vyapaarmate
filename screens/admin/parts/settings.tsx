"use client";

import { useNow } from "@/features/sync/react";
import { ago, time } from "@/features/sync/format";
import type { ConsoleSettings } from "@/server/admin/settings";
import { dm } from "./kit";
import { useAdminGet } from "./team-live";

const HOUR = 60 * 60 * 1000;

function Fact({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return (
    <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
      <span className="muted">{k}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }} className={muted ? "muted" : undefined}>{v}</span>
    </p>
  );
}

/** How payments, WhatsApp and email are set up on this deployment, read from the server. */
export function SetupFacts() {
  const { data, error } = useAdminGet<ConsoleSettings>("/api/v2/admin/settings", 60_000);
  const now = useNow(30_000);
  const when = (at: number | null) => (!at ? "None yet" : now && now - at < 6 * HOUR ? ago(at, now) : `${dm(at)}, ${time(at)}`);
  if (error) return <p className="muted" style={{ fontSize: 15, marginTop: 8 }}>{error}</p>;
  if (!data) return <p className="muted" style={{ fontSize: 15, marginTop: 8 }}>Loading</p>;
  const plans = data.plans.gateway === "sandbox" ? "Test payments, no money moves" : !data.plans.keys ? "Cashfree, keys not set" : data.plans.live ? "Cashfree, live" : "Cashfree test account";
  const own = data.shops.active ? `, ${data.shops.active} on their own Cashfree${data.shops.onboarding ? `, ${data.shops.onboarding} setting up` : ""}` : data.shops.onboarding ? `, ${data.shops.onboarding} setting up their own Cashfree` : "";
  const codes = data.codes.phone && data.codes.email ? "WhatsApp and email" : data.codes.phone ? "WhatsApp only" : data.codes.email ? "Email only" : "Nowhere, sign-in is blocked";
  return (
    <div style={{ marginTop: "8px", fontSize: "15px" }}>
      <Fact k="Plan billing" v={plans} />
      <Fact k="Renewals" v="Pay each period, or UPI AutoPay" />
      <Fact k="Cashfree webhook address" v={data.plans.webhook} />
      <Fact k="Last plan webhook" v={when(data.plans.lastWebhook)} muted={!data.plans.lastWebhook} />
      <Fact k="Shop payments" v={`Direct UPI to shops${own}`} />
      <Fact k="Last shop webhook" v={when(data.shops.lastWebhook)} muted={!data.shops.lastWebhook} />
      <Fact k="WhatsApp" v={data.whatsapp ? "Connected" : "Not connected, messages only go to the server log"} muted={!data.whatsapp} />
      <Fact k="Email" v={data.email ? "Connected" : "Not connected, emails only go to the server log"} muted={!data.email} />
      <Fact k="Sign-in codes go by" v={codes} muted={!data.codes.phone && !data.codes.email} />
      <Fact k="Tax invoices" v={data.invoices ? "Ready" : "Held until the GSTIN is set"} muted={!data.invoices} />
      {data.keyRotation && <Fact k="Shop keys" v="Moving to a new encryption key, the old one still reads them" />}
    </div>
  );
}
