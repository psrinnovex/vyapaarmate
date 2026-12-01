import { ConsoleMain } from "@/ui/vm";
import { ShopsBoard } from "./parts/shops";

/** A05 Shops */
export default function ScreenA05Shops() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <ShopsBoard />
      <p className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
        Shop money never passes through us, so there is no balance column.
      </p>
    </ConsoleMain>
  );
}

export const title = "Shops";
