import Link from "@/ui/link";
import { Screen } from "@/ui/vm";
import { LangMenu } from "@/features/i18n/picker";
import { BrandMark } from "@/features/app-icon";
import { WhenOpen } from "@/features/launch-live";
import { SignInForm, SignInLivePanel, WhoSignsIn } from "./parts/B62-console-sign-in-live";
import "./shop-ops.css";

/** B62 Console sign in (new) */
export default function ScreenB62ConsoleSignIn() {
  return (
    <Screen>
      <div className="vm ops" style={{ width: "100%", minHeight: "100dvh", display: "flex", flexWrap: "wrap" }}>
        <section className="ops-signin-left" style={{ flex: "1 1 520px", minWidth: 0, padding: "48px 64px", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <BrandMark app="business" size={36} />
            <span className="d" style={{ fontSize: "22px" }}>
              VyapaarMate Business
            </span>
            <LangMenu className="join-lang" />
          </div>
          <div style={{ maxWidth: "420px", margin: "auto 0", paddingTop: 24, paddingBottom: 24 }}>
            <h1 className="d" style={{ fontSize: "clamp(34px, 9vw, 44px)", marginTop: "0px" }}>
              Sign in to your counter
            </h1>
            <WhoSignsIn />
            <SignInForm />
            <WhenOpen
              before={
                <p style={{ fontSize: "15px", marginTop: "18px" }}>
                  Not on VyapaarMate yet?{" "}
                  <Link style={{ fontWeight: "600" }} href="/pre-register?for=shop" transitionTypes={["nav-forward"]}>
                    Pre-register your shop
                  </Link>
                </p>
              }
            >
              <p style={{ fontSize: "15px", marginTop: "18px" }}>
                New shop?{" "}
                <Link style={{ fontWeight: "600" }} href="/join" transitionTypes={["nav-forward"]}>
                  Register
                </Link>
              </p>
            </WhenOpen>
            <p style={{ fontSize: "15px", marginTop: "8px" }}>
              Ordering from a shop?{" "}
              <Link style={{ fontWeight: "600" }} href="/signin" transitionTypes={["nav-forward"]}>
                Customer sign-in
              </Link>
            </p>
          </div>
          <p className="muted" style={{ fontSize: "13px" }}>
            PSHR INNOVEX PRIVATE LIMITED.{" "}
            <Link href="/privacy" transitionTypes={["nav-forward"]}>
              Privacy
            </Link>
            ,{" "}
            <Link href="/terms" transitionTypes={["nav-forward"]}>
              Terms
            </Link>
          </p>
        </section>
        <section
          className="night ops-signin-right"
          style={{ flex: "1 1 520px", minWidth: 0, padding: "48px", display: "flex", flexDirection: "column", justifyContent: "center", gap: "12px", borderRadius: "28px 0 0 28px" }}
        >
          <SignInLivePanel />
          <p className="d" style={{ fontSize: "40px", color: "#fff", maxWidth: "460px", marginTop: "18px" }}>
            Your phone, the counter screen and this computer show the same orders, live.
          </p>
        </section>
      </div>
    </Screen>
  );
}

export const title = "Console sign in";
