import { date, inr, phone as fmtPhone, time } from "@shared/sync/format";
import { billKind, gstRateOf, type Order, type Payment, type Shop } from "@shared/sync/model";
import { invoiceNo } from "./data";

/**
 * The receipt's words and sums (C14), shared by the screen and the file the share sheet sends.
 * Food and kirana: a tax invoice (or bill of supply without GST); clinics and salons: a payment receipt.
 */
export function receiptOf(shop: Shop, order: Order, payment: Payment | null) {
  const tax = order.gst > 0;
  const half = Math.round(order.gst / 2);
  const issued = order.steps.find((s) => s.status === "DELIVERED")?.at ?? order.updatedAt;
  const service = shop.kind === "clinic" || shop.kind === "salon";
  const where = shop.kind === "clinic" ? "clinic" : "salon";
  const paid = service
    ? order.pay === "COMPLETED"
      ? `Paid ${order.method === "UPI" ? `by UPI to ${shop.upi}` : order.method === "ONLINE" ? "online" : "in cash"}, confirmed ${order.method === "ONLINE" ? "automatically" : `by the ${where}`}${payment ? ` at ${time(payment.at)}` : ""}.${payment?.ref ? ` Ref ${payment.ref}.` : ""}`
      : order.pay === "REFUNDED"
        ? order.method === "ONLINE" ? "Refunded to the account that paid." : "Refunded to the same UPI account."
        : order.status === "CANCELLED"
          ? "Cancelled. Nothing is due."
          : `Not paid yet. Pay at the ${shop.kind === "clinic" ? "desk" : "salon"}.`
    : order.pay === "COMPLETED" && payment
      ? payment.method === "ONLINE"
        ? `Paid online, confirmed automatically at ${time(payment.at)}. Ref ${payment.ref}.`
        : `Paid by ${payment.method === "UPI" ? `UPI to ${shop.upi}` : "cash at the counter"}, confirmed by the shop at ${time(payment.at)}.`
      : order.pay === "REFUNDED"
        ? `Cancelled. ${inr(order.total)} refunded to the ${order.method === "ONLINE" ? "account that paid" : "customer's UPI account"}.`
        : order.status === "CANCELLED"
          ? "Cancelled before payment. Nothing is due."
          : `Not paid yet. Pay ${inr(order.total)} at the counter.`;
  return {
    title: service ? "Receipt" : billKind(shop, order),
    number: invoiceNo(order),
    issued: `${date(service ? (order.slot ?? order.createdAt) : issued)}, ${time(service ? (order.slot ?? order.createdAt) : issued)}`,
    seller: shop.legalName.startsWith(shop.name) ? shop.legalName.slice(shop.name.length).trim() : `(${shop.legalName})`,
    ids: [shop.gstin && `GSTIN ${shop.gstin}`, shop.fssai && `FSSAI licence ${shop.fssai}`].filter(Boolean).join(", "),
    customer: `${order.customer}, ${fmtPhone(order.phone)}. Place of supply: ${shop.state}`,
    sac: tax && (shop.kind === "tiffin" || shop.kind === "kitchen") ? " (SAC 996331)" : "",
    lines: order.lines.map((l) => ({ name: l.name, qty: l.qty, amount: l.price * l.qty })),
    tax,
    taxable: order.subtotal - order.discount,
    cgst: half,
    sgst: order.gst - half,
    rate: (order.gstBps ?? gstRateOf(shop)) / 200,
    paid,
    footer: `Issued by ${shop.name} using VyapaarMate. Questions about this order: ${fmtPhone(shop.phone)}.`,
    service,
  };
}

/** Money with two decimals on receipts (₹160.00). */
export const money = (paise: number) => inr(paise).replace(/^(−?₹[\d,]+)$/, "$1.00");

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The receipt as a small HTML page: it opens in any browser and prints to PDF from there. */
export function receiptHtml(shop: Shop, order: Order, payment: Payment | null) {
  const r = receiptOf(shop, order, payment);
  const row = (k: string, v: string, strong = false) => `<tr><td>${strong ? `<b>${esc(k)}</b>` : esc(k)}</td><td></td><td class="r">${strong ? `<b>${esc(v)}</b>` : esc(v)}</td></tr>`;
  const lines = r.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="r">${l.qty}</td><td class="r">${money(l.amount)}</td></tr>`).join("");
  const extra = [
    order.discount > 0 ? row(`Discount (${order.offerCode})`, inr(-order.discount)) : "",
    order.deliveryFee > 0 ? row("Delivery", inr(order.deliveryFee)) : "",
    r.tax ? row("Taxable value", inr(r.taxable)) + row(`CGST ${r.rate}%`, inr(r.cgst)) + row(`SGST ${r.rate}%`, inr(r.sgst)) : "",
    row("Total", inr(order.total), true),
  ].join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.title)} ${esc(r.number)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;max-width:420px;margin:24px auto;padding:0 16px;color:#000}h1{font-size:20px;text-align:center;margin:0}p{margin:6px 0}.c{text-align:center}table{width:100%;border-collapse:collapse;margin-top:10px}td,th{padding:5px 0;text-align:left}.r{text-align:right}hr{border:0;border-top:1px dashed #b9c0b5;margin:12px 0}.m{color:#5b6259}</style></head><body>
<h1>${esc(r.title)}</h1>
<p class="c"><b>${esc(shop.name)}</b> ${esc(r.seller)}<br>${esc(shop.address)}<br>${esc(r.ids)}</p><hr>
<p>${r.service ? "Receipt" : "Invoice"} ${esc(r.number)}, ${esc(r.issued)}${order.token ? `, token ${order.token}` : ""}</p>
<p>${r.service ? `${shop.kind === "clinic" ? "Patient" : "Customer"}: ${esc(order.customer)}` : `Customer: ${esc(r.customer)}`}</p>
<table><thead><tr><th>Item${esc(r.sac)}</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead><tbody>${lines}${extra}</tbody></table>
<p>${esc(r.paid)}</p>${shop.kind === "clinic" ? '<p class="m">Healthcare service, exempt from GST. This is a payment receipt, not a prescription.</p>' : ""}<hr>
<p class="c m">${esc(r.footer)}</p></body></html>`;
}
