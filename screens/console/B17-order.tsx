import { PhoneScreen } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { OrderBody, OrderDock } from "./parts/orders";

/** B17 Order: one order, its steps, payment and WhatsApp updates */
export default function ScreenB17Order() {
  return (
    <OwnerSync>
      <PhoneScreen area="console" pad="48px 16px 0" bottom={<OrderDock />}>
        <OrderBody />
      </PhoneScreen>
    </OwnerSync>
  );
}

export const title = "Order";
