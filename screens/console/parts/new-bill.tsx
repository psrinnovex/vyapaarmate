"use client";

import Link from "@/ui/link";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Act, Icon, Inp, Photo, Qr, Sheet, ShopLogo, Switch, toast, useShortcuts } from "@/ui/vm";
import { useClient, useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { date, inr, phone as phoneText, time } from "@/features/sync/format";
import { billKind, cleanPhone, COUNTER_MAX_QTY, gstRateOf, inSection, isFood, isService, phonePattern, type CounterBillArgs, type Item, type Order, type Shop } from "@/features/sync/model";
import { Stepper } from "@/screens/shop/parts/kit";
import { COUNTER_SHOP, Connecting, useWide } from "./live";
import { useLogoOf } from "./settings-store";
import { autoKitchen, printBill } from "@/features/print/shop";
import { printSettings } from "@/features/print/web";
import { typedMobile } from "@/screens/join/parts/checks";

type BillType = CounterBillArgs["type"];

/** The bill's sums, worked out exactly the way order.counter will. */
export function billSums(shop: Pick<Shop, "gstBps" | "gstin">, items: Record<string, Item>, cart: Record<string, number>, discount: number) {
  const lines = Object.entries(cart).filter(([id, qty]) => qty > 0 && items[id]);
  const subtotal = lines.reduce((sum, [id, qty]) => sum + items[id].price * qty, 0);
  const off = Math.min(Math.max(0, Math.round(discount)), subtotal);
  const taxable = subtotal - off;
  const gst = Math.round((taxable * gstRateOf(shop)) / 10000);
  return { lines, count: lines.reduce((n, [, qty]) => n + qty, 0), subtotal, discount: off, gst, total: taxable + gst };
}

function typesFor(shop: Shop): { type: BillType; label: string }[] {
  if (isService(shop.kind)) return [{ type: "SERVICE_AT_LOCATION", label: "At the shop" }];
  if (isFood(shop.kind)) return [
    { type: "PICKUP", label: "Takeaway" },
    { type: "DINE_IN", label: "Eat here" }
  ];
  return [{ type: "PICKUP", label: "At the counter" }];
}

function FoodDot({ item }: { item: Item }) {
  if (!item.food) return null;
  return <span className={item.food === "VEG" ? "veg" : item.food === "EGG" ? "egg" : "nonveg"} role="img" aria-label={item.food === "VEG" ? "Veg" : item.food === "EGG" ? "Egg" : "Non-veg"} />;
}

/** One item to tap: its photo, name and price; the count it has on this bill. */
function ItemTile({ item, qty, onAdd, onLess }: { item: Item; qty: number; onAdd: () => void; onLess: () => void }) {
  const out = !item.available || item.stock === 0;
  return (
    <button
      type="button"
      className={`bill-tile${qty ? " on" : ""}`}
      onClick={onAdd}
      onContextMenu={(e) => {
        e.preventDefault();
        onLess();
      }}
      aria-label={`${item.name}, ${inr(item.price)}${qty ? `, ${qty} on this bill` : ""}${out ? ", marked sold out" : ""}`}
      title={qty ? `${item.name}: ${qty}. Right-click takes one off.` : `Add ${item.name}`}
    >
      {item.photo ? (
        <Photo value={item.photo} alt="" ratio="1 / 1" sizes="56px" style={{ width: 56, height: 56, borderRadius: 10, flexShrink: 0, opacity: out ? 0.55 : 1 }} />
      ) : (
        <span className="bill-tile-blank" aria-hidden>
          {item.name.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 2 }}>
        <span style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: 600, fontSize: 15, lineHeight: 1.25 }}>
          <FoodDot item={item} />
          <span style={{ overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{item.name}</span>
        </span>
        <span className="num" style={{ fontSize: 17 }}>
          {inr(item.price)}
        </span>
        {out && (
          <span className="muted" style={{ fontSize: 12 }}>
            Marked sold out
          </span>
        )}
      </span>
      {qty > 0 && (
        <span className="chip ink bill-tile-qty" aria-hidden>
          {qty}
        </span>
      )}
    </button>
  );
}

function SumRow({ k, v, strong, style }: { k: ReactNode; v: ReactNode; strong?: boolean; style?: CSSProperties }) {
  return (
    <p style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0", fontWeight: strong ? 600 : 400, ...style }}>
      <span className={strong ? undefined : "muted"}>{k}</span>
      <span className="num" style={{ fontSize: strong ? 26 : 17 }}>
        {v}
      </span>
    </p>
  );
}

/** The printable bill: what prints, and what the owner sees after saving. */
export function BillSlip({ order, shop }: { order: Order; shop: Shop }) {
  const cgst = Math.round(order.gst / 2);
  const paid = order.pay === "COMPLETED";
  return (
    <div className="ops-invoice bill-slip">
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <ShopLogo shop={shop} size={52} cover monogram />
        <div style={{ minWidth: 0 }}>
          <p className="d" style={{ fontSize: 22 }}>
            {shop.name}
          </p>
          {shop.local && (
            <p className="sign" lang={shop.script} style={{ fontSize: 15, color: "#06702a" }}>
              {shop.local}
            </p>
          )}
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
        {shop.address}
        {shop.gstin && (
          <>
            <br />
            GSTIN {shop.gstin}
          </>
        )}
        {shop.fssai && (
          <>
            <br />
            FSSAI {shop.fssai}
          </>
        )}
      </p>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 10, borderTop: "2px solid #000", paddingTop: 8 }}>
        <span>
          <b>{billKind(shop, order)}</b> {order.billNo ? `no. ${order.billNo}, order #${order.token}` : `#${order.token}`}
          <br />
          {order.customer}
          {order.phone ? `, ${phoneText(order.phone)}` : ""}
        </span>
        <span style={{ textAlign: "right" }}>
          {date(order.createdAt)}
          <br />
          {time(order.createdAt)}
        </span>
      </div>
      <table style={{ marginTop: 8 }}>
        <thead>
          <tr>
            <th>Item</th>
            <th className="r">Qty</th>
            <th className="r">Rate</th>
            <th className="r">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.itemId}>
              <td>{l.name}</td>
              <td className="r">{l.qty}</td>
              <td className="r">{inr(l.price)}</td>
              <td className="r">{inr(l.price * l.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginLeft: "auto", maxWidth: 300, marginTop: 8 }}>
        <SumRow k="Item total" v={inr(order.subtotal)} />
        {order.discount > 0 && <SumRow k="Discount" v={`−${inr(order.discount)}`} />}
        {order.gst > 0 && (
          <>
            <SumRow k={`CGST ${(order.gstBps ?? gstRateOf(shop)) / 200}%`} v={inr(cgst)} />
            <SumRow k={`SGST ${(order.gstBps ?? gstRateOf(shop)) / 200}%`} v={inr(order.gst - cgst)} />
          </>
        )}
        <SumRow k="Total" v={inr(order.total)} strong style={{ borderTop: "2px solid #000", marginTop: 4, paddingTop: 6 }} />
      </div>
      <p style={{ marginTop: 8, fontWeight: 600 }} className={paid ? "leaf" : undefined}>
        {paid ? `Paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}` : "To be paid"}
      </p>
      {order.note && (
        <p className="muted" style={{ fontSize: 13 }}>
          Note: {order.note}
        </p>
      )}
      <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
        Thank you for visiting {shop.name}
      </p>
    </div>
  );
}

/** Where a customer can open this bill: their receipt page, from the shop's own address. */
function receiptLink(order: Order) {
  const fixed = process.env.NEXT_PUBLIC_APP_URL;
  let origin = typeof window === "undefined" ? "" : window.location.origin;
  try {
    if (fixed) origin = new URL(fixed).origin;
  } catch {
    // Keep this browser's address.
  }
  return `${origin}/o/${order.publicToken}/receipt`;
}

/** After saving: the bill to print or send, and the next bill. */
function Saved({ order, shop, onNext }: { order: Order; shop: Shop; onNext: () => void }) {
  const { world } = useSnapshot();
  const link = receiptLink(order);
  const text = `${shop.name}: bill #${order.token} for ${inr(order.total)}${order.pay === "COMPLETED" ? ", paid" : ""}. ${link}`;
  const share = async () => {
    if (order.phone) {
      window.open(`https://wa.me/91${order.phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      return;
    }
    try {
      if (navigator.share) await navigator.share({ title: `${shop.name} bill #${order.token}`, text, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast("Bill link copied", { tone: "ok" });
      }
    } catch {
      // The person closed the share sheet.
    }
  };
  return (
    <div>
      <div className="ops-noprint" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <span style={{ width: 36, height: 36, borderRadius: "50%", background: "#1ec926", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon name="check" size={20} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="d" style={{ fontSize: 24 }}>
            Bill #{order.token} saved
          </p>
          <p className="muted" style={{ fontSize: 14 }}>
            {order.status === "DELIVERED" ? "Handed over" : "On the counter board until it is ready"}
            {order.pay === "COMPLETED" ? "" : ", money to collect"}
          </p>
        </div>
      </div>
      <BillSlip order={order} shop={shop} />
      <div className="ops-noprint" style={{ display: "grid", gap: 8, marginTop: 14 }}>
        <button type="button" className="btn signal lg" data-autofocus onClick={onNext} title="New bill (N)">
          New bill
        </button>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          <button type="button" className="btn out sm" onClick={() => void printBill(order, shop, world)} title="Print the bill (P)">
            <Icon name="print" size={16} />
            Print
          </button>
          <button type="button" className="btn out sm" onClick={() => void share()}>
            <Icon name={order.phone ? "chat" : "share"} size={16} />
            {order.phone ? "WhatsApp" : "Share"}
          </button>
          <Link className="btn out sm" href={`/console/orders/${order.id}`} transitionTypes={["nav-forward"]}>
            Open
          </Link>
        </div>
      </div>
    </div>
  );
}

/** B64: a bill for a customer at the counter. Tap items, say how it was paid, print or send it. */
export function NewBill() {
  const { world, ready } = useSnapshot();
  const client = useClient();
  const wide = useWide();
  const shop = useLogoOf(world.shops[COUNTER_SHOP], syncMode() === "remote");
  const search = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string | null>(null);
  const [type, setType] = useState<BillType | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsApp, setWhatsApp] = useState(true);
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [extras, setExtras] = useState(false);
  const [done, setDone] = useState(true);
  const [review, setReview] = useState(false);
  const [qr, setQr] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const items = useMemo(() => Object.values(world.items).filter((i) => i.shopId === COUNTER_SHOP), [world.items]);
  const sections = useMemo(
    () =>
      Object.values(world.categories)
        .filter((c) => c.shopId === COUNTER_SHOP && items.some((i) => inSection(i, c.id)))
        .sort((a, b) => a.sort - b.sort),
    [world.categories, items]
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => (!section || inSection(i, section)) && (!q || i.name.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.available) - Number(a.available) || b.sold - a.sold || a.name.localeCompare(b.name));
  }, [items, query, section]);

  const types = shop ? typesFor(shop) : [];
  const billType = type && types.some((t) => t.type === type) ? type : types[0]?.type ?? "PICKUP";
  const discountPaise = Math.round((Number.parseFloat(discount.replace(/[^\d.]/g, "")) || 0) * 100);
  const sums = shop ? billSums(shop, world.items, cart, discountPaise) : null;
  const digits = cleanPhone(phone);
  const phoneBad = digits.length > 0 && !phonePattern.test(digits);
  const service = shop ? isService(shop.kind) : false;
  const saved = savedId ? world.orders[savedId] ?? null : null;

  const add = (id: string, by = 1) => setCart((c) => ({ ...c, [id]: Math.min(COUNTER_MAX_QTY, Math.max(0, (c[id] ?? 0) + by)) }));
  const setQty = (id: string, qty: number) => setCart((c) => ({ ...c, [id]: Math.min(COUNTER_MAX_QTY, Math.max(0, qty)) }));
  const clear = () => {
    setCart({});
    setName("");
    setPhone("");
    setDiscount("");
    setNote("");
    setExtras(false);
    setDone(true);
    setWhatsApp(true);
  };
  const next = () => {
    setSavedId(null);
    clear();
    setQuery("");
    window.setTimeout(() => search.current?.focus(), 50);
  };

  if (review && !wide && !sums?.count) setReview(false);

  const save = (method: CounterBillArgs["method"]) => {
    if (!shop || !sums) return;
    if (!sums.count) return toast("Tap the items the customer is buying first", { tone: "info" });
    if (phoneBad) return toast("Check the mobile number, or leave it empty", { tone: "bad" });
    if (discountPaise > sums.subtotal) return toast("The discount can't be more than the bill", { tone: "bad" });
    const who = name.trim() || digits ? { name: name.trim(), phone: digits, updates: !!digits && whatsApp } : null;
    const result = client.mutate("order.counter", {
      shopId: COUNTER_SHOP,
      lines: sums.lines.map(([itemId, qty]) => ({ itemId, qty })),
      customer: who,
      type: billType,
      method,
      done,
      ...(sums.discount ? { discount: sums.discount } : {}),
      ...(note.trim() ? { note: note.trim() } : {})
    });
    if (!result.ok) return;
    setQr(false);
    setReview(false);
    setSavedId(`o_${result.id}`);
    // Printer and bills: the bill and the kitchen ticket print by themselves when switched on.
    const savedOrder = client.getSnapshot().world.orders[`o_${result.id}`];
    if (savedOrder) {
      if (printSettings().autoBill) void printBill(savedOrder, shop, client.getSnapshot().world);
      autoKitchen(savedOrder, shop);
    }
  };

  useShortcuts(
    useMemo(
      () => ({
        n: () => savedId && next(),
        c: () => !savedId && sums?.count && save("CASH")
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [savedId, sums?.count, cart, name, phone, discount, note, done, billType, whatsApp]
    )
  );

  if (!shop) return ready ? <p className="muted">This shop could not be loaded. Pull down to refresh.</p> : <Connecting />;

  const panel = sums && (
    <div className="bill-panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <p className="d" style={{ fontSize: 22 }}>
          This bill
        </p>
        {sums.count > 0 && (
          <Act style={{ fontSize: 14, fontWeight: 600 }} onClick={clear}>
            Clear
          </Act>
        )}
      </div>
      {!sums.count ? (
        <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
          Tap {service ? "the services" : "the items"} the customer is {service ? "having" : "buying"}
        </p>
      ) : (
        <div style={{ marginTop: 6 }}>
          {sums.lines.map(([id, qty]) => {
            const item = world.items[id];
            return (
              <div key={id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #dfe3dc" }}>
                <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
                  <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.name}</span>
                  <br />
                  <span className="muted num" style={{ fontSize: 14 }}>
                    {inr(item.price)} each
                  </span>
                </span>
                <Stepper value={qty} name={item.name} max={COUNTER_MAX_QTY} size="sm" onChange={(n) => setQty(id, n)} />
                <span className="num" style={{ fontSize: 17, minWidth: 64, textAlign: "right" }}>
                  {inr(item.price * qty)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {types.length > 1 && (
        <div role="radiogroup" aria-label="How they take it" style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          {types.map((t) => (
            <button key={t.type} type="button" role="radio" aria-checked={billType === t.type} className={`chip${billType === t.type ? " ink" : ""}`} style={{ height: 36, padding: "0 14px", fontSize: 14 }} onClick={() => setType(t.type)}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="ops-two" style={{ marginTop: 14 }}>
        <label className="lbl" style={{ fontSize: 14 }}>
          Name (optional)
          <Inp type="text" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="Walk-in" style={{ height: 44 }} />
        </label>
        <label className="lbl" style={{ fontSize: 14 }}>
          Mobile (optional)
          <Inp type="tel" inputMode="tel" autoComplete="off" placeholder="98765 43210" value={phone} invalid={phoneBad} onChange={(e) => setPhone(typedMobile(e.target.value))} pre={<span className="muted" style={{ marginRight: 6 }}>+91</span>} style={{ height: 44 }} />
        </label>
      </div>
      {phoneBad && (
        <p className="field-error" style={{ marginTop: 4 }}>
          Enter a 10-digit mobile number, or leave it empty
        </p>
      )}
      {digits.length === 10 && !phoneBad && (
        <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, fontSize: 14 }}>
          <Switch on={whatsApp} onChange={setWhatsApp} label="Send the bill on WhatsApp" />
          Send the bill on WhatsApp
        </label>
      )}

      {!extras ? (
        <Act style={{ display: "inline-block", marginTop: 12, fontSize: 14, fontWeight: 600 }} onClick={() => setExtras(true)}>
          Add a discount or note
        </Act>
      ) : (
        <div className="ops-two" style={{ marginTop: 12 }}>
          <label className="lbl" style={{ fontSize: 14 }}>
            Discount
            <Inp type="text" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} pre={<span className="muted" style={{ marginRight: 6 }}>₹</span>} style={{ height: 44 }} />
          </label>
          <label className="lbl" style={{ fontSize: 14 }}>
            Note
            <Inp type="text" value={note} maxLength={240} onChange={(e) => setNote(e.target.value)} placeholder={service ? "Stylist, preference" : "Table 4, less spicy"} style={{ height: 44 }} />
          </label>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        <SumRow k="Item total" v={inr(sums.subtotal)} />
        {sums.discount > 0 && <SumRow k="Discount" v={`−${inr(sums.discount)}`} />}
        {shop.gstBps > 0 && <SumRow k={`GST ${shop.gstBps / 100}%`} v={inr(sums.gst)} />}
        <SumRow k="Total" v={inr(sums.total)} strong style={{ borderTop: "2px solid #000", marginTop: 4, paddingTop: 8 }} />
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, fontSize: 14 }}>
        <Switch on={done} onChange={setDone} label={service ? "Service done" : "Handed over now"} />
        <span>
          {service ? "Service done" : "Handed over now"}
          {!done && (
            <span className="muted" style={{ display: "block", fontSize: 13 }}>
              It waits on the counter board until it is ready
            </span>
          )}
        </span>
      </label>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
        <button type="button" className="btn ink" aria-disabled={!sums.count} onClick={() => save("CASH")} title="Cash received (C)">
          Cash received
        </button>
        <button type="button" className="btn signal" aria-disabled={!sums.count} onClick={() => (sums.count ? setQr(true) : save("UPI"))}>
          <Icon name="qr" size={18} />
          UPI
        </button>
        <button type="button" className="btn out" style={{ gridColumn: "1 / -1" }} aria-disabled={!sums.count} onClick={() => save(null)}>
          Collect later
        </button>
      </div>
    </div>
  );

  return (
    <div className="ops bill-board">
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="d" style={{ fontSize: 32 }}>
            New bill
          </h1>
          <p className="muted" style={{ fontSize: 15, marginTop: 2 }}>
            {service ? "For clients served at the shop without a booking" : "For customers at the counter"}
          </p>
        </div>
        <Link className="btn ghost sm" href="/console/orders/past" transitionTypes={["nav-forward"]}>
          Past bills
        </Link>
      </div>

      <div className="bill-cols">
        <section aria-label={service ? "Services" : "Items"} style={{ minWidth: 0 }}>
          <Inp
            ref={search as React.Ref<HTMLInputElement>}
            type="search"
            placeholder={service ? "Search services" : "Search items"}
            aria-label={service ? "Search services" : "Search items"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && shown[0]) {
                e.preventDefault();
                add(shown[0].id);
                toast(`${shown[0].name} added`, { tone: "ok", ms: 1200 });
              } else if (e.key === "Escape") setQuery("");
            }}
            pre={<Icon name="search" size={20} style={{ marginRight: 8 }} />}
            style={{ marginTop: 14, background: "#f2f4f0", borderColor: "#f2f4f0" }}
          />
          {sections.length > 1 && (
            <div className="bill-sections" role="toolbar" aria-label="Categories">
              <button type="button" className={`chip${section === null ? " ink" : ""}`} aria-pressed={section === null} onClick={() => setSection(null)}>
                All
              </button>
              {sections.map((c) => (
                <button key={c.id} type="button" className={`chip${section === c.id ? " ink" : ""}`} aria-pressed={section === c.id} onClick={() => setSection(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {!items.length ? (
            <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 15 }}>
              Add {service ? "your services" : "your items"} first, with their prices and photos.{" "}
              <Link href="/console/menu" transitionTypes={["nav-forward"]}>
                Open menu and stock
              </Link>
            </div>
          ) : !shown.length ? (
            <p className="muted" style={{ marginTop: 14 }}>
              Nothing matches &ldquo;{query}&rdquo;
            </p>
          ) : (
            <div className="bill-grid">
              {shown.map((item) => (
                <ItemTile key={item.id} item={item} qty={cart[item.id] ?? 0} onAdd={() => add(item.id)} onLess={() => add(item.id, -1)} />
              ))}
            </div>
          )}
        </section>
        {wide && <aside className="bill-aside" aria-label="This bill">{panel}</aside>}
      </div>

      {wide === false && sums && sums.count > 0 && (
        <div className="bill-bar">
          <button type="button" className="btn signal lg" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => setReview(true)}>
            <span>
              {sums.count} {sums.count === 1 ? "item" : "items"}, <span className="num">{inr(sums.total)}</span>
            </span>
            <span>Review bill</span>
          </button>
        </div>
      )}

      <Sheet open={wide === false && review && !qr} onClose={() => setReview(false)} label="This bill">
        {panel}
      </Sheet>

      <Sheet open={qr} onClose={() => setQr(false)} label="Pay by UPI" dialog>
        <p className="d" style={{ fontSize: 26 }}>
          Scan to pay {inr(sums?.total ?? 0)}
        </p>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
          {shop.upi}
          {syncMode() === "remote" ? ". The customer scans it with any UPI app" : ". Demo QR: no money moves"}
        </p>
        <div style={{ width: 220, height: 220, margin: "16px auto", padding: 10, border: "1px solid #dfe3dc", borderRadius: 14 }}>
          <Qr
            kind="pay"
            value={
              syncMode() === "remote" && shop.upi && sums
                ? `upi://pay?${new URLSearchParams({ pa: shop.upi, pn: shop.name, am: (sums.total / 100).toFixed(2), cu: "INR", tn: `Bill at ${shop.name}` }).toString()}`
                : undefined
            }
          />
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" className="btn signal lg" data-autofocus onClick={() => save("UPI")}>
            Payment received
          </button>
          <button type="button" className="btn out" onClick={() => setQr(false)}>
            Back to the bill
          </button>
        </div>
      </Sheet>

      <Sheet open={!!saved} onClose={next} label={saved ? `Bill #${saved.token}` : "Bill"} dialog>
        {saved && <Saved order={saved} shop={shop} onNext={next} />}
      </Sheet>
    </div>
  );
}
