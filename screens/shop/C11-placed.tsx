import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { Placed } from "./parts/order";

/** C11 Order placed: the one celebratory moment. */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <PhoneScreen area="shop" pad="72px 24px 0" bottom={<DockSlot />}>
      <Placed orderKey={orderKey} />
    </PhoneScreen>
  );
}

export const title = "Order placed";
