import { ConsoleMain } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { NewBill } from "./parts/new-bill";
import "./shop-ops.css";

/** B64 New bill: walk-in customers, tables eating in and clients served without a booking */
export default function ScreenB64NewBill() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <OwnerSync>
        <NewBill />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "New bill";
