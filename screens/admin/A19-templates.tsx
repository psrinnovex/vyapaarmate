import { ConsoleMain } from "@/ui/vm";
import { TemplatesBoard } from "./parts/ops";

/** A19 WhatsApp templates */
export default function ScreenA19Templates() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <TemplatesBoard />
    </ConsoleMain>
  );
}

export const title = "WhatsApp templates";
