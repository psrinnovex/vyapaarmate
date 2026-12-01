import { PhoneScreen } from "@/ui/vm";
import { DockSlot } from "./parts/checkout";
import { ReportProblem } from "./parts/order";

/** C16 Report a problem */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<DockSlot />}>
      <ReportProblem orderKey={orderKey} />
    </PhoneScreen>
  );
}

export const title = "Report a problem";
