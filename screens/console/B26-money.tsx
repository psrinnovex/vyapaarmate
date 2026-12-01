import { PhoneScreen } from "@/ui/vm";
import { MoneyLive } from "./parts/B26-money-live";
import "./shop-ops.css";

/** B26 Money */
export default function ScreenB26Money() {
  return (
    <PhoneScreen area="console" pad="52px 16px 0">
      <MoneyLive />
    </PhoneScreen>
  );
}

export const title = "Money";
