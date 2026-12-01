import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { Help } from "./parts/account";

/** C30 Help */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<DockSlot />}>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/me" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Help
        </p>
        <img src="/clay/woman_technologist.png" alt="" width="44" height="44" style={{ display: "block", flexShrink: 0, width: "44px", height: "44px" }} />
      </div>
      <Help />
    </PhoneScreen>
  );
}

export const title = "Help";
