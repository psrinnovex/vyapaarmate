import { PhoneScreen } from "@/ui/vm";
import { ResetPassword } from "./parts/auth";

/** C20 Reset password: ask for a link */
export default function Screen({ email }: { email?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0">
      <ResetPassword initialEmail={email} />
    </PhoneScreen>
  );
}

export const title = "Reset password: ask for a link";
