import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { Offline } from "./parts/places";

/** W26 You are offline (installed web app) */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="60px 20px 0" bottom={<DockSlot />}>
      <Offline />
    </PhoneScreen>
  );
}

export const title = "You are offline (installed web app)";
