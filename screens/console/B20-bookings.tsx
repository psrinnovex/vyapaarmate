import { ConsoleMain } from "@/ui/vm";
import { OwnerSync, SALON_SHOP } from "./parts/live";
import { BookingsCalendar } from "./parts/bookings";

/** B20 Bookings calendar: one column per person, live */
export default function ScreenB20Bookings() {
  return (
    <ConsoleMain style={{ padding: "24px 28px" }}>
      <OwnerSync shop={SALON_SHOP}>
        <BookingsCalendar />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Bookings";
