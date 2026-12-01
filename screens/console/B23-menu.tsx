import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { MenuLive } from "./parts/B23-menu-live";
import "./shop-ops.css";

/** B23 Menu and stock */
export default function ScreenB23Menu() {
  return (
    <PhoneScreen area="console" pad="52px 16px 0">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "30px" }}>
          Menu and stock
        </h1>
        <Link className="btn ink sm" href="/console/menu/item/new" transitionTypes={["nav-forward"]}>
          <Icon name="plus" size={16} />
          Add item
        </Link>
      </div>
      <MenuLive />
    </PhoneScreen>
  );
}

export const title = "Menu and stock";
