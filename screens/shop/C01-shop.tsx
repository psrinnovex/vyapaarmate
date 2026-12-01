import { PhoneScreen } from "@/ui/vm";
import { CartBar, ShopMenu } from "./parts/shop-page";

/** C01 Shop page: menu, sections, sold-out state; the cart bar slides in with the first item. */
export default function Screen({ slug }: { slug: string }) {
  return (
    <PhoneScreen area="shop" style={{ padding: "48px 0 0" }} bottom={<CartBar slug={slug} />}>
      <ShopMenu slug={slug} />
    </PhoneScreen>
  );
}

export const title = "Shop page";
