import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { FailedScreen } from "./parts/checkout";

/** C10 Payment failed */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <FailedScreen />
    </PhoneScreen>
  );
}

export const title = "Payment failed";
