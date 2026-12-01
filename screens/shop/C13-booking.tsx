import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { Booking } from "./parts/order";

/** C13 Booking details */
export default function Screen({ bookingKey }: { bookingKey: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0" bottom={<DockSlot />}>
      <Booking bookingKey={bookingKey} />
    </PhoneScreen>
  );
}

export const title = "Booking details";
