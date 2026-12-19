import { ConsoleMain } from "@/ui/vm";
import { AuditBoard } from "./parts/people";

/** A17 Audit log */
export default function ScreenA17Audit() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <AuditBoard />
      <p className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
        Read only: nobody on the team can change or remove an entry, and each is kept for a year
      </p>
    </ConsoleMain>
  );
}

export const title = "Audit log";
