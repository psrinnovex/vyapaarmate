import { PhoneScreen } from "@/ui/vm";
import { PayScreen } from "./parts/checkout";

/** C08 Pay: UPI app, QR code, or at the counter (simulated). */
export default function Screen({ order }: { order?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 20px 0">
      <PayScreen orderParam={order} />
    </PhoneScreen>
  );
}

export const title = "Pay";
