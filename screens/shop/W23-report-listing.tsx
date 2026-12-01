import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { ReportListing } from "./parts/places";

/** W23 Report this listing */
export default function Screen({ slug, item }: { slug: string; item?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<DockSlot />}>
      <ReportListing slug={slug} item={item} />
    </PhoneScreen>
  );
}

export const title = "Report this listing";
