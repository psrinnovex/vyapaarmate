import { SYNC_MODE } from "@/sync";
import { PlanScreen } from "@/screens/business/settings/plan";
import { LivePlanScreen } from "@/screens/business/settings/plan-live";

/** B61 Cancel plan: the sheet over Plan and billing (closing it goes back). */
export default function CancelPlan() {
  return SYNC_MODE === "remote" ? <LivePlanScreen cancel /> : <PlanScreen cancel />;
}
