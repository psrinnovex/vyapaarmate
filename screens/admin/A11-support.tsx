import { ConsoleMain } from "@/ui/vm";
import { SupportInbox } from "./parts/support";

/** A11 Support inbox */
export default function ScreenA11Support() {
  return (
    <ConsoleMain admin style={{ display: "flex", flexWrap: "wrap", padding: 0 }}>
      <SupportInbox />
    </ConsoleMain>
  );
}

export const title = "Support inbox";
