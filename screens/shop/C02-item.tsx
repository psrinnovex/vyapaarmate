import { SheetScreen } from "@/ui/vm";
import { ItemSheet, ShopUnder } from "./parts/shop-page";

/** C02 Item: a sheet over the shop page. */
export default function Screen({ slug, item }: { slug: string; item: string }) {
  return (
    <SheetScreen under={<ShopUnder slug={slug} />} closeHref={`/s/${slug}`} label="Item">
      <ItemSheet slug={slug} itemKey={item} />
    </SheetScreen>
  );
}

export const title = "Item";
