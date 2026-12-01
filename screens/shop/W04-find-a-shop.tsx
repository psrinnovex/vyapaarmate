import { PhoneScreen } from "@/ui/vm";
import { FindShops } from "./parts/places";

/** W04 Find a shop */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="20px 16px 0">
      <FindShops />
    </PhoneScreen>
  );
}

export const title = "Find a shop";
