import { ConsoleMain } from "@/ui/vm";
import { ShopDetail } from "./parts/shops";

/** A06 Shop details */
export default function ScreenA06Shop({ slug = "" }: { slug?: string }) {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <ShopDetail slug={slug} />
    </ConsoleMain>
  );
}

export const title = "Shop details";
