import { PhoneScreen } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { NewOrderPage } from "./parts/new-order";

/** B15 New order alert (also rings as a sheet on the counter when an order arrives) */
export default function ScreenB15NewOrder() {
  return (
    <PhoneScreen area="console" night style={{ padding: "64px 20px 28px", display: "flex", flexDirection: "column" }}>
      <OwnerSync>
        <NewOrderPage />
      </OwnerSync>
    </PhoneScreen>
  );
}

export const title = "New order alert";
