import { ConsoleMain } from "@/ui/vm";
import { CustomerLive } from "./parts/B31-customer-live";
import "./shop-ops.css";

/** B31 Customer details */
export default function ScreenB31Customer() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <CustomerLive />
    </ConsoleMain>
  );
}

export const title = "Customer details";
