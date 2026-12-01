import { PhoneScreen } from "@/ui/vm";
import { OwnerSync, SALON_SHOP } from "./parts/live";
import { MyBookings } from "./parts/bookings";

/** B54 My bookings: what a stylist sees when signed in with their PIN */
export default function ScreenB54MyBookingsStaff() {
  return (
    <OwnerSync shop={SALON_SHOP}>
      <PhoneScreen area="console" pad="52px 18px 0">
        <MyBookings />
      </PhoneScreen>
    </OwnerSync>
  );
}

export const title = "My bookings";
