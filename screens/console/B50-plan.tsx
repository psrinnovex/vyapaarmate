import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { AfterChoice, PlanBilling, PlanHero } from "./parts/plan-board";
import { DemoOnly } from "./parts/more-settings";

/** B50 Plan and billing */
export default function ScreenB50Plan() {
  return (
    <PhoneScreen area="console" pad="48px 16px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px" }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" />
        </Link>
        <p className="d" style={{ fontSize: "26px" }}>
          Plan and billing
        </p>
      </div>
      <PlanHero />
      <PlanBilling />
<DemoOnly>
      <p style={{ fontWeight: "600", marginTop: "16px" }}>This month</p>
      <div style={{ display: "grid", gap: "10px", marginTop: "8px", fontSize: "14px" }}>
        <div>
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Orders</span>
            <span>
              <b className="num" style={{ fontSize: "16px" }}>
                1,284
              </b>{" "}
              <span className="muted">of unlimited</span>
            </span>
          </p>
        </div>
        <div>
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Staff phones</span>
            <span>
              <b className="num" style={{ fontSize: "16px" }}>
                2
              </b>{" "}
              <span className="muted">of 10</span>
            </span>
          </p>
          <div style={{ height: "6px", borderRadius: "3px", background: "#f2f4f0", marginTop: "4px" }}>
            <div style={{ width: "20%", height: "100%", borderRadius: "3px", background: "#000" }}></div>
          </div>
        </div>
        <div>
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Counter screens</span>
            <span>
              <b className="num" style={{ fontSize: "16px" }}>
                1
              </b>{" "}
              <span className="muted">of 3</span>
            </span>
          </p>
          <div style={{ height: "6px", borderRadius: "3px", background: "#f2f4f0", marginTop: "4px" }}>
            <div style={{ width: "33%", height: "100%", borderRadius: "3px", background: "#000" }}></div>
          </div>
        </div>
        <div className="panel" style={{ padding: "10px 12px" }}>
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <span>WhatsApp messages sent</span>
            <b className="num" style={{ fontSize: "16px" }}>
              812
            </b>
          </p>
          <p className="muted" style={{ marginTop: "2px" }}>
            About ₹94 this month, billed to you by Meta, not by us.
          </p>
        </div>
      </div>
      <p style={{ fontWeight: "600", marginTop: "16px" }}>After 26 May</p>
      <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
        <AfterChoice />
      </div>
</DemoOnly>
      <p style={{ fontSize: "14px", marginTop: "14px", display: "flex", justifyContent: "space-between" }}>
        <DemoOnly>
          <Link style={{ fontWeight: "600" }} href="/help" transitionTypes={["nav-forward"]}>
            GST invoices
          </Link>
        </DemoOnly>
        <Link style={{ fontWeight: "600" }} href="/console/settings/plan/change" transitionTypes={["nav-forward"]}>
          Cancel or change plan
        </Link>
      </p>
    </PhoneScreen>
  );
}

export const title = "Plan and billing";
