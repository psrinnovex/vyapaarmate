import { ConsoleMain } from "@/ui/vm";
import { DeletionsBoard } from "./parts/legal";

/** A16 Deletions and retention */
export default function ScreenA16Retention() {
  return (
    <ConsoleMain admin style={{padding: "20px 24px 32px", }}><div style={{display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center"}}><h1 className="d" style={{fontSize: "32px", flex: "1"}}>Deletions and retention</h1></div><DeletionsBoard /><p className="d" style={{fontSize: "22px", marginTop: "24px"}}>What we keep, and why</p><div style={{overflowX: "auto", marginTop: "14px"}}><table className="tbl" style={{minWidth: "860px"}}><thead><tr><th>Data</th><th>Kept for</th><th>Why</th></tr></thead><tbody><tr><td>Shop bills and credit notes</td><td>As long as GST law requires</td><td>Tax records the shop must keep</td></tr><tr><td>Our own invoices to shops</td><td>As long as GST law requires</td><td>Our tax records</td></tr><tr><td>System and security logs</td><td>180 days, in India</td><td>CERT-In directions</td></tr><tr><td>Consent records</td><td>While the customer uses the shop, then 1 year</td><td>To show consent was given</td></tr><tr><td>Support tickets</td><td>2 years after closing</td><td>Answering follow-ups and complaints</td></tr><tr><td>Everything else in a deleted account</td><td>Deleted within 30 days</td><td>Not needed</td></tr></tbody></table></div><p className="muted" style={{fontSize: "13px", marginTop: "10px"}}>Draft for the lawyer&apos;s review before launch.</p></ConsoleMain>
  );
}

export const title = "Deletions and retention";
