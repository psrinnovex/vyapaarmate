import { PhoneScreen } from "@/ui/vm";
import { BookingReceipt } from "./parts/order";

/** C14 Receipt (clinic, also salons) */
export default function Screen({ bookingKey }: { bookingKey: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0">
      <BookingReceipt bookingKey={bookingKey} />
    </PhoneScreen>
  );
}

export const title = "Receipt (clinic)";
