"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "@/ui/vm";
import { useClient, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import type { Order } from "@/features/sync/model";
import { chime, COUNTER_SHOP, Connecting, stepAt, typeWord, useClock, useKeys, useListKeys, useUnlockSound } from "@/screens/console/parts/live";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32 };

function ageColour(minutes: number) {
  return minutes >= 10 ? "#c21f1f" : minutes >= 5 ? "#8a5a00" : "#06702a";
}

/** B53 Kitchen screen: accepted orders as tickets, oldest first; one tap marks one ready. */
export function Kitchen() {
  const { world, ready, status } = useSnapshot();
  const client = useClient();
  const now = useClock(5_000);
  const reduce = useReducedMotion();
  const shop = world.shops[COUNTER_SHOP];
  const [hlId, setHlId] = useState<string | null>(null);
  useUnlockSound();
  useSyncEvents((event) => {
    if (event.shopId === COUNTER_SHOP && event.kind === "order.accepted") chime("order");
  });

  const { tickets, next, make, stock } = useMemo(() => {
    const orders = Object.values(world.orders).filter((o) => o.shopId === COUNTER_SHOP);
    const tickets = orders.filter((o) => o.status === "ACCEPTED" || o.status === "PREPARING").sort((a, b) => (stepAt(a, "ACCEPTED") ?? a.createdAt) - (stepAt(b, "ACCEPTED") ?? b.createdAt));
    const next = orders.filter((o) => o.status === "NEW").sort((a, b) => a.token - b.token);
    const drinks = new Set(Object.values(world.categories).filter((c) => c.shopId === COUNTER_SHOP && /drink/i.test(c.name)).map((c) => c.id));
    const totals = new Map<string, number>();
    let drinkCount = 0;
    for (const t of tickets)
      for (const l of t.lines) {
        if (drinks.has(world.items[l.itemId]?.categoryId ?? "")) drinkCount += l.qty;
        else totals.set(l.name, (totals.get(l.name) ?? 0) + l.qty);
      }
    const make = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name, qty]) => ({ name, qty }));
    if (drinkCount) make.push({ name: drinkCount === 1 ? "drink" : "drinks", qty: drinkCount });
    const stock = Object.values(world.items).find((i) => i.shopId === COUNTER_SHOP && i.stock !== null);
    return { tickets, next, make, stock };
  }, [world]);

  const ready_ = (o: Order) => {
    const result = client.mutate("order.status", { orderId: o.id, status: "READY" });
    if (result.ok) toast(`#${o.token} ready. The counter and the customer can see it.`, { tone: "ok" });
  };
  const hl = tickets.find((t) => t.id === hlId) ?? null;
  useListKeys({
    count: tickets.length,
    onMove: (d) => {
      const i = hl ? tickets.indexOf(hl) : -1;
      const n = tickets[Math.max(0, Math.min(tickets.length - 1, i < 0 ? 0 : i + d))];
      if (n) setHlId(n.id);
    },
    onOpen: () => hl && ready_(hl)
  });
  useKeys({
    r: () => {
      const t = hl ?? tickets[0];
      if (t) ready_(t);
      else toast("No tickets to mark ready.", { tone: "info" });
    }
  });

  return (
    <>
      <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
        <h1 className="d" style={{ fontSize: "30px", color: "#fff", flex: "1" }}>
          Kitchen, {shop?.name ?? "Sri Sai Tiffins"}
        </h1>
        <span style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "15px", fontWeight: "600" }}>
          <span className="live" style={status === "live" ? undefined : { background: "#7c847a" }} />
          {status === "live" ? "Live" : status === "offline" ? "Offline, saved" : "Connecting"}
        </span>
        <span className="num" style={{ fontSize: "28px" }} aria-label="Time now">
          {now ? time(now) : ""}
        </span>
      </div>
      {!ready ? (
        <Connecting dark />
      ) : (
        <div className="kds-grid">
          <AnimatePresence initial={false}>
            {tickets.map((o) => {
              const started = stepAt(o, "ACCEPTED") ?? o.createdAt;
              const m = now ? Math.max(0, Math.floor((now - started) / 60_000)) : 0;
              const colour = ageColour(m);
              return (
                <motion.section
                  key={o.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: -20, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                  transition={SPRING}
                  data-hl-id={o.id}
                  aria-label={`Order ${o.token}, ${m} minutes`}
                  className={hlId === o.id ? "live-hl" : undefined}
                  style={{ background: "#fff", color: "#000", borderRadius: "16px", padding: "16px", borderTop: `10px solid ${colour}`, transition: "border-color 600ms" }}
                >
                  <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span className="num" style={{ fontSize: "44px", lineHeight: "1" }}>
                      #{o.token}
                    </span>
                    <span className="num" style={{ fontSize: "22px", color: colour }}>
                      {m} min
                    </span>
                  </p>
                  <p style={{ fontWeight: "700", marginTop: "4px" }}>
                    {typeWord(o.type)}, {o.customer.split(" ")[0]}
                  </p>
                  <ul style={{ listStyle: "none", padding: "0", margin: "12px 0 0", fontSize: "22px", lineHeight: "1.4" }}>
                    {o.lines.map((l) => (
                      <li key={l.itemId}>
                        <b className="num">{l.qty}</b> {l.name}
                      </li>
                    ))}
                  </ul>
                  {o.note && <p style={{ background: "#fff1d6", color: "#8a5a00", borderRadius: "8px", padding: "8px 10px", marginTop: "10px", fontWeight: "700" }}>{o.note}</p>}
                  <button type="button" className="btn signal lg" style={{ width: "100%", marginTop: o.note ? "14px" : "18px" }} onClick={() => ready_(o)} title={`Mark #${o.token} ready (R)`}>
                    Ready
                  </button>
                </motion.section>
              );
            })}
            <motion.section key="next" layout={!reduce} style={{ border: "2px dashed #465045", borderRadius: "16px", padding: "16px", color: "#a6ada3" }}>
              <p style={{ fontWeight: "700", color: "#fff" }}>Next in</p>
              <p style={{ fontSize: "18px", marginTop: "8px" }}>
                {next.length
                  ? `${next
                      .slice(0, 3)
                      .map((o) => `#${o.token}`)
                      .join(next.length === 2 ? " and " : ", ")}${next.length > 3 ? ` and ${next.length - 3} more` : ""} appear${next.length === 1 ? "s" : ""} here as soon as the counter accepts ${next.length === 1 ? "it" : "them"}.`
                  : "New orders appear here as soon as the counter accepts them."}
              </p>
            </motion.section>
          </AnimatePresence>
        </div>
      )}
      <div className="raised" style={{ marginTop: "18px", padding: "14px 18px", display: "flex", gap: "12px 24px", flexWrap: "wrap", fontSize: "18px" }}>
        <span style={{ color: "#a6ada3" }}>To make now:</span>
        {make.length ? (
          make.map((m) => (
            <span key={m.name}>
              <b className="num" style={{ fontSize: "22px" }}>
                {m.qty}
              </b>{" "}
              {m.name}
            </span>
          ))
        ) : (
          <span>nothing, all caught up</span>
        )}
        {stock && (
          <span style={{ marginLeft: "auto", color: "#a6ada3" }}>
            {stock.name}: {stock.available ? `${stock.stock} left in stock` : "sold out"}
          </span>
        )}
      </div>
    </>
  );
}
