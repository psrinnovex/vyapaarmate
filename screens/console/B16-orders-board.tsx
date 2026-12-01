import { ConsoleMain } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { OrdersBoard } from "./parts/orders";

/** B16 Orders board: today's orders, live */
export default function ScreenB16OrdersBoard() {
  return (
    <ConsoleMain>
      <OwnerSync>
        <OrdersBoard />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Orders";
