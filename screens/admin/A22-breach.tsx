import { ConsoleMain } from "@/ui/vm";
import { BreachBoard } from "./parts/ops";

/** A22 Breach response */
export default function ScreenA22Breach() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <BreachBoard />
    </ConsoleMain>
  );
}

export const title = "Breach response";
