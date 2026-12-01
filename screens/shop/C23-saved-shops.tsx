import Link from "next/link";
import { Icon, CustomerTabs, PhoneScreen } from "@/ui/vm";
import { SavedShops } from "./parts/account";

/** C23 Saved shops */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" tabs={<CustomerTabs active="account" />}>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Saved shops
        </p>
        <img src="/clay/red_heart.png" alt="" width="40" height="40" style={{ display: "block", flexShrink: 0, width: "40px", height: "40px" }} />
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Tap the heart on any shop page to keep it here.
      </p>
      <SavedShops />
    </PhoneScreen>
  );
}

export const title = "Saved shops";
