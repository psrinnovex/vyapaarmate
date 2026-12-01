import { FailedStep } from "./parts/plan";

/** B08 Plan payment failed. The working step lives in parts/plan.tsx. */
export default function ScreenB08cPlanFailed() {
  return <FailedStep />;
}

export const title = "Plan payment failed";
