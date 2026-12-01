import { ConsoleMain } from "@/ui/vm";
import { HealthMini, LiveDate, NeedsYou, OverviewKpis, PlanBars } from "./parts/overview";
import { syncMode } from "@/features/sync/runtime";

/** A02 Overview */
export default function ScreenA02Overview() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Overview
        </h1>
        <LiveDate />
      </div>
      <OverviewKpis />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: 0 }}>
          <NeedsYou />
        </section>
        <section style={{ flex: "1 1 360px", minWidth: 0 }}>
          <p className="d" style={{ fontSize: "22px" }}>
            Shops by plan
          </p>
          <PlanBars />
          <p className="d" style={{ fontSize: "22px", marginTop: "22px" }}>
            System health
          </p>
          <HealthMini />
        </section>
      </div>
      {syncMode() !== "remote" && (
        <p className="muted" style={{ fontSize: "13px", marginTop: "18px" }}>
          Demo data: sample shops and simulated payments. Every number here comes from the live demo and updates as it changes.
        </p>
      )}
    </ConsoleMain>
  );
}

export const title = "Overview";
