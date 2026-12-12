"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";
import { inr } from "@/features/sync/format";
import { statusWord } from "@/features/sync/model";
import { useNow } from "@/features/sync/react";
import { resetDemo } from "@/features/sync/runtime";
import { DEMO_OWNER_SHOP } from "@/features/sync/seed";
import { Act, Icon, Switch } from "@/ui/vm";
import { DEVICE_NAMES, clockTime, describe, dotState, useDevice, useShopItems, useShopLog } from "./sync-bits";

const OWNER_ITEMS = ["Masala dosa", "Idli (2)", "Medu vada (2)", "Filter coffee"];
const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };
const row = { display: "flex", gap: 12, alignItems: "center", padding: "12px 0", color: "inherit" } as const;

function Internet({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
      <span>Internet</span>
      <Switch label={label} on={on} onChange={onChange} />
    </p>
  );
}

function Heading({ name, status, pending }: { name: string; status: Parameters<typeof dotState>[0]; pending: number }) {
  return (
    <p style={{ fontSize: 13, fontWeight: 600, display: "flex", gap: 8, alignItems: "center" }} className="muted">
      <span className="live" data-state={dotState(status, pending)} style={{ width: 8, height: 8 }} />
      {name}, {status === "offline" ? "offline" : "online"}
    </p>
  );
}

/** W06: three real screens of the demo shop on one live log, each with its own internet switch. */
export function SyncLab() {
  const phone = useDevice("lab-phone");
  const counter = useDevice("lab-counter");
  const customer = useDevice("lab-customer");
  const log = useShopLog(customer.client, 8);
  const reduce = useReducedMotion();
  const phoneItems = useShopItems(phone.snap.world, OWNER_ITEMS);
  const menu = useShopItems(customer.snap.world, OWNER_ITEMS);
  const orders = useMemo(
    () =>
      Object.values(counter.snap.world.orders)
        .filter((o) => o.shopId === DEMO_OWNER_SHOP && !["DELIVERED", "CANCELLED"].includes(o.status))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 3),
    [counter.snap.world.orders]
  );
  const counterOffline = counter.snap.status === "offline";
  const waiting = [
    ...phone.snap.pending.map((m) => ({ id: m.id, who: "owner phone", text: describe(m, phone.snap.world), offline: phone.snap.status === "offline" })),
    ...counter.snap.pending.map((m) => ({ id: m.id, who: "counter screen", text: describe(m, counter.snap.world), offline: counterOffline }))
  ];

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <div className="card" style={{ flex: "1 1 300px", borderRadius: 18, padding: 16, minHeight: 360, display: "flex", flexDirection: "column" }}>
          <Heading name="Owner's phone" status={phone.snap.status} pending={phone.snap.pending.length} />
          {phone.snap.pending.length > 0 && (
            <div className="chip wait" style={{ marginTop: 12, alignSelf: "flex-start" }}>
              <Icon name={phone.snap.status === "offline" ? "wifioff" : "refresh"} size={14} />
              {phone.snap.status === "offline" ? `Offline, ${phone.snap.pending.length} waiting` : "Sending"}
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            {phoneItems.map((item, i) => (
              <div key={item.id} style={{ ...row, borderBottom: i < phoneItems.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                  <b>{item.name}</b>
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    {!item.available ? "Sold out" : item.stock !== null ? `${item.stock} left` : "Available"}
                  </span>
                </span>
                <Switch label={`${item.name} available`} on={item.available} disabled={!phone.snap.ready} onChange={(on) => phone.client.mutate("item.available", { itemId: item.id, available: on })} />
              </div>
            ))}
          </div>
          <div style={{ marginTop: "auto" }}>
            <Internet label="Owner's phone has internet" on={phone.snap.status !== "offline"} onChange={(on) => phone.client.setOnline(on)} />
          </div>
        </div>

        <div className="card" style={{ flex: "1 1 300px", borderRadius: 18, padding: 16, minHeight: 360, display: "flex", flexDirection: "column" }}>
          <Heading name="Counter screen" status={counter.snap.status} pending={counter.snap.pending.length} />
          {counter.snap.pending.length > 0 && (
            <div className="chip wait" style={{ marginTop: 12, alignSelf: "flex-start" }}>
              <Icon name={counterOffline ? "wifioff" : "refresh"} size={14} />
              {counterOffline ? `Offline, ${counter.snap.pending.length} ${counter.snap.pending.length === 1 ? "change" : "changes"} waiting` : "Sending"}
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            {counter.snap.pending.map((m, i) => (
              <div key={m.id} style={{ ...row, borderBottom: "1px solid #dfe3dc" }} data-i={i}>
                <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                  <b>{describe(m, counter.snap.world)}</b>
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    Saved on this screen
                  </span>
                </span>
                <span className="chip wait">Waiting</span>
              </div>
            ))}
            {orders.map((o, i) => {
              const accept = o.status === "NEW";
              const unpaid = !accept && o.pay === "PENDING";
              const at = counter.snap.flashes[o.id];
              return (
                <div key={o.id} style={{ ...row, borderBottom: i < orders.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span key={at ?? 0} className={at ? "flash" : undefined} style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                    <b>
                      <span className="num">#{o.token}</span> {o.customer}
                    </b>
                    <br />
                    <span className="muted" style={{ fontSize: 14 }}>
                      {inr(o.total)}, {o.pay === "COMPLETED" ? "paid" : o.method === "CASH" ? "cash" : "UPI pending"}, {statusWord("tiffin", o.status, o.type).toLowerCase()}
                    </span>
                  </span>
                  {accept ? (
                    <button type="button" className="btn signal sm" onClick={() => counter.client.mutate("order.status", { orderId: o.id, status: "ACCEPTED" })}>
                      Accept
                    </button>
                  ) : unpaid ? (
                    <button type="button" className="btn out sm" onClick={() => counter.client.mutate("payment.record", { orderId: o.id, method: o.method })}>
                      {o.method === "CASH" ? "Cash" : "Received"} {inr(o.total)}
                    </button>
                  ) : (
                    <span className="chip ok">Paid</span>
                  )}
                </div>
              );
            })}
            {!orders.length && !counter.snap.pending.length && (
              <p className="muted" style={{ fontSize: 15, padding: "12px 0" }}>
                No open orders. A customer orders every minute or so.
              </p>
            )}
          </div>
          <div style={{ marginTop: "auto" }}>
            <Internet label="Counter screen has internet" on={!counterOffline} onChange={(on) => counter.client.setOnline(on)} />
          </div>
        </div>

        <div className="card" style={{ flex: "1 1 300px", borderRadius: 18, padding: 16, minHeight: 360 }}>
          <p style={{ fontSize: 13, fontWeight: 600, display: "flex", gap: 8, alignItems: "center" }} className="muted">
            <span className="live" data-state={dotState(customer.snap.status)} style={{ width: 8, height: 8 }} />
            Customer&apos;s phone
          </p>
          <div style={{ marginTop: 12 }}>
            {menu.map((item, i) => {
              const at = customer.snap.flashes[item.id];
              return (
                <div key={item.id} style={{ ...row, borderBottom: i < menu.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span key={at ?? 0} className={at ? "flash" : undefined} style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                    <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="veg" />
                      <b style={item.available ? undefined : { color: "#5b6259" }}>{item.name}</b>
                    </span>
                    {!item.available && (
                      <span className="muted" style={{ fontSize: 14 }}>
                        Sold out{at ? ", just now" : ""}
                      </span>
                    )}
                  </span>
                  <span className={`num${item.available ? "" : " muted"}`}>{inr(item.price)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="night s-lab-log" style={{ borderRadius: 18, padding: 18, marginTop: 16 }} aria-live="polite">
        <p style={{ color: "#a6ada3", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          The shop&apos;s log
          <Act style={{ color: "#a6ada3", fontFamily: "var(--font-instrument), Arial, sans-serif" }} onClick={() => resetDemo()}>
            Start the sample shop over
          </Act>
        </p>
        <AnimatePresence initial={false}>
          {log.map((e) => (
            <motion.p key={e.id} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={SPRING}>
              <span style={{ color: "#1ec926" }}>#{e.seq}</span> {clockTime(e.at)} {DEVICE_NAMES[e.by] ?? e.by}: {e.summary}
            </motion.p>
          ))}
        </AnimatePresence>
        {!log.length && <p style={{ color: "#a6ada3" }}>Nothing yet. Switch an item off on the owner&apos;s phone.</p>}
        {waiting.map((w) => (
          <p key={w.id} style={{ color: "#a6ada3" }}>
            {w.offline ? "waiting" : "sending"}, {w.who}: {w.text}
            {w.offline ? " (sends when online)" : ""}
          </p>
        ))}
      </div>
    </>
  );
}

/** W05: the sample shop, live, under the three ways in. */
export function DemoLive() {
  const owner = useDevice("lab-counter");
  const now = useNow(15_000);
  const world = owner.snap.world;
  const shop = world.shops[DEMO_OWNER_SHOP];
  const today = Object.values(world.orders).filter((o) => o.shopId === DEMO_OWNER_SHOP && now - o.createdAt < 18 * 3600_000 && o.status !== "CANCELLED");
  const money = today.filter((o) => o.pay === "COMPLETED").reduce((sum, o) => sum + o.total, 0);
  const last = today.sort((a, b) => b.createdAt - a.createdAt)[0];
  return (
    <p className="muted" style={{ fontSize: 15, marginTop: 10, display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }} aria-live="polite">
      <span className="live" data-state={dotState(owner.snap.status)} style={{ width: 8, height: 8 }} />
      {owner.snap.ready && shop ? (
        <>
          {/* Whole phrases, so each one reads right in every language; the customer's name stays as typed. */}
          <span style={{ color: "#000", fontWeight: 600 }}>
            {shop.name} {shop.open ? "is open" : "is closed"}
          </span>
          <span>{today.length === 1 ? "1 order today" : `${today.length} orders today`}</span>
          <span>{inr(money)} paid</span>
          {last && (
            <span>
              Latest #{last.token},{" "}
              <span translate="no">{last.customer}</span>
            </span>
          )}
          <Act style={{ fontWeight: 600 }} onClick={() => resetDemo()}>
            Start the sample shop over
          </Act>
        </>
      ) : (
        <span>Opening the sample shop</span>
      )}
    </p>
  );
}
