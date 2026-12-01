import { PhoneScreen } from "@/ui/vm";
import { OwnerSync, SALON_SHOP } from "./parts/live";
import { BookingBody, BookingDock } from "./parts/bookings";

/** B21 Booking details */
export default function ScreenB21Booking() {
  return (
    <OwnerSync shop={SALON_SHOP}>
      <PhoneScreen area="console" pad="48px 18px 0" bottom={<BookingDock />}>
        <BookingBody />
      </PhoneScreen>
    </OwnerSync>
  );
}

export const title = "Booking";
