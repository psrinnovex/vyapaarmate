import { Screen } from "@/ui/vm";
import { OwnerSync } from "@/screens/console/parts/live";
import { Kitchen } from "./parts/kitchen";

/** B53 Kitchen screen (a tablet or TV by the stove) */
export default function ScreenB53Kitchen() {
  return (
    <Screen>
      <main id="main" className="vm night kds" style={{ position: "relative", padding: "22px 24px" }}>
        <OwnerSync>
          <Kitchen />
        </OwnerSync>
      </main>
    </Screen>
  );
}

export const title = "Kitchen screen";
