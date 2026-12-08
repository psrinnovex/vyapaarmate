import { SYNC_MODE } from "@/sync";
import { PlanScreen } from "@/screens/business/settings/plan";
import { LivePlanScreen } from "@/screens/business/settings/plan-live";

/** B50 Plan and billing (real billing on real data; the sample plan in the demo). */
export default function PlanSettings() {
  return SYNC_MODE === "remote" ? <LivePlanScreen /> : <PlanScreen />;
}
