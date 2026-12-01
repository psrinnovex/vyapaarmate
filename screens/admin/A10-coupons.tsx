import { ConsoleMain } from "@/ui/vm";
import { CouponsBoard } from "./parts/plans";

/** A10 Plan coupons */
export default function ScreenA10Coupons() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <CouponsBoard />
    </ConsoleMain>
  );
}

export const title = "Plan coupons";
