import { SheetScreen } from "@/ui/vm";
import { CancelPlan } from "./parts/plan-board";

/** B61 Cancel plan (new) */
export default function ScreenB61CancelPlan() {
  return (
    <SheetScreen
      area="console"
      closeHref="/console/settings/plan"
      label="Cancel plan"
      under={
        <>
          <div style={{ padding: "60px 20px" }}>
            <p className="d" style={{ fontSize: "30px" }}>
              Plan and billing
            </p>
          </div>
        </>
      }
    >
      <CancelPlan />
    </SheetScreen>
  );
}

export const title = "Cancel plan (new)";
