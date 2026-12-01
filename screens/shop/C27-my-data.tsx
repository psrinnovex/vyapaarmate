import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { MyData } from "./parts/account";

/** C27 Download my data */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "24px", flex: "1" }}>
          Download my data
        </p>
      </div>
      <MyData />
    </PhoneScreen>
  );
}

export const title = "Download my data";
