"use client";

import Link, { useRouter } from "@/ui/link";
import { useMemo, useState, type DragEvent, type MouseEvent, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Act, Icon, Photo, Qr, Sheet, Switch, toast } from "@/ui/vm";
import { useClient, useSnapshot } from "@/features/sync/react";
import { count, inr, time } from "@/features/sync/format";
import { canMove, counterSums, type Order, type OrderStatus, type World } from "@/features/sync/model";
import {
  COUNTER_SHOP,
  Connecting,
  FlashOnChange,
  Money,
  counterStep,
  isToday,
  itemsText,
  mins,
  moneyToday,
  ordinal,
  payChip,
  shopOrders,
  stepAt,
  typeWord,
  useClock,
  useKeys,
  useListKeys,
  useScrollHighlight,
  useWide
} from "./live";
import { useNewOrderAlert } from "./new-order";
import { ShopSign } from "./shop-sign";
import { FestivalPlan } from "./festival";
import { syncMode } from "@/features/sync/runtime";
import { autoKitchen, printSavedBill } from "@/features/print/shop";
import { printSettings } from "@/features/print/web";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };
const byOld = (a: Order, b: Order) => a.createdAt - b.createdAt;
const byNew = (a: Order, b: Order) => b.createdAt - a.createdAt;

function useCounterData(world: World, now: number) {
  return useMemo(() => {
    const orders = shopOrders(world, COUNTER_SHOP);
    const waiting = orders.filter((o) => o.status === "NEW").sort(byNew);
    const preparing = orders.filter((o) => o.status === "ACCEPTED" || o.status === "PREPARING").sort(byOld);
    const ready = orders.filter((o) => o.status === "READY").sort(byOld);
    const today = orders.filter((o) => o.status !== "CANCELLED" && isToday(o.createdAt, now)).length;
    return { waiting, preparing, ready, today };
  }, [world, now]);
}

/** Moves an order one step and says so. Shared by buttons, keys and drag and drop. */
function useMove() {
  const client = useClient();
  return (order: Order, to: OrderStatus) => {
    if (!canMove(order.status, to)) {
      toast(`#${order.token} can't go there from ${order.status.toLowerCase()}.`, { tone: "bad" });
      return;
    }
    const result = client.mutate("order.status", { orderId: order.id, status: to });
    if (!result.ok) return;
    const words: Partial<Record<OrderStatus, string>> = { ACCEPTED: "accepted", READY: "ready", DELIVERED: order.type === "DINE_IN" ? "served" : "handed over" };
    toast(`Order #${order.token} ${words[to] ?? to.toLowerCase()}`, { tone: "ok" });
  };
}

function TokenLink({ order, size }: { order: Order; size: number }) {
  return (
    <Link className="num" href={`/console/orders/${order.id}`} transitionTypes={["nav-forward"]} style={{ fontSize: `${size}px`, color: "inherit", textDecoration: "none" }} onClick={(e) => e.stopPropagation()}>
      #{order.token}
    </Link>
  );
}

function StepButton({ order, move, full = true, label }: { order: Order; move: (o: Order, to: OrderStatus) => void; full?: boolean; label?: string }) {
  const step = counterStep(order);
  if (!step) return null;
  const text = label ?? step.label;
  return (
    <button
      type="button"
      className={step.cls}
      style={full ? { width: "100%", marginTop: "10px" } : undefined}
      title={`${text} (${step.key.toUpperCase()})`}
      onClick={(e) => {
        e.stopPropagation();
        move(order, step.to);
      }}
    >
      {text}
    </button>
  );
}

// ---------- desktop board ----------

type ColKey = "waiting" | "preparing" | "ready";
const DROP: Record<ColKey, OrderStatus | null> = { waiting: null, preparing: "ACCEPTED", ready: "READY" };

function Column({
  title,
  chip,
  col,
  orders,
  dragging,
  onDropOrder,
  children
}: {
  title: string;
  chip: string;
  col: ColKey;
  orders: Order[];
  dragging: Order | null;
  onDropOrder: (to: OrderStatus) => void;
  children: ReactNode;
}) {
  const target = DROP[col];
  const can = !!dragging && !!target && canMove(dragging.status, target) && !(target === "ACCEPTED" && dragging.status !== "NEW");
  const [over, setOver] = useState(false);
  return (
    <section
      className="live-col"
      aria-label={`${title}, ${orders.length}`}
      data-drop={dragging ? (can ? (over ? "yes" : undefined) : "no") : undefined}
      onDragOver={(e: DragEvent) => {
        if (!can) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        if (can && target) onDropOrder(target);
      }}
      style={{ minHeight: 120, transition: "background-color 200ms" }}
    >
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "600" }}>
        {title}{" "}
        <FlashOnChange value={orders.length} className={chip}>
          {orders.length}
        </FlashOnChange>
      </p>
      <AnimatePresence initial={false}>{children}</AnimatePresence>
      {!orders.length && (
        <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>
          {col === "waiting" ? "No new orders. They ring here the moment a customer orders." : col === "preparing" ? "Nothing on the stove." : "Nothing waiting for pickup."}
        </p>
      )}
    </section>
  );
}

function CardShell({ order, hl, slip, onDrag, onOpen, style, children }: { order: Order; hl: boolean; slip?: boolean; onDrag: (o: Order | null) => void; onOpen: () => void; style?: React.CSSProperties; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      layout={!reduce}
      layoutId={reduce ? undefined : `card-${order.id}`}
      initial={reduce ? false : { opacity: 0, y: -18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={reduce ? { duration: 0 } : SPRING}
      style={{ marginTop: "8px" }}
    >
      <div
        className={`${slip ? "slip" : "card"} live-open${hl ? " live-hl" : ""}`}
        data-hl-id={order.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", order.id);
          e.dataTransfer.effectAllowed = "move";
          onDrag(order);
        }}
        onDragEnd={() => onDrag(null)}
        onClick={(e: MouseEvent) => {
          if ((e.target as HTMLElement).closest("a, button")) return;
          onOpen();
        }}
        style={{ padding: "12px", ...style }}
      >
        {children}
      </div>
    </motion.div>
  );
}

function CounterSale({ world }: { world: World }) {
  const client = useClient();
  const shop = world.shops[COUNTER_SHOP];
  const items = useMemo(
    () =>
      Object.values(world.items)
        .filter((i) => i.shopId === COUNTER_SHOP && i.available)
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 6),
    [world.items]
  );
  const [cart, setCart] = useState<Record<string, number>>({});
  const [qr, setQr] = useState(false);
  // The same sums order.counter records, so the payment QR asks for exactly the bill's total.
  const { lines, total } = shop ? counterSums(shop, world.items, cart, 0) : { lines: [] as [string, number][], total: 0 };

  const sell = (method: "CASH" | "UPI") => {
    if (!shop || !lines.length) {
      toast("Tap the items the customer is buying first", { tone: "info" });
      return;
    }
    // One change: the bill, its payment and the handover land together or not at all.
    const placed = client.mutate("order.counter", {
      shopId: COUNTER_SHOP,
      type: shop.kind === "salon" || shop.kind === "clinic" ? "SERVICE_AT_LOCATION" : "PICKUP",
      lines: lines.map(([itemId, qty]) => ({ itemId, qty })),
      method,
      done: true
    });
    if (!placed.ok) return;
    const sold = client.getSnapshot().world.orders[`o_${placed.id}`];
    toast(`${inr(total)} ${method === "CASH" ? "cash" : "UPI"} sale saved`, { tone: "ok", ...(sold ? { action: { label: "Print", onClick: () => void printSavedBill(client, sold, shop) } } : {}) });
    if (sold) {
      if (printSettings().autoBill) void printSavedBill(client, sold, shop);
      autoKitchen(sold, shop);
    }
    setCart({});
    setQr(false);
  };

  return (
    <section style={{ flex: "1 1 280px", border: "1px solid #dfe3dc", borderRadius: "14px", padding: "14px", alignSelf: "flex-start" }} aria-label="Counter sale">
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontWeight: "600" }}>Counter sale</span>
        <Link href="/console/bill" transitionTypes={["nav-forward"]} style={{ fontSize: 14, fontWeight: 600 }} title="Every item, a customer's name, discount and printing">
          Full bill
        </Link>
      </p>
      <p className="muted" style={{ fontSize: "13px" }}>
        For customers at the counter. Tap items.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", marginTop: "10px" }}>
        {items.map((item) => {
          const qty = cart[item.id] ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              title={qty ? `${item.name}: ${qty}. Shift-click takes one off.` : `Add ${item.name}`}
              aria-label={`${item.name}, ${inr(item.price)}${qty ? `, ${qty} in this sale` : ""}`}
              onClick={(e) => setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] ?? 0) + (e.shiftKey ? -1 : 1)) }))}
              onContextMenu={(e) => {
                e.preventDefault();
                setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] ?? 0) - 1) }));
              }}
              style={{ border: qty ? "2px solid #000" : "1px solid #dfe3dc", borderRadius: "10px", padding: qty ? "8px 10px" : "9px 11px", background: "#fff", textAlign: "left", font: "inherit", display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}
            >
              {item.photo && <Photo value={item.photo} alt="" ratio="1 / 1" sizes="36px" style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0 }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: "14px", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</b>
                <span className="num">{inr(item.price)}</span>{" "}
                {qty > 0 && (
                  <span className="chip ink" style={{ height: "20px", float: "right" }}>
                    {qty}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid #000", marginTop: "12px", paddingTop: "10px", fontWeight: "600" }}>
        <span>
          Total with GST{" "}
          {lines.length > 0 && (
            <Act onClick={() => setCart({})} style={{ fontSize: 13, fontWeight: 600, marginLeft: 6 }}>
              Clear
            </Act>
          )}
        </span>
        <FlashOnChange value={total} className="num" style={{ fontSize: "22px" }}>
          {inr(total)}
        </FlashOnChange>
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "10px" }}>
        <button type="button" className="btn ink sm" onClick={() => sell("CASH")} aria-disabled={!lines.length}>
          Cash taken
        </button>
        <button type="button" className="btn signal sm" onClick={() => (lines.length ? setQr(true) : sell("UPI"))}>
          <Icon name="qr" size={16} />
          Show UPI QR
        </button>
      </div>
      <Sheet open={qr} onClose={() => setQr(false)} label="Pay by UPI" dialog>
        <p className="d" style={{ fontSize: 26 }}>
          Scan to pay {inr(total)}
        </p>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
          {shop?.upi}.{syncMode() === "remote" ? " The customer scans it with any UPI app." : " Demo QR: no money moves."}
        </p>
        <div style={{ width: 220, height: 220, margin: "16px auto", padding: 10, border: "1px solid #dfe3dc", borderRadius: 14 }}>
          <Qr kind="pay" value={syncMode() === "remote" && shop?.upi ? `upi://pay?${new URLSearchParams({ pa: shop.upi, pn: shop.name, am: (total / 100).toFixed(2), cu: "INR", tn: `Counter sale at ${shop.name}` }).toString()}` : undefined} />
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" className="btn signal lg" data-autofocus onClick={() => sell("UPI")}>
            Payment received
          </button>
          <button type="button" className="btn out" onClick={() => setQr(false)}>
            Back to the sale
          </button>
        </div>
      </Sheet>
    </section>
  );
}

// ---------- the page ----------

export function Counter() {
  const { world, ready, status } = useSnapshot();
  const client = useClient();
  const router = useRouter();
  const now = useClock(15_000);
  const wide = useWide();
  const move = useMove();
  const alert = useNewOrderAlert();
  const { waiting, preparing, ready: readyList, today } = useCounterData(world, now);
  const shop = world.shops[COUNTER_SHOP];
  const money = moneyToday(world, COUNTER_SHOP, now);
  const inProgress = useMemo(() => [...preparing, ...readyList], [preparing, readyList]);
  const flat = useMemo(() => [...waiting, ...inProgress], [waiting, inProgress]);
  const [hlId, setHlId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Order | null>(null);
  const [seenPay, setSeenPay] = useState<string | null>(null);
  const hl = flat.find((o) => o.id === hlId) ?? null;
  useScrollHighlight(hl?.id ?? null);

  const open = (o: Order) => router.push(`/console/orders/${o.id}`, { transitionTypes: ["nav-forward"] });
  useListKeys({
    count: flat.length,
    enabled: !alert.open,
    onMove: (d) => {
      const i = hl ? flat.indexOf(hl) : -1;
      const next = flat[Math.max(0, Math.min(flat.length - 1, i < 0 ? 0 : i + d))];
      if (next) setHlId(next.id);
    },
    onOpen: () => hl && open(hl)
  });
  useKeys(
    {
      a: () => {
        const o = hl?.status === "NEW" ? hl : waiting[0];
        if (o) move(o, "ACCEPTED");
        else toast("No new orders to accept", { tone: "info" });
      },
      r: () => {
        const o = hl && (hl.status === "ACCEPTED" || hl.status === "PREPARING") ? hl : preparing[0];
        if (o) move(o, "READY");
        else toast("Nothing is being prepared", { tone: "info" });
      },
      d: () => {
        const o = hl && ["ACCEPTED", "PREPARING", "READY"].includes(hl.status) ? hl : readyList[0];
        if (o) move(o, "DELIVERED");
        else toast("No orders are ready to hand over", { tone: "info" });
      }
    },
    !alert.open
  );

  if (!ready || wide === null) {
    return (
      <>
        <h1 className="d" style={{ fontSize: "32px" }}>
          Counter
        </h1>
        <Connecting />
      </>
    );
  }

  const openSwitch = (
    <Switch on={!!shop?.open} label="Taking orders" onChange={(on) => client.mutate("shop.open", { shopId: COUNTER_SHOP, open: on }).ok && toast(on ? "Taking orders again" : "New orders paused", { tone: "ok" })} />
  );
  const suspended = shop?.suspended && (
    <div className="panel" role="status" style={{ marginTop: "12px", padding: "10px 12px", fontSize: "14px", background: "#fde7e7" }}>
      <p style={{ fontWeight: 600 }}>VyapaarMate paused your shop: {shop.suspended.reason}</p>
      <p className="muted">Customers can&apos;t order until the team reopens it, write to support to ask</p>
    </div>
  );

  if (!wide) {
    const pay = Object.values(world.payments)
      .filter((p) => p.shopId === COUNTER_SHOP && p.method === "UPI" && p.status === "COMPLETED" && isToday(p.at, now))
      .sort((a, b) => b.at - a.at)[0];
    return (
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <ShopSign size={15} />
          <span style={{ display: "flex", gap: "10px", alignItems: "center", fontSize: "14px", fontWeight: "600" }}>
            {shop?.open ? "Open" : "Paused"} {openSwitch}
          </span>
        </div>
        {suspended}
        <FestivalPlan world={world} now={now} style={{ marginTop: 12 }} />
        <h1 className="sr-only">Counter</h1>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "8px", marginTop: "14px" }}>
          <div className="panel" style={{ padding: "10px 12px" }}>
            <p className="muted" style={{ fontSize: "12px" }}>
              Money in today
            </p>
            <Money paise={money.total} className="num" style={{ fontSize: "30px", lineHeight: "1", display: "block" }} />
          </div>
          <div className="panel" style={{ padding: "10px 12px" }}>
            <p className="muted" style={{ fontSize: "12px" }}>
              Orders today
            </p>
            <FlashOnChange value={today} className="num" style={{ fontSize: "30px", lineHeight: "1", display: "block" }}>
              {count(today)}
            </FlashOnChange>
          </div>
        </div>
        <Link className="btn signal" href="/console/bill" transitionTypes={["nav-forward"]} style={{ width: "100%", marginTop: "10px" }}>
          <Icon name="plus" size={18} />
          New bill
        </Link>
        <AnimatePresence initial={false} mode="wait">
          {pay && pay.id !== seenPay && (
            <motion.div key={pay.id} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="night" style={{ borderRadius: "14px", padding: "12px 14px", marginTop: "12px", display: "flex", gap: "12px", alignItems: "center" }}>
              <span className="live" style={{ width: "12px", height: "12px" }} />
              <div style={{ flex: "1", fontSize: "14px", lineHeight: "1.35" }}>
                <b className="num" style={{ fontSize: "18px" }}>
                  {inr(pay.amount)}
                </b>{" "}
                by UPI from {pay.payer.split(" ")[0]} for #{pay.token}
                <br />
                <span style={{ color: "#a6ada3" }}>Did it reach your bank?</span>
              </div>
              <Link className="btn signal sm" href={`/console/money/payment/${pay.id}`} transitionTypes={["nav-forward"]} onClick={() => setSeenPay(pay.id)}>
                Received
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
          <span className="d" style={{ fontSize: "20px" }}>
            Waiting
          </span>
          <FlashOnChange value={waiting.length} className="chip new">
            {waiting.length} new
          </FlashOnChange>
        </p>
        <LayoutGroup>
          <AnimatePresence initial={false}>
            {waiting.map((o) => {
              const visits = world.customers[o.customerId]?.orders ?? 1;
              const pc = payChip(o);
              return (
                <CardShell key={o.id} order={o} hl={hlId === o.id} slip onDrag={() => undefined} onOpen={() => open(o)}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <TokenLink order={o} size={24} />
                    <span className="muted" style={{ fontSize: "13px", fontWeight: "600" }}>
                      {typeWord(o.type)}, {mins(o.createdAt, now) === "just now" ? "just now" : `${mins(o.createdAt, now)} ago`}
                    </span>
                  </div>
                  <p style={{ fontWeight: "600" }}>
                    {o.customer}{" "}
                    {visits > 1 && (
                      <span className="chip" style={{ height: "22px", fontSize: "12px" }}>
                        {ordinal(visits)} order
                      </span>
                    )}
                  </p>
                  <p style={{ fontSize: "14px" }} className="muted">
                    {itemsText(o)}
                  </p>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", gap: 8 }}>
                    <span>
                      <span className="num" style={{ fontSize: "20px" }}>
                        {inr(o.total)}
                      </span>{" "}
                      <FlashOnChange value={pc.text} className={pc.cls} style={{ height: "24px" }}>
                        {pc.text}
                      </FlashOnChange>
                    </span>
                    <StepButton order={o} move={move} full={false} />
                  </div>
                </CardShell>
              );
            })}
          </AnimatePresence>
          {!waiting.length && (
            <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
              No new orders. They ring here the moment a customer orders.
            </p>
          )}
          <p className="d" style={{ fontSize: "20px", marginTop: "14px" }}>
            In progress
          </p>
          <div style={{ marginTop: "4px" }}>
            <AnimatePresence initial={false}>
              {inProgress.map((o, i) => {
                const chip = o.status === "READY" ? { cls: "chip ok", text: "Ready" } : { cls: "chip wait", text: o.status === "ACCEPTED" ? "Accepted" : "Preparing" };
                return (
                  <motion.p
                    key={o.id}
                    layout
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={SPRING}
                    data-hl-id={o.id}
                    className={`live-open${hlId === o.id ? " live-hl" : ""}`}
                    onClick={(e) => !(e.target as HTMLElement).closest("a, button") && open(o)}
                    style={{ display: "flex", gap: "10px", alignItems: "center", padding: "8px 0", borderBottom: i < inProgress.length - 1 ? "1px solid #dfe3dc" : undefined }}
                  >
                    <TokenLink order={o} size={18} />
                    <span style={{ flex: "1" }}>{o.customer}</span>
                    <FlashOnChange value={chip.text} className={chip.cls}>
                      {chip.text}
                    </FlashOnChange>
                  </motion.p>
                );
              })}
            </AnimatePresence>
            {!inProgress.length && (
              <p className="muted" style={{ fontSize: 14, padding: "8px 0" }}>
                Nothing in progress.
              </p>
            )}
          </div>
        </LayoutGroup>
        {alert.sheet}
      </div>
    );
  }

  const told = (o: Order) => {
    const m = Object.values(world.messages).find((x) => x.orderId === o.id && x.text.includes("ready"));
    if (m?.status === "FAILED") return "WhatsApp update not sent, open the order to send it";
    return m && m.status !== "QUEUED" ? `Told on WhatsApp at ${time(m.at)}` : world.customers[o.customerId]?.updates ? "Telling on WhatsApp" : "No WhatsApp updates";
  };
  const dropTo = (to: OrderStatus) => {
    if (dragging) move(dragging, to);
    setDragging(null);
  };

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Counter
        </h1>
        <span style={{ display: "flex", gap: "8px", alignItems: "center", fontWeight: "600", fontSize: "14px" }}>
          {(status === "live" || syncMode() !== "remote") && <span className="live" />}
          {syncMode() === "remote" ? { live: "Live", syncing: "Saving", connecting: "Connecting", offline: "Offline, saved on this computer" }[status] : "Live with 2 phones"}
        </span>
        <span className="panel" style={{ padding: "8px 14px", fontSize: "14px" }}>
          Money in today <Money paise={money.total} className="num" style={{ fontSize: "20px", marginLeft: "6px", fontWeight: 650 }} />
        </span>
        <span style={{ display: "flex", gap: "10px", alignItems: "center", fontWeight: "600", fontSize: "14px" }}>
          {shop?.open ? "Taking orders" : "Orders paused"} {openSwitch}
        </span>
        <Link className="btn signal sm" href="/console/bill" transitionTypes={["nav-forward"]} title="New bill (G then N)">
          <Icon name="plus" size={16} />
          New bill
        </Link>
      </div>
      {suspended}
      <FestivalPlan world={world} now={now} style={{ marginTop: 14 }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "18px" }}>
        <LayoutGroup>
          <div className="live-counter-cols">
            <Column title="Waiting" chip="chip new" col="waiting" orders={waiting} dragging={dragging} onDropOrder={dropTo}>
              {waiting.map((o) => {
                const pc = payChip(o);
                return (
                  <CardShell key={o.id} order={o} hl={hlId === o.id} slip onDrag={setDragging} onOpen={() => open(o)}>
                    <p style={{ display: "flex", justifyContent: "space-between" }}>
                      <TokenLink order={o} size={24} />
                      <span className="muted" style={{ fontSize: "13px" }}>
                        {mins(o.createdAt, now)}
                      </span>
                    </p>
                    <p style={{ fontWeight: "600" }}>{o.customer}</p>
                    <p className="muted" style={{ fontSize: "14px" }}>
                      {itemsText(o)}
                    </p>
                    <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
                      <FlashOnChange value={pc.text} className={pc.cls}>
                        {pc.text}
                      </FlashOnChange>
                      <span className="num" style={{ fontSize: "18px" }}>
                        {inr(o.total)}
                      </span>
                    </p>
                    <StepButton order={o} move={move} />
                  </CardShell>
                );
              })}
            </Column>
            <Column title="Preparing" chip="chip wait" col="preparing" orders={preparing} dragging={dragging} onDropOrder={dropTo}>
              {preparing.map((o) => (
                <CardShell key={o.id} order={o} hl={hlId === o.id} onDrag={setDragging} onOpen={() => open(o)}>
                  <p style={{ display: "flex", justifyContent: "space-between" }}>
                    <TokenLink order={o} size={22} />
                    <span className="muted" style={{ fontSize: "13px" }}>
                      {mins(stepAt(o, "ACCEPTED") ?? o.createdAt, now)}
                    </span>
                  </p>
                  <p style={{ fontWeight: "600" }}>
                    {o.customer}
                    {o.type === "DINE_IN" && <span className="muted" style={{ fontWeight: 400 }}>, eating here</span>}
                  </p>
                  <p className="muted" style={{ fontSize: "14px" }}>
                    {itemsText(o)}
                  </p>
                  <StepButton order={o} move={move} />
                </CardShell>
              ))}
            </Column>
            <Column title="Ready" chip="chip ok" col="ready" orders={readyList} dragging={dragging} onDropOrder={dropTo}>
              {readyList.map((o) => (
                <CardShell key={o.id} order={o} hl={hlId === o.id} onDrag={setDragging} onOpen={() => open(o)} style={{ borderColor: "#06702a" }}>
                  <p style={{ display: "flex", justifyContent: "space-between" }}>
                    <TokenLink order={o} size={22} />
                    <span className="muted" style={{ fontSize: "13px" }}>
                      waiting {mins(stepAt(o, "READY") ?? o.updatedAt, now)}
                    </span>
                  </p>
                  <p style={{ fontWeight: "600" }}>{o.customer}</p>
                  <p className="muted" style={{ fontSize: "14px" }}>
                    {told(o)}
                  </p>
                  <StepButton order={o} move={move} />
                </CardShell>
              ))}
            </Column>
          </div>
        </LayoutGroup>
        <CounterSale world={world} />
      </div>
      {alert.sheet}
    </div>
  );
}
