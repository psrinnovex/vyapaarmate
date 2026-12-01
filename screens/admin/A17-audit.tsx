import { ConsoleMain } from "@/ui/vm";
import { AuditBoard } from "./parts/people";

/** A17 Audit log */
export default function ScreenA17Audit() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <AuditBoard />
      <p className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
        Read only. Nobody, including admins, can edit or delete entries. Kept 180 days in India, then archived.
      </p>
    </ConsoleMain>
  );
}

export const title = "Audit log";
