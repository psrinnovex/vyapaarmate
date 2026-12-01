import { PhoneScreen } from "@/ui/vm";
import { Track } from "./parts/order";

/** C12 Track order: steps change live as the shop moves the order. */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0">
      <Track orderKey={orderKey} />
    </PhoneScreen>
  );
}

export const title = "Track order";
