import { PhoneScreen } from "@/ui/vm";
import { Receipt } from "./parts/order";

/** C14 Receipt (prints on its own) */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <PhoneScreen area="shop" bg="#f2f4f0" pad="48px 16px 0">
      <Receipt orderKey={orderKey} />
    </PhoneScreen>
  );
}

export const title = "Receipt";
