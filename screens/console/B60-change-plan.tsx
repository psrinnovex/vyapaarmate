import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { ChangePlanCards } from "./parts/plan-board";

/** B60 Change plan (new) */
export default function ScreenB60ChangePlan() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{
            width: "44px",
            height: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: "-10px",
            color: "inherit",
          }}
          href="/console/settings/plan"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Change plan
        </p>
      </div>
      <ChangePlanCards />
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
        Moving up starts now, with credit for the days you have paid for. Moving down takes effect when this period ends. Your data, link and QR stay the same on every plan.
      </div>
    </PhoneScreen>
  );
}

export const title = "Change plan (new)";
