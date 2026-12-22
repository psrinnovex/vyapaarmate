import { PRE_MONTHS } from "@/features/launch";
import { ConsoleMain } from "@/ui/vm";
import { PreRegistrationsBoard } from "./parts/pre-registrations";

/** A25 Pre-registrations: the shops and customers waiting for VyapaarMate to open */
export default function ScreenA25PreRegistrations() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <PreRegistrationsBoard />
      <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        Each is kept for {PRE_MONTHS} months at most, or until the person asks to be taken off
      </p>
    </ConsoleMain>
  );
}

export const title = "Pre-registrations";
