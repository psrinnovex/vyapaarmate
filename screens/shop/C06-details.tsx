import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { DetailsForm } from "./parts/checkout";

/** C06 Your details */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <DetailsForm />
    </PhoneScreen>
  );
}

export const title = "Your details";
