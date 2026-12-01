import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { CreateAccount } from "./parts/auth";

/** C19 Create account */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <CreateAccount />
    </PhoneScreen>
  );
}

export const title = "Create account";
