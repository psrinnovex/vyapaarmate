import { ConsoleMain } from "@/ui/vm";
import { OrdersLookup } from "./parts/orders";

/** A07 Orders lookup */
export default function ScreenA07Orders({ q = "" }: { q?: string }) {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Orders lookup
        </h1>
      </div>
      <OrdersLookup initial={q} />
    </ConsoleMain>
  );
}

export const title = "Orders lookup";
