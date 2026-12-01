import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { Privacy } from "./parts/account";

/** C26 Privacy and consent */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "24px", flex: "1" }}>
          Privacy and consent
        </p>
        <img src="/clay/shield.png" alt="" width="40" height="40" style={{ display: "block", flexShrink: 0, width: "40px", height: "40px" }} />
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Each shop asks separately. Turning something off stops it from the next message.
      </p>
      <Privacy />
    </PhoneScreen>
  );
}

export const title = "Privacy and consent";
