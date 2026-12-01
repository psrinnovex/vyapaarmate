import { ConsoleMain } from "@/ui/vm";
import { PaymentsBoard } from "./parts/orders";

/** A08 Payments and reconciliation */
export default function ScreenA08Payments() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <PaymentsBoard />
    </ConsoleMain>
  );
}

export const title = "Payments and reconciliation";
