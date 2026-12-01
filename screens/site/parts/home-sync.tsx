"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { inr } from "@/features/sync/format";
import { Switch } from "@/ui/vm";
import { DEVICE_NAMES, dotState, statusWords, useDevice, useShopItems, useShopLog } from "./sync-bits";

const SHOWN = ["Masala dosa", "Idli (2)", "Filter coffee"];
const SPRING = { type: "spring" as const, stiffness: 380, damping: 32 };

/**
 * W01 "Change it once. Every screen knows.": the owner's phone and the counter screen are two
 * real demo devices on one shop log. Switch an item off, or the phone's internet, and watch.
 */
export function HomeSync() {
  const phone = useDevice("lab-phone");
  const counter = useDevice("lab-counter");
  const phoneItems = useShopItems(phone.snap.world, SHOWN);
  const counterItems = useShopItems(counter.snap.world, SHOWN);
  const log = useShopLog(counter.client, 6);
  const reduce = useReducedMotion();
  const pending = phone.snap.pending.length;
  const offline = phone.snap.status === "offline";
  const waitingItem = offline && pending ? phone.snap.pending.map((m) => phoneItems.find((i) => i.id === (m.args as { itemId?: string }).itemId)).find(Boolean) : undefined;
  const counterView = waitingItem ? counterItems.find((i) => i.id === waitingItem.id) : undefined;

  return (
    <>
      <div className="s-sync-row">
        <div className="s-sync-phone">
          <p className="s-sync-label">
            <span className="live" data-state={dotState(phone.snap.status, pending)} />
            Owner&apos;s phone
            <span className="s-sync-state">{statusWords(phone.snap.status, pending, phone.snap.ready)}</span>
          </p>
          <div className="s-sync-bezel">
            <div className="s-sync-inner">
              <p className="d only-wide" style={{ fontSize: 22 }}>
                Menu and stock
              </p>
              <div style={{ display: "grid", marginTop: 10 }}>
                {(phoneItems.length ? phoneItems : SHOWN.map((name) => ({ id: name, name, price: 0, available: true }))).map((item, i, all) => (
                  <div key={item.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 0", borderBottom: i < all.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                    <span className="veg" />
                    <span style={{ flex: 1 }}>
                      <b>{item.name}</b>
                      <br />
                      <span className="num muted">{item.price ? inr(item.price) : " "}</span>
                    </span>
                    <Switch label={`${item.name} available`} on={item.available} disabled={!phone.snap.ready} onChange={(on) => phone.client.mutate("item.available", { itemId: item.id, available: on })} />
                  </div>
                ))}
              </div>
              <AnimatePresence initial={false}>
                {pending > 0 && (
                  <motion.p
                    key="pending"
                    className="chip wait"
                    style={{ marginTop: 10, height: "auto", padding: "8px 12px", borderRadius: 10, whiteSpace: "normal" }}
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={SPRING}
                  >
                    {offline ? `${pending} ${pending === 1 ? "change" : "changes"} saved on this phone` : "Sending"}
                  </motion.p>
                )}
              </AnimatePresence>
              <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12, fontSize: 15 }}>
                <Switch label="Phone has internet" on={!offline} onChange={(on) => phone.client.setOnline(on)} />
                Phone has internet
              </div>
            </div>
          </div>
        </div>
        <div className="s-sync-counter">
          <p className="s-sync-label">
            <span className="live" data-state={dotState(counter.snap.status)} />
            Counter screen
            <span className="s-sync-state">{statusWords(counter.snap.status, 0, counter.snap.ready)}</span>
          </p>
          <div>
            <div className="s-sync-monitor">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th style={{ textAlign: "right" }}>Price</th>
                    <th style={{ textAlign: "right" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {counterItems.map((item) => {
                    const at = counter.snap.flashes[item.id];
                    return (
                      <tr key={item.id}>
                        <td>
                          <b>{item.name}</b>
                        </td>
                        <td className="num" style={{ textAlign: "right" }}>
                          {inr(item.price)}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <span key={at ?? 0} className={at ? "flash" : undefined} style={{ display: "inline-block", padding: 2 }}>
                            <span className={`chip ${item.available ? "ok" : "bad"}`}>{item.available ? "Available" : "Sold out"}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="hint" style={{ marginTop: 10 }} aria-live="polite">
                {waitingItem && counterView
                  ? `${counterView.name} still shows ${counterView.available ? "available" : "sold out"} here: the phone is offline, so its change is waiting.`
                  : "Switch an item on the phone; it changes here within a second."}
              </p>
            </div>
            <div className="s-sync-stand" />
          </div>
        </div>
      </div>
      <div className="s-sync-logwrap" style={{ borderTop: "1px solid #262d25", marginTop: 56, paddingTop: 24 }}>
        <p className="d" style={{ fontSize: 20 }}>
          The shop&apos;s log
        </p>
        <p style={{ color: "#a6ada3", fontSize: 14 }}>Every change gets the next number. A device that misses one asks for it again, so no screen drifts.</p>
        <ol className="s-sync-log s-scroller" aria-live="polite" style={{ padding: 0, margin: "16px 0 0" }}>
          <AnimatePresence initial={false}>
            {log.map((event) => (
              <motion.li
                key={event.id}
                layout={!reduce}
                className="raised"
                style={{ padding: "12px 14px" }}
                initial={reduce ? false : { x: -40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={SPRING}
              >
                <p className="num" style={{ fontSize: 20, color: "#1ec926" }}>
                  #{event.seq}
                </p>
                <p style={{ fontSize: 14 }}>{event.summary}</p>
                <p style={{ fontSize: 12, color: "#a6ada3" }}>from {DEVICE_NAMES[event.by] ?? event.by}</p>
              </motion.li>
            ))}
          </AnimatePresence>
          {!log.length && <li style={{ fontSize: 14, color: "#a6ada3", flex: "1 1 auto" }}>Changes appear here as they happen. Switch an item on the phone to make one.</li>}
        </ol>
      </div>
    </>
  );
}
