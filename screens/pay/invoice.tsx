import { rupees } from "@/features/billing/plans";
import type { Invoice } from "@/server/billing/service";
import { PrintButton } from "./print";

/** A GST tax invoice or credit note, laid out for A4 and for a phone screen. */
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

export function InvoicePage({ invoice: inv }: { invoice: Invoice & { issuedAt: number } }) {
  const credit = inv.kind === "credit";
  const row = (k: string, v: string, bold = false) => (
    <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0", fontWeight: bold ? 600 : 400 }}>
      <span>{k}</span>
      <span className="num">{v}</span>
    </p>
  );
  return (
    <main style={{ maxWidth: "760px", margin: "0 auto", padding: "40px 24px 56px", fontSize: "15px", lineHeight: 1.5 }}>
      {inv.seller.test ? (
        <p className="chip wait" style={{ marginBottom: "16px" }}>
          Test invoice from a test payment, not valid for GST
        </p>
      ) : null}
      <div style={{ display: "flex", justifyContent: "space-between", gap: "24px", flexWrap: "wrap" }}>
        <div>
          <h1 className="d" style={{ fontSize: "28px" }}>
            {credit ? "Credit note" : inv.seller.gstin && !inv.seller.test ? "Tax invoice" : "Invoice"}
          </h1>
          <p className="num" style={{ marginTop: "4px" }}>
            {inv.number}
          </p>
          <p className="muted">{dateFmt.format(inv.issuedAt)}</p>
          {inv.ref_invoice ? <p className="muted">Against invoice {inv.ref_invoice}</p> : null}
        </div>
        <div style={{ textAlign: "right" }}>
          <p style={{ fontWeight: 600 }}>{inv.seller.name}</p>
          {inv.seller.address ? <p className="muted">{inv.seller.address}</p> : null}
          {inv.seller.gstin ? <p>GSTIN {inv.seller.gstin}</p> : null}
        </div>
      </div>
      <hr className="rule" style={{ margin: "20px 0" }} />
      <p className="muted">Billed to</p>
      <p style={{ fontWeight: 600 }}>{inv.buyer.name}</p>
      {inv.buyer.address ? <p>{inv.buyer.address}</p> : null}
      {inv.buyer.gstin ? <p>GSTIN {inv.buyer.gstin}</p> : null}
      <p className="muted">
        Place of supply: {inv.buyer.state ? `${inv.buyer.state}${inv.buyer.stateCode ? ` (${inv.buyer.stateCode})` : ""}` : "not given"}
      </p>
      <hr className="rule" style={{ margin: "20px 0" }} />
      {inv.lines.map((line, i) => (
        <div key={i}>{row(line.text, rupees(line.amount))}</div>
      ))}
      <hr className="rule" style={{ margin: "12px 0" }} />
      {row("Taxable value", rupees(inv.taxable_paise))}
      {inv.igst_paise ? row("IGST 18%", rupees(inv.igst_paise)) : null}
      {inv.cgst_paise ? row("CGST 9%", rupees(inv.cgst_paise)) : null}
      {inv.sgst_paise ? row("SGST 9%", rupees(inv.sgst_paise)) : null}
      {row(credit ? "Total refunded" : inv.total_paise === 0 ? "Total, nothing to pay" : "Total paid", rupees(inv.total_paise), true)}
      <p className="muted" style={{ fontSize: "13px", marginTop: "24px" }}>
        SAC 998314. {inv.seller.gstin ? "Tax is not payable on reverse charge. " : ""}This is a computer-generated document and needs no signature.
      </p>
      <PrintButton />
    </main>
  );
}
