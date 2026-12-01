import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { Rate } from "./parts/order";

/** C17 Rate your order (later release) */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <Rate orderKey={orderKey} />
    </PhoneScreen>
  );
}

export const title = "Rate your order (later release)";
