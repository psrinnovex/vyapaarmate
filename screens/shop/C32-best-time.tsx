import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { BestTime } from "./parts/places";

/** C32 Best time to visit (new) */
export default function Screen({ slug }: { slug: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <BestTime slug={slug} />
    </PhoneScreen>
  );
}

export const title = "Best time to visit (new)";
