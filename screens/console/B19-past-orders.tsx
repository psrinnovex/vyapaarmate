import { ConsoleMain } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { PastOrders } from "./parts/past-orders";

/** B19 Past orders: search, filters, pages and CSV export */
export default function ScreenB19PastOrders() {
  return (
    <ConsoleMain>
      <OwnerSync>
        <PastOrders />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Past orders";
