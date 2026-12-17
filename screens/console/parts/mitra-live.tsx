"use client";

import { useEffect, useMemo, type ComponentType, type CSSProperties } from "react";
import Link, { useRouter } from "@/ui/link";
import { Icon } from "@/ui/vm";
import { pastDays, type Day, type Scope } from "@/features/mitra/engine";
import { growPlan, type GrowPlan, type GrowTo } from "@/features/mitra/grow";
import { hourNum, hourWord } from "@/features/mitra/words";
import { BUSINESS } from "@/features/sync/business";
import type { FoodType, ShopKind } from "@/features/sync/model";
import { DrawOnView } from "./mitra";
import { OwnerSync, useShopData } from "./shop-ops";

/** A Mitra board's page: the board inside the owner's sync, which every hook below reads from. */
export function mitraBoard(Board: ComponentType) {
  function MitraBoard() {
    return (
      <OwnerSync>
        <Board />
      </OwnerSync>
    );
  }
  return MitraBoard;
}

/**
 * What the website's Mitra boards read: the business, its rows, the time and its earlier days,
 * worked out by the same engine as the phone's (features/mitra). Days before today come from the
 * server's day totals; today is live.
 */
export function useMitraLive(shopId: string = BUSINESS) {
  const { world, ready, now } = useShopData();
  const shop = world.shops[shopId];
  const scope = useMemo<Scope | null>(() => (now ? { world, shopId, now } : null), [world, shopId, now]);
  const days = useMemo(() => (scope ? pastDays(scope) : []), [scope]);
  return { ready: ready && !!scope && !!shop, shop, world, now, scope, days };
}

const GROW_HREF: Record<GrowTo, string> = {
  profile: "/console/settings",
  menu: "/console/menu",
  bank: "/console/settings/bank",
  qr: "/console/qr",
  regulars: "/console/mitra/regulars",
  offerNew: "/console/offers/new",
  tip: "/console/mitra/tip",
  paymentsCheck: "/console/money/check"
};
const GROW_HEADING: Record<GrowPlan["stage"], string> = { setup: "Get ready for orders", first: "Get your first orders", growing: "To grow" };

/** The shop's grow plan from the board's own rows (features/mitra/grow.ts), the same as the phone's. */
export function useGrowPlan(scope: Scope | null, days: Day[]) {
  return useMemo(() => (scope ? growPlan(scope, days) : null), [scope, days]);
}

/** The plan on a Mitra board: where the shop stands, then up to three steps, each opening its screen. */
export function GrowList({ plan, style }: { plan: GrowPlan | null; style?: CSSProperties }) {
  if (!plan || !plan.steps.length) return null;
  return (
    <section data-grow style={{ marginTop: "16px", ...style }}>
      <p className="d" style={{ fontSize: "20px" }}>
        {GROW_HEADING[plan.stage]}
      </p>
      <p className="muted" style={{ fontSize: "14px", lineHeight: 1.4 }}>
        {plan.headline}
      </p>
      <div style={{ marginTop: "4px" }}>
        {plan.steps.map((s, i) => (
          <Link
            key={s.id}
            href={GROW_HREF[s.to]}
            transitionTypes={["nav-forward"]}
            data-grow-step={s.id}
            style={{ display: "flex", gap: "12px", alignItems: "center", padding: "10px 0", borderBottom: i < plan.steps.length - 1 ? "1px solid #dfe3dc" : "none", color: "inherit", textDecoration: "none" }}
          >
            <span className="num" aria-hidden style={{ width: "24px", height: "24px", borderRadius: "12px", background: "#000", color: "#1ec926", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", flexShrink: 0 }}>
              {i + 1}
            </span>
            <span style={{ flex: 1, minWidth: 0, fontSize: "15px", lineHeight: 1.35 }}>
              <b>{s.title}</b>
              <br />
              <span className="muted" style={{ fontSize: "13px" }}>
                {s.why}
              </span>
            </span>
            <Icon name="back" size={16} style={{ transform: "rotate(180deg)", flexShrink: 0 }} />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Sends a clinic or a salon to its own board, as the phone does. */
export function useKindBoard(kind: ShopKind | undefined, here: "food" | "clinic" | "salon") {
  const router = useRouter();
  useEffect(() => {
    const want = kind === "clinic" ? "clinic" : kind === "salon" ? "salon" : kind ? "food" : null;
    if (!want || want === here) return;
    router.replace(want === "food" ? "/console/mitra" : `/console/mitra/${want}`);
  }, [kind, here, router]);
}

/** The FSSAI mark, as on the menu: a green dot for veg, a red triangle for non-veg and egg. */
export function FoodDot({ food }: { food?: FoodType }) {
  if (!food) return null;
  const label = food === "VEG" ? "Vegetarian" : food === "EGG" ? "Contains egg" : "Non-vegetarian";
  return <span role="img" aria-label={label} title={label} className={food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg"} />;
}

/** Average orders by hour, the two busiest in green. */
export function HourBars({ hours, avg, label, height = 92 }: { hours: number[]; avg: number[]; label: string; height?: number }) {
  const max = Math.max(1, ...hours.map((h) => avg[h]));
  const top = [...hours].sort((a, b) => avg[b] - avg[a]).slice(0, 2);
  return (
    <DrawOnView style={{ display: "flex", gap: "6px", alignItems: "flex-end", height: `${height}px`, marginTop: "6px" }}>
      <span className="sr-only">{`${label}: ${hours.map((h) => `${hourWord(h)} about ${Math.round(avg[h])}`).join(", ")}`}</span>
      {hours.map((h) => (
        <div key={h} aria-hidden style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: `${Math.max(4, Math.round((avg[h] / max) * (height - 20)))}px`, borderRadius: "4px 4px 0 0", background: top.includes(h) ? "#1ec926" : "#000" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            {hourNum(h)}
          </span>
        </div>
      ))}
    </DrawOnView>
  );
}

/** Forecast ranges, one bar per day from low to high, with a dot for what really happened when known (red when outside). */
export function RangeBars({ items, label, height = 88 }: { items: { label: string; low: number; high: number; actual?: number; words?: string }[]; label: string; height?: number }) {
  const max = Math.max(1, ...items.map((i) => Math.max(i.high, i.actual ?? 0)));
  const pct = (n: number) => `${Math.round((n / max) * 100)}%`;
  return (
    <DrawOnView style={{ display: "flex", gap: "6px", height: `${height}px`, marginTop: "8px" }}>
      <span className="sr-only">{label}</span>
      {items.map((i, k) => (
        <div key={k} aria-hidden style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center", gridTemplateRows: i.words !== undefined ? "1fr auto auto" : "1fr auto" }}>
          <span style={{ position: "relative", width: "60%", maxWidth: "16px" }}>
            {i.high > 0 && (
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: pct(i.low),
                  height: `max(8px, ${pct(i.high - i.low)})`,
                  borderRadius: "8px",
                  background: "rgba(6,112,42,.18)",
                  border: "1px solid #06702a"
                }}
              />
            )}
            {i.actual !== undefined && (
              <span
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: pct(i.actual),
                  width: "8px",
                  height: "8px",
                  margin: "0 0 -4px -4px",
                  borderRadius: "50%",
                  background: i.actual >= i.low && i.actual <= i.high ? "#000" : "#c21f1f"
                }}
              />
            )}
          </span>
          {i.words !== undefined && (
            <span className="num" style={{ fontSize: "12px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
              {i.words}
            </span>
          )}
          <span className="muted" style={{ fontSize: "11px" }}>
            {i.label}
          </span>
        </div>
      ))}
    </DrawOnView>
  );
}
