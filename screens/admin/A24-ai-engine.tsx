import { ConsoleMain } from "@/ui/vm";
import { AiBoard } from "./parts/ops";

/** A24 AI engine health */
export default function ScreenA24AiEngine() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <AiBoard />
    </ConsoleMain>
  );
}

export const title = "AI engine health";
