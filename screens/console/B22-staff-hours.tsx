import { Suspense } from "react";
import { PhoneScreen } from "@/ui/vm";
import { OwnerSync, SALON_SHOP } from "./parts/live";
import { StaffHours } from "./parts/bookings";

/** B22 Staff hours: weekly hours, time off and slot length for one person */
export default function ScreenB22StaffHours() {
  return (
    <OwnerSync shop={SALON_SHOP}>
      <PhoneScreen area="console" pad="48px 18px 0">
        <Suspense>
          <StaffHours />
        </Suspense>
      </PhoneScreen>
    </OwnerSync>
  );
}

export const title = "Staff hours";
