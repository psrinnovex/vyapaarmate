import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { WaitingScreen } from "./parts/checkout";

/** C09 Waiting for payment: confirms by itself after a few seconds; the failed path is one tap away. */
export default function Screen({ order, via }: { order?: string; via?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <WaitingScreen orderParam={order} via={via} />
    </PhoneScreen>
  );
}

export const title = "Waiting for payment";
