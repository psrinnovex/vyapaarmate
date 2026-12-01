import Link from "next/link";
import { CustomerTabs, PhoneScreen } from "@/ui/vm";
import { MyBookings } from "./parts/account";

/** C22 My bookings */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="52px 16px 0" tabs={<CustomerTabs active="orders" />}>
      <p className="d" style={{ fontSize: 30 }}>
        Orders
      </p>
      <nav aria-label="Orders or bookings" style={{ display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "14px", fontSize: "15px" }}>
        <Link style={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }} href="/me/orders" transitionTypes={["nav-back"]}>
          Orders
        </Link>
        <Link aria-current="page" style={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "700", background: "#fff" }} href="/me/bookings">
          Bookings
        </Link>
      </nav>
      <MyBookings />
    </PhoneScreen>
  );
}

export const title = "My bookings";
