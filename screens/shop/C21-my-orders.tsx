import { CustomerTabs, PhoneScreen } from "@/ui/vm";
import { MyOrders } from "./parts/account";

/** C21 My orders: live now, earlier with reorder. */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="52px 20px 0" tabs={<CustomerTabs active="orders" />}>
      <MyOrders />
    </PhoneScreen>
  );
}

export const title = "My orders";
