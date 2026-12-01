import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { NewPassword } from "./parts/auth";

/** C20 Reset password: choose a new one */
export default function Screen({ email, token }: { email?: string; token?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <NewPassword email={email} token={token} />
    </PhoneScreen>
  );
}

export const title = "Reset password: choose a new one";
