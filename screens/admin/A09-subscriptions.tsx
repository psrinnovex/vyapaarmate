import { ConsoleMain } from "@/ui/vm";
import { PlansScreen } from "./parts/plans-switch";

/** A09 Subscriptions and our invoices */
export default function ScreenA09Subscriptions() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <PlansScreen />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "16px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "0px", fontSize: "14px", lineHeight: "1.5" }}>
            <b>Founding 100, after the free three months:</b> shops that did nothing move to Free by themselves; shops that said yes move to Pro at ₹299 a month or ₹2,990 a year for 12 months. Reminders go at 30, 15 and 3 days.
          </div>
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "0px", fontSize: "14px", lineHeight: "1.5" }}>
            <b>Our invoices</b> are numbered VM/26-27/000001 onwards, without gaps, with our GSTIN and the shop&apos;s GSTIN if they gave one. Test payments use VMT/…; refunds get credit notes (CN/…).
          </div>
        </section>
      </div>
    </ConsoleMain>
  );
}

export const title = "Subscriptions and our invoices";
