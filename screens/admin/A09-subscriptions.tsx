import { ConsoleMain } from "@/ui/vm";
import { PlansScreen } from "./parts/plans-switch";
import { FOUNDING, FOUNDING_PRO_MONTHLY, rupees } from "@/features/billing/plans";

/** A09 Subscriptions and our invoices */
export default function ScreenA09Subscriptions() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <h1 className="d" style={{ fontSize: "32px" }}>Plans and invoices</h1>
      <PlansScreen />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "16px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "0px", fontSize: "14px", lineHeight: "1.5" }}>
            <b>Founding {FOUNDING.seats}, after the free {FOUNDING.months} months:</b> shops that did nothing move to Free by themselves; shops that said yes move to Pro at {rupees(FOUNDING_PRO_MONTHLY)} a month or {rupees(FOUNDING_PRO_MONTHLY * 10)} a year for {FOUNDING.lockMonths} months. Reminders go at {FOUNDING.reminders.join(", ").replace(/, (\d+)$/, " and $1")} days.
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
