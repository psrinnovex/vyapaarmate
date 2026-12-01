import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { VerifyCode } from "./parts/checkout";

/** C07 Verify phone (also for sign in, new accounts and deleting an account) */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <VerifyCode />
    </PhoneScreen>
  );
}

export const title = "Verify phone";
