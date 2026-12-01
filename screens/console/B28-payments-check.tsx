import { ConsoleMain } from "@/ui/vm";
import { PaymentsCheckLive } from "./parts/B28-payments-check-live";
import "./shop-ops.css";

/** B28 Payments to check */
export default function ScreenB28PaymentsCheck() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <PaymentsCheckLive />
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        Money never comes to VyapaarMate. To check a UPI payment, open your bank or UPI business app and look for the reference number.
      </div>
    </ConsoleMain>
  );
}

export const title = "Payments to check";
