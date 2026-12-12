import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { PrinterSettings } from "./parts/printer-settings";

/** B65 Printer and bills: how this device prints bills and kitchen tickets. */
export default function ScreenB65Printer() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" }} href="/console/more" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Printer and bills
        </p>
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        For this phone or computer. Each counter keeps its own printer
      </p>
      <PrinterSettings />
    </PhoneScreen>
  );
}

export const title = "Printer and bills";
