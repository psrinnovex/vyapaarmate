import { ConsoleMain } from "@/ui/vm";
import { CLINIC_SHOP, OwnerSync } from "./parts/live";
import { Reception } from "./parts/reception";

/** B56 Clinic reception: today's token queue, live */
export default function ScreenB56Reception() {
  return (
    <ConsoleMain>
      <OwnerSync shop={CLINIC_SHOP}>
        <Reception />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Today's queue";
