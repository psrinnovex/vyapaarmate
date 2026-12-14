"use client";

import { useMemo, useRef, useState } from "react";
import { Icon, Pager, Sheet, toast, usePaged } from "@/ui/vm";
import { date, inr, phone } from "@/features/sync/format";
import { billKind, fyOf, gstRateOf, IST_OFFSET_MS, type Order, type Shop } from "@/features/sync/model";
import { syncMode } from "@/features/sync/runtime";
import { placeOfSupply } from "@/server/billing/gst";
import { OwnerSync, downloadCsv, useRowNav, useShopData } from "./shop-ops";

export function BillsLive() {
  return (
    <OwnerSync>
      <Bills />
    </OwnerSync>
  );
}

interface Bill {
  no: string;
  at: number;
  type: "Tax invoice" | "Bill of supply" | "Bill" | "Credit note";
  customer: string;
  amount: number;
  order: Order;
}

const monthName = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const monthKey = (at: number) => new Date(at + IST_OFFSET_MS).toISOString().slice(0, 7);
const TYPES = ["All types", "Invoices and bills", "Credit notes"] as const;
const demo = () => syncMode() !== "remote";

function Row({ k, v }: { k: string; v: string }) {
  return (
    <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
      <span className="muted">{k}</span>
      <span style={{ textAlign: "right" }}>{v}</span>
    </p>
  );
}

function Bills() {
  const data = useShopData();
  const nav = useRowNav();
  const [month, setMonth] = useState(0);
  const [type, setType] = useState(0);
  const [picker, setPicker] = useState<"month" | "type" | null>(null);
  const [open, setOpen] = useState<Bill | null>(null);

  const months = useMemo(() => {
    if (!data.now) return [];
    const d = new Date(data.now + IST_OFFSET_MS);
    return [0, 1, 2].map((back) => {
      const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 15) - IST_OFFSET_MS;
      return { key: monthKey(at), label: monthName.format(at), short: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "long" }).format(at) };
    });
  }, [data.now]);

  // Each bill carries its own serial number from the shop's series (order.billNo); bills made
  // before numbering began show their order token.
  const fy = data.ready ? fyOf(data.now) : "";
  const all = useMemo<Bill[]>(() => {
    if (!data.ready) return [];
    const paid = data.orders.filter((o) => o.pay === "COMPLETED" || o.pay === "REFUNDED").sort((a, b) => a.createdAt - b.createdAt);
    const paidAt = (o: Order) => data.payments.find((p) => p.orderId === o.id)?.at ?? o.updatedAt;
    const bills: Bill[] = paid.map((o) => ({ no: o.billNo ?? `#${o.token}`, at: paidAt(o), type: billKind(data.shop, o), customer: o.customer, amount: o.total, order: o }));
    paid
      .filter((o) => o.pay === "REFUNDED")
      .forEach((o) => bills.push({ no: o.creditNo ?? `CN-${o.billNo ?? o.token}`, at: o.updatedAt, type: "Credit note", customer: o.customer, amount: -o.total, order: o }));
    return bills.sort((a, b) => b.at - a.at);
  }, [data]);

  const shown = all.filter((b) => months[month] && monthKey(b.at) === months[month].key && (type === 0 || (type === 1 ? b.type !== "Credit note" : b.type === "Credit note")));
  const paged = usePaged(shown, 25, `${month}-${type}`);
  const listTop = useRef<HTMLDivElement>(null);
  const invoices = shown.filter((b) => b.type !== "Credit note");
  const taxable = invoices.reduce((s, b) => s + b.order.subtotal - b.order.discount, 0);
  const gst = invoices.reduce((s, b) => s + b.order.gst, 0);
  const cgst = Math.round(gst / 2);
  const credits = shown.filter((b) => b.type === "Credit note").reduce((s, b) => s - b.amount, 0);
  const seq = data.ready && data.shop.billSeq?.fy === fy ? data.shop.billSeq.n : 0;
  const creditSeq = data.ready && data.shop.creditSeq?.fy === fy ? data.shop.creditSeq.n : 0;
  const rate = data.ready ? gstRateOf(data.shop) / 100 : 0;

  const exportAll = () => {
    if (!shown.length) return toast("No bills to download for this filter", { tone: "info" });
    downloadCsv(`bills-${months[month]?.key ?? "month"}.csv`, [
      ["Number", "Date", "Type", "Customer", "Amount (₹)", "Taxable (₹)", "GST (₹)"],
      ...shown.map((b) => [b.no, date(b.at), b.type, b.customer, (b.amount / 100).toFixed(2), ((b.order.subtotal - b.order.discount) / 100).toFixed(2), (b.order.gst / 100).toFixed(2)])
    ]);
    toast("Downloaded the list as a spreadsheet (CSV), open a bill to print it or save it as a PDF", { tone: "ok", ms: 5000 });
  };

  return (
    <div className="ops">
      <div data-head>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
            Bills and invoices
          </h1>
          <button className="btn out sm" type="button" onClick={exportAll}>
            <Icon name="download" size={18} />
            Download list
          </button>
        </div>
        <div role="toolbar" aria-label="Filter" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
          <button type="button" className="chip ink" aria-haspopup="dialog" onClick={() => setPicker("month")}>
            {months[month]?.label ?? "This month"}
          </button>
          <button type="button" className={`chip${type ? " ink" : ""}`} aria-haspopup="dialog" onClick={() => setPicker("type")}>
            {TYPES[type]}
          </button>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "3 1 560px", minWidth: "0" }}>
          <div ref={listTop} style={{ overflowX: "auto", marginTop: "0px" }}>
            <table className="tbl" style={{ minWidth: "620px" }}>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Customer</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th></th>
                </tr>
              </thead>
              <tbody onKeyDown={nav}>
                {paged.rows.map((b, i) => (
                  <tr key={b.no} data-row="" tabIndex={i === 0 ? 0 : -1} onClick={() => setOpen(b)} aria-label={`${b.type} ${b.no}, ${b.customer}, ${inr(b.amount)}. Enter to open.`}>
                    <td>
                      <span className="num" style={{ fontSize: "16px" }}>
                        {b.no}
                      </span>
                    </td>
                    <td>{shortDay.format(b.at)}</td>
                    <td>{b.type}</td>
                    <td>{b.customer}</td>
                    <td style={{ textAlign: "right" }}>
                      <span className="num" style={{ fontSize: "16px" }}>
                        {b.amount < 0 ? `₹-${(-b.amount / 100).toFixed(2)}` : `₹${(b.amount / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn ghost sm pdf"
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen(b);
                        }}
                      >
                        PDF
                      </button>
                    </td>
                  </tr>
                ))}
                {data.ready && !shown.length && (
                  <tr>
                    <td colSpan={6} className="muted">
                      No bills in {months[month]?.label} for this filter{demo() ? ". The demo shop started this month." : ""}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager paged={paged} label="bills" top={listTop} />
        </section>
        <section style={{ flex: "1 1 300px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "18px" }}>
            <p className="d" style={{ fontSize: "22px" }}>
              GST summary, {months[month]?.short ?? ""}
            </p>
            <div style={{ marginTop: "10px", fontSize: "15px" }}>
              <Row k="Your GST type" v={rate ? `Registered, GST ${rate}%` : data.ready && data.shop.gstin ? "Registered, no GST on bills" : "Not registered, no GST charged"} />
              <Row k="Taxable value" v={inr(taxable)} />
              <Row k={`CGST ${rate / 2}%`} v={inr(cgst)} />
              <Row k={`SGST ${rate / 2}%`} v={inr(gst - cgst)} />
              <Row k="Credit notes" v={inr(credits)} />
            </div>
            <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
              For your GSTR-1 and GSTR-3B. Give this to your accountant; we don&apos;t file returns.
            </p>
          </div>
          <div className="card" style={{ padding: "18px", marginTop: "12px" }}>
            <p className="d" style={{ fontSize: "20px" }}>
              Numbering
            </p>
            <div style={{ marginTop: "8px", fontSize: "15px" }}>
              <Row k="Series" v={`${fy}/`} />
              <Row k="Next number" v={`${fy}/${seq + 1}`} />
              <Row k="Next credit note" v={`CN${fy}/${creditSeq + 1}`} />
            </div>
          </div>
        </section>
      </div>
      <Sheet open={picker !== null} onClose={() => setPicker(null)} label={picker === "month" ? "Choose month" : "Choose type"} dialog>
        <p className="d" style={{ fontSize: 24 }}>
          {picker === "month" ? "Month" : "Type"}
        </p>
        <div role="radiogroup" style={{ display: "grid", gap: 4, marginTop: 10 }}>
          {(picker === "month" ? months.map((m) => m.label) : [...TYPES]).map((label, i) => {
            const on = picker === "month" ? i === month : i === type;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={on}
                className={on ? "slip" : "card"}
                style={{ padding: "12px 14px", textAlign: "left", font: "inherit", fontWeight: on ? 700 : 500 }}
                onClick={() => {
                  if (picker === "month") setMonth(i);
                  else setType(i);
                  setPicker(null);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open ? `${open.type} ${open.no}` : "Invoice"} dialog>
        {open && data.ready && <Invoice bill={open} shop={data.shop} />}
      </Sheet>
    </div>
  );
}

function Invoice({ bill, shop }: { bill: Bill; shop: Shop }) {
  const o = bill.order;
  const credit = bill.type === "Credit note";
  const cgst = Math.round(o.gst / 2);
  const rate = (o.gstBps ?? gstRateOf(shop)) / 200;
  const supply = shop.gstin ? placeOfSupply(shop.gstin.slice(0, 2)) : null;
  const sign = credit ? "−" : "";
  return (
    <div>
      <div className="ops-invoice">
        <p className="d" style={{ fontSize: 24 }}>
          {bill.type}
        </p>
        <p className="num" style={{ fontSize: 18 }}>
          {bill.no}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", marginTop: 10 }}>
          <div style={{ minWidth: 0 }}>
            <b>{shop.legalName}</b>
            <br />
            {shop.address}
            <br />
            {shop.gstin ? `GSTIN ${shop.gstin}` : "Not registered under GST"}
            {supply ? (
              <>
                <br />
                Place of supply {supply}
              </>
            ) : null}
            {shop.fssai ? (
              <>
                <br />
                FSSAI {shop.fssai}
              </>
            ) : null}
          </div>
          <div style={{ textAlign: "right" }}>
            Date {date(bill.at)}
            <br />
            Order #{o.token}
            <br />
            {o.customer}
            <br />
            {phone(o.phone)}
          </div>
        </div>
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table style={{ minWidth: 420 }}>
            <thead>
              <tr>
                <th>Item</th>
                <th className="r">Qty</th>
                <th className="r">Rate</th>
                <th className="r">Amount</th>
              </tr>
            </thead>
            <tbody>
              {o.lines.map((l) => (
                <tr key={l.itemId}>
                  <td>{l.name}</td>
                  <td className="r">{l.qty}</td>
                  <td className="r">{inr(l.price)}</td>
                  <td className="r">{inr(l.price * l.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ marginLeft: "auto", maxWidth: 280, marginTop: 10 }}>
          <Row k="Subtotal" v={`${sign}${inr(o.subtotal)}`} />
          {o.discount > 0 && <Row k={`Discount ${o.offerCode}`} v={`−${inr(o.discount)}`} />}
          {o.gst > 0 && (
            <>
              <Row k="Taxable value" v={`${sign}${inr(o.subtotal - o.discount)}`} />
              <Row k={`CGST ${rate}%`} v={`${sign}${inr(cgst)}`} />
              <Row k={`SGST ${rate}%`} v={`${sign}${inr(o.gst - cgst)}`} />
            </>
          )}
          {o.deliveryFee > 0 && <Row k="Delivery" v={`${sign}${inr(o.deliveryFee)}`} />}
          {(o.platformFee ?? 0) > 0 && <Row k="VyapaarMate handling fee, not the shop's sale" v={`${sign}${inr(o.platformFee ?? 0)}`} />}
          <p style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: "2px solid #000", fontWeight: 600 }}>
            <span>{credit ? "Refunded" : "Total"}</span>
            <span className="num" style={{ fontSize: 20 }}>
              {sign}
              {inr(o.total)}
            </span>
          </p>
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          {credit ? `Against ${o.billNo ? `bill ${o.billNo}` : `the bill for order #${o.token}`}. ${o.cancelReason ? `Reason: ${o.cancelReason}.` : ""}` : `Paid by ${o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "online payment" : "cash"}.`}
          {demo() ? " Demo invoice: not a real tax document." : shop.gstin ? " Tax is not payable on reverse charge. Computer-generated, no signature needed." : ""}
        </p>
      </div>
      <div className="ops-noprint" style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button type="button" className="btn signal" style={{ flex: 1 }} onClick={() => window.print()}>
          <Icon name="print" size={18} />
          Print or save as PDF
        </button>
      </div>
    </div>
  );
}
