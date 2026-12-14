"use client";

import Link, { useRouter } from "@/ui/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Icon, Sheet, toast, useShortcuts } from "@/ui/vm";
import { useClient, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { inr, time } from "@/features/sync/format";
import type { Order, World } from "@/features/sync/model";
import { chime, COUNTER_SHOP, Connecting, findOrder, ordinal, payChip, typeWord, useUnlockSound } from "./live";

function FoodMark({ world, itemId }: { world: World; itemId: string }) {
  const food = world.items[itemId]?.food;
  if (!food) return null;
  return <span className={food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg"} aria-label={food === "VEG" ? "Veg" : food === "EGG" ? "Egg" : "Non-veg"} role="img" />;
}

/** The B15 board's content: who ordered what, ready to accept. */
export function NewOrderBody({ order, world, onAccept, onDecline, sheet }: { order: Order; world: World; onAccept: () => void; onDecline: () => void; sheet?: boolean }) {
  const shop = world.shops[order.shopId];
  const customer = world.customers[order.customerId];
  const pay = payChip(order);
  const reduce = useReducedMotion();
  const visits = customer?.orders ?? 1;
  return (
    <div className="alert-night" style={{ display: "flex", flexDirection: "column", minHeight: sheet ? undefined : "calc(100dvh - 190px)" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", paddingTop: sheet ? 8 : 0 }}>
        <span
          className="alert-ring"
          style={{ width: "92px", height: "92px", borderRadius: "50%", background: "rgba(30,201,38,.12)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 14px rgba(30,201,38,.08), 0 0 0 30px rgba(30,201,38,.05)" }}
        >
          <span style={{ width: "56px", height: "56px", borderRadius: "50%", background: "#1ec926", color: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span className="alert-bell" style={{ display: "flex" }}>
              <Icon name="bell" size={28} />
            </span>
          </span>
        </span>
        <p className="d" style={{ fontSize: "38px", marginTop: "28px", color: "#fff" }}>
          New order
        </p>
        <p style={{ color: "#a6ada3", fontSize: "15px", marginTop: "4px" }}>
          {shop?.name}, {time(order.createdAt)}
        </p>
      </div>
      <motion.div
        initial={reduce ? false : { y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 39 }}
        style={{ background: "#fff", color: "#000", borderRadius: "18px", padding: "16px", marginTop: "24px" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span className="num" style={{ fontSize: "40px", lineHeight: "1" }}>
            #{order.token}
          </span>
          <span className="chip">{order.type === "PICKUP" ? "Pickup now" : typeWord(order.type)}</span>
        </div>
        <p style={{ fontWeight: "600", fontSize: "17px", marginTop: "6px" }}>
          {order.customer}{" "}
          <span className="muted" style={{ fontWeight: "400", fontSize: "14px" }}>
            {visits > 1 ? `${ordinal(visits)} order` : "First order"}
          </span>
        </p>
        <div style={{ marginTop: "10px", display: "grid", gap: "6px", fontSize: "15px" }}>
          {order.lines.map((line) => (
            <p key={line.itemId} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <FoodMark world={world} itemId={line.itemId} />
              {line.name}
              <span className="num" style={{ marginLeft: "auto", fontSize: "17px" }}>
                ×{line.qty}
              </span>
            </p>
          ))}
        </div>
        {order.note && (
          <p style={{ fontSize: "14px", marginTop: "10px" }} className="muted">
            Note: &ldquo;{order.note}&rdquo;
          </p>
        )}
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #dfe3dc", marginTop: "12px", paddingTop: "10px" }}>
          <span className={pay.cls}>{pay.text}</span>
          <span className="num" style={{ fontSize: "24px" }}>
            {inr(order.total)}
          </span>
        </p>
      </motion.div>
      <div style={{ marginTop: sheet ? 20 : "auto", paddingTop: 20, display: "grid", gap: "10px" }}>
        <button type="button" data-autofocus className="btn signal lg" style={{ minHeight: "64px", fontSize: "20px" }} onClick={onAccept} title="Accept order (A)">
          Accept order
        </button>
        <button type="button" className="btn night" onClick={onDecline} title="Decline with a reason">
          Decline with a reason
        </button>
        <p style={{ textAlign: "center", fontSize: "13px", color: "#a6ada3" }}>Rings until someone opens it. Also showing on the counter screen.</p>
      </div>
    </div>
  );
}

function newOrderId(changes: { table: string; op: string; id: string }[]) {
  return changes.find((c) => c.table === "orders" && c.op === "put")?.id ?? null;
}

/**
 * New orders from customers ring on the counter: sound, ringing bell, the order slides up.
 * Returns the sheet to render and whether it is open (page shortcuts pause while it is).
 */
export function useNewOrderAlert(shopId = COUNTER_SHOP) {
  const { world } = useSnapshot();
  const client = useClient();
  const router = useRouter();
  const [queue, setQueue] = useState<string[]>([]);
  useUnlockSound();
  useSyncEvents(
    (event, own) => {
      // Only customers' orders ring; counter sales and walk-ins added here do not.
      if (own || event.kind !== "order.placed" || event.shopId !== shopId || !event.by.startsWith("customer")) return;
      const id = newOrderId(event.changes);
      // "Accept orders by itself": the order comes in accepted, so it rings once instead of waiting.
      const row = event.changes.find((c) => c.table === "orders" && c.op === "put" && c.id === id) as { row?: Order } | undefined;
      if (row?.row?.status === "ACCEPTED") {
        chime("order");
        toast(`Order #${row.row.token} from ${row.row.customer} accepted by itself`, { tone: "ok" });
        return;
      }
      if (id) setQueue((q) => (q.includes(id) ? q : [...q, id]));
    },
    [shopId]
  );
  // Only orders still waiting ring; one accepted on another device drops out by itself.
  const waiting = queue.map((id) => world.orders[id]).filter((o): o is Order => !!o && o.status === "NEW");
  const current = waiting[waiting.length - 1] ?? null;
  const open = !!current;
  const currentId = current?.id ?? null;

  useEffect(() => {
    if (!currentId) return;
    chime("order");
    let rings = 1;
    const timer = window.setInterval(() => {
      if (rings++ >= 12) window.clearInterval(timer);
      else chime("order");
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [currentId]);

  const dismiss = useCallback((id: string) => setQueue((q) => q.filter((x) => x !== id)), []);
  const accept = useCallback(() => {
    if (!current) return;
    const result = client.mutate("order.status", { orderId: current.id, status: "ACCEPTED" });
    if (result.ok) toast(`Order #${current.token} accepted`, { tone: "ok" });
    dismiss(current.id);
  }, [client, current, dismiss]);
  const decline = useCallback(() => {
    if (!current) return;
    dismiss(current.id);
    router.push(`/console/orders/${current.id}/cancel`, { transitionTypes: ["nav-forward"] });
  }, [current, dismiss, router]);

  useShortcuts(useMemo(() => ({ a: accept }), [accept]), open);

  const sheet = (
    <Sheet open={open} onClose={() => current && dismiss(current.id)} label={current ? `New order #${current.token}` : "New order"} dialog>
      {current && (
        <>
          {waiting.length > 1 && (
            <p className="chip new" style={{ position: "absolute", top: 14, right: 16 }}>
              {waiting.length} new
            </p>
          )}
          <NewOrderBody order={current} world={world} onAccept={accept} onDecline={decline} sheet />
        </>
      )}
    </Sheet>
  );
  return { sheet, open };
}

/** B15 as its own page: /console/orders/[id]/new. */
export function NewOrderPage() {
  const { id } = useParams<{ id: string }>();
  const { world, ready } = useSnapshot();
  const client = useClient();
  const router = useRouter();
  const order = findOrder(world, COUNTER_SHOP, id, (o) => o.status === "NEW");
  useUnlockSound();
  const accept = useCallback(() => {
    if (!order) return;
    if (order.status === "NEW") {
      const result = client.mutate("order.status", { orderId: order.id, status: "ACCEPTED" });
      if (!result.ok) return;
      toast(`Order #${order.token} accepted`, { tone: "ok" });
    }
    router.push("/console", { transitionTypes: ["nav-back"] });
  }, [client, order, router]);
  useShortcuts(useMemo(() => ({ a: accept }), [accept]));
  if (!ready) return <Connecting dark />;
  if (!order) {
    return (
      <div className="alert-night" style={{ padding: "40px 0", textAlign: "center" }}>
        <p className="d" style={{ fontSize: 30 }}>No new orders</p>
        <p style={{ color: "#a6ada3", marginTop: 8 }}>New orders ring here the moment a customer places them</p>
        <Link className="btn signal" href="/console" style={{ marginTop: 20 }} transitionTypes={["nav-back"]}>
          Back to the counter
        </Link>
      </div>
    );
  }
  if (order.status !== "NEW") {
    return (
      <div className="alert-night" style={{ padding: "40px 0", textAlign: "center" }}>
        <p className="d" style={{ fontSize: 30 }}>Order #{order.token} is already {order.status === "CANCELLED" ? "cancelled" : "accepted"}</p>
        <p style={{ color: "#a6ada3", marginTop: 8 }}>Someone answered it on another screen</p>
        <div style={{ display: "grid", gap: 10, marginTop: 20 }}>
          <Link className="btn signal" href={`/console/orders/${order.id}`} transitionTypes={["nav-forward"]}>
            Open order #{order.token}
          </Link>
          <Link className="btn night" href="/console" transitionTypes={["nav-back"]}>
            Back to the counter
          </Link>
        </div>
      </div>
    );
  }
  return <NewOrderBody order={order} world={world} onAccept={accept} onDecline={() => router.push(`/console/orders/${order.id}/cancel`)} />;
}
