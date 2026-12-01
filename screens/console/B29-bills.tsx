import { ConsoleMain } from "@/ui/vm";
import { BillsLive } from "./parts/B29-bills-live";
import "./shop-ops.css";

/** B29 Bills and invoices */
export default function ScreenB29Bills() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <BillsLive />
    </ConsoleMain>
  );
}

export const title = "Bills and invoices";
