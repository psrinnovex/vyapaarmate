import { PhoneScreen } from "@/ui/vm";
import { CartDock, CartScreen } from "./parts/checkout";

/** C05 Cart: quantities, notes, offer and totals; kept across reloads. */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<CartDock />}>
      <CartScreen />
    </PhoneScreen>
  );
}

export const title = "Cart";
