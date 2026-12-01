import { Screen } from "@/ui/vm";
import { CLINIC_SHOP, OwnerSync } from "@/screens/console/parts/live";
import { WaitingRoom } from "@/screens/console/parts/reception";

/** B57 Waiting-room TV: the token being seen and the next ones, never names */
export default function ScreenB57WaitingRoom() {
  return (
    <Screen>
      <main id="main" className="vm night tv" style={{ position: "relative", overflow: "hidden", padding: "40px 56px", display: "flex", flexDirection: "column" }}>
        <OwnerSync shop={CLINIC_SHOP}>
          <WaitingRoom />
        </OwnerSync>
      </main>
    </Screen>
  );
}

export const title = "Waiting-room screen";
