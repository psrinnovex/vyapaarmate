import { ConsoleMain } from "@/ui/vm";
import { ReviewBoard } from "./parts/approvals";

/** A04 Review a shop */
export default function ScreenA04Review({ id = "" }: { id?: string }) {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px" }}>
      <ReviewBoard id={id} />
    </ConsoleMain>
  );
}

export const title = "Review a shop";
