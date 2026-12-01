import { Screen } from "@/ui/vm";
import { StaffPinLive } from "./parts/B59-staff-pin-live";
import "./shop-ops.css";

/** B59 Counter screen: staff PIN (new) */
export default function ScreenB59StaffPin() {
  return (
    <Screen>
      <StaffPinLive />
    </Screen>
  );
}

export const title = "Counter screen: staff PIN";
