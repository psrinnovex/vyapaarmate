import Link from "next/link";
import { PhoneScreen } from "@/ui/vm";
import { SignIn } from "./parts/auth";

/** C18 Sign in with a code (also adds a phone after email sign-in) */
export default function Screen({ adding }: { adding?: boolean }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={
      <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
        By continuing you agree to the{" "}
        <Link href="/terms" transitionTypes={["nav-forward"]}>
          Terms
        </Link>{" "}
        and the{" "}
        <Link href="/privacy" transitionTypes={["nav-forward"]}>
          Privacy notice
        </Link>
        .
      </p>
    }>
      <SignIn adding={adding} />
    </PhoneScreen>
  );
}

export const title = "Sign in";
