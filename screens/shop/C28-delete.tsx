import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { DeleteAccount } from "./parts/account";

/** C28 Delete my account */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<DockSlot />}>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "24px", flex: "1" }}>
          Delete my account
        </p>
        <img src="/clay/wastebasket.png" alt="" width="40" height="40" style={{ display: "block", flexShrink: 0, width: "40px", height: "40px" }} />
      </div>
      <DeleteAccount />
    </PhoneScreen>
  );
}

export const title = "Delete my account";
