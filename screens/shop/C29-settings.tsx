import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { Settings } from "./parts/account";

/** C29 Settings */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Settings
        </p>
      </div>
      <Settings />
    </PhoneScreen>
  );
}

export const title = "Settings";
