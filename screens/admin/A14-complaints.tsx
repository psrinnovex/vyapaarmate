import Link from "@/ui/link";
import { ConsoleMain } from "@/ui/vm";
import { grievanceLine } from "@/features/site/company";
import { ComplaintsBoard } from "./parts/legal";

/** A14 Complaints and data requests */
export default function ScreenA14Complaints() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Complaints and data requests
        </h1>
        <Link className="btn danger sm" href="/admin/breach" transitionTypes={["nav-forward"]}>
          Start a breach response
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
        Each item carries its legal clock. Grievance officer: {grievanceLine(false) ?? "not set yet (NEXT_PUBLIC_GRIEVANCE_NAME and _EMAIL)"}.
      </p>
      <ComplaintsBoard />
      <p className="hint" style={{ marginTop: "10px" }}>
        Clocks follow the E-Commerce Rules, the IT Rules amendment of Feb 2026 and the DPDP Rules 2025; counsel confirms them before launch.
      </p>
    </ConsoleMain>
  );
}

export const title = "Complaints and data requests";
