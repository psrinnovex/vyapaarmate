import { ConsoleMain } from "@/ui/vm";
import { CustomersLive } from "./parts/B30-customers-live";
import "./shop-ops.css";

/** B30 Customers */
export default function ScreenB30Customers() {
  return (
    <ConsoleMain style={{ padding: "20px 24px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <CustomersLive />
    </ConsoleMain>
  );
}

export const title = "Customers";
