import { ConsoleMain } from "@/ui/vm";
import { ApprovalsBoard } from "./parts/approvals";

/** A03 Approvals queue */
export default function ScreenA03Approvals() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <ApprovalsBoard />
      <p className="muted" style={{ fontSize: "14px", marginTop: "12px" }}>
        Target: decide within one working day. Clinics also need each doctor&apos;s registration checked on the council&apos;s site.
      </p>
    </ConsoleMain>
  );
}

export const title = "Approvals queue";
