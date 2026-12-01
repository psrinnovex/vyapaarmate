import { PhoneScreen } from "@/ui/vm";
import { BookDock, PickTime } from "./parts/services";

/** C04 Pick a doctor and time */
export default function Screen({ slug, reschedule }: { slug: string; reschedule?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<BookDock slug={slug} />}>
      <PickTime slug={slug} reschedule={reschedule} />
    </PhoneScreen>
  );
}

export const title = "Pick a doctor and time";
