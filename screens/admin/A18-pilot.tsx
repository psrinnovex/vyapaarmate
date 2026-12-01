import { ConsoleMain } from "@/ui/vm";
import { PilotBoard } from "./parts/ops";

/** A18 Pilot programme */
export default function ScreenA18Pilot() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <PilotBoard />
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        Quiet for 3 days means someone from our team calls the shop. Notes go on the shop&apos;s page.
      </div>
    </ConsoleMain>
  );
}

export const title = "Pilot programme";
