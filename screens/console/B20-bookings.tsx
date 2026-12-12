import { ConsoleMain } from "@/ui/vm";
import { COUNTER_SHOP, OwnerSync, SALON_SHOP } from "./parts/live";
import { BookingsCalendar, BookingsOnly } from "./parts/bookings";

/** B20 Bookings calendar: one column per person, live. Only salons and clinics take bookings. */
export default function ScreenB20Bookings() {
  return (
    <ConsoleMain style={{ padding: "24px 28px" }}>
      <OwnerSync shop={COUNTER_SHOP}>
        <BookingsOnly>
          <OwnerSync shop={SALON_SHOP}>
            <BookingsCalendar />
          </OwnerSync>
        </BookingsOnly>
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Bookings";
