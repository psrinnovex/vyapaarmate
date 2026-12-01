import { ConsoleMain } from "@/ui/vm";
import { ListingReportsBoard } from "./parts/legal";

/** A15 Listing reports */
export default function ScreenA15ListingReports() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Listing reports
        </h1>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Reports from the Report this listing link and from our own checks.
      </p>
      <ListingReportsBoard />
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        Hiding removes it from customers at once and tells the shop why. The shop can fix it and ask to restore. Every decision is logged with its reason.
      </div>
    </ConsoleMain>
  );
}

export const title = "Listing reports";
