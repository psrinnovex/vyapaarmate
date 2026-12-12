import { ConsoleMain } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { QrKit } from "./parts/qr-kit";
import "./shop-ops.css";

/** B47 QR standee and share kit */
export default function ScreenB47QrKit() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <OwnerSync>
        <QrKit />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "QR standee and share kit";
