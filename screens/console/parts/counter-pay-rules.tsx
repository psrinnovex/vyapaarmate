"use client";

import { useState } from "react";
import { useClient, useSnapshot } from "@/features/sync/react";
import { Inp, Seg, SEG_STYLE, toast } from "@/ui/vm";
import { COUNTER_SHOP, OwnerSync } from "./live";

/**
 * Who may order through VyapaarMate and pay at the counter (docs/fees-and-trust.md). Saved on the
 * shop at once; the checkout and the server both follow it. Missed orders also count against a
 * customer across every shop, so people who don't come end up paying when they order.
 */
export function CounterPayRules() {
  return (
    <OwnerSync>
      <Rules />
    </OwnerSync>
  );
}

const CHOICES: { id: "all" | "known" | "off"; label: string; sub: string }[] = [
  { id: "all", label: "Everyone", sub: "With a verified number and no recent missed orders" },
  { id: "known", label: "Regulars", sub: "Only people who have paid here before; new customers pay when ordering" },
  { id: "off", label: "Nobody", sub: "Everyone pays by UPI when ordering" }
];

function Rules() {
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  const client = useClient();
  const saved = shop?.counterMax ? String(shop.counterMax / 100) : "";
  const [max, setMax] = useState(saved);
  // When the saved limit changes, here or on another device, the box shows it.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setMax(saved);
  }
  if (!shop) return null;
  const clinic = shop.kind === "clinic";
  const current = shop.counterPay ?? "all";
  const save = (patch: { counterPay?: "all" | "known" | "off"; counterMax?: number }) => {
    const r = client.mutate("shop.update", { shopId: shop.id, patch });
    if (r.ok) toast("Saved", { tone: "ok", ms: 1400 });
  };
  const word = clinic || shop.kind === "salon" ? "book" : "order";
  return (
    <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
      <p style={{ fontWeight: 600 }}>Pay at the {clinic ? "clinic" : shop.kind === "salon" ? "salon" : "counter"}</p>
      <p className="muted" style={{ fontSize: 14, marginTop: -6 }}>
        Who can {word} online and pay when they come
      </p>
      <Seg items={CHOICES.map((c) => c.label)} index={CHOICES.findIndex((c) => c.id === current)} onChange={(i) => save({ counterPay: CHOICES[i].id })} label="Who can pay when they come" {...SEG_STYLE} />
      <p className="muted" style={{ fontSize: 13, marginTop: -4 }}>
        {CHOICES.find((c) => c.id === current)?.sub}
      </p>
      <label className="lbl">
        Above this amount, pay when {word}ing
        <Inp
          inputMode="numeric"
          value={max}
          placeholder="No limit"
          pre={<span className="muted" style={{ marginRight: 6 }}>₹</span>}
          onChange={(e) => setMax(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
          onBlur={() => {
            const paise = max ? Number(max) * 100 : 0;
            if (paise !== (shop.counterMax ?? 0)) save({ counterMax: paise });
          }}
        />
        <span className="hint">Big {clinic ? "bookings" : "orders"} are paid ahead, so a no-show costs you nothing</span>
      </label>
      <div className="panel" style={{ padding: "12px 14px", fontSize: 14, lineHeight: 1.5 }}>
        <b>Cancelling and no-shows</b>
        <br />
        Customers cancel free until you accept. After that, an unpaid {clinic || shop.kind === "salon" ? "booking" : "order"} can still be cancelled{clinic ? " any time" : ", marked late"}, so they tell you instead of not coming. Paid orders: they call you.
        {clinic
          ? " Missed appointments free the time and never count against a patient."
          : " If nobody comes, tap Not collected 30 minutes after it is ready (15 minutes after a booking): no fees for it, and customers who miss twice pay ahead everywhere for a while."}
      </div>
    </div>
  );
}
