import { PhoneScreen } from "@/ui/vm";
import { SignInEmail } from "./parts/auth";

/** C18 Sign in with email (existing accounts) */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0">
      <SignInEmail />
    </PhoneScreen>
  );
}

export const title = "Sign in with email (existing accounts)";
