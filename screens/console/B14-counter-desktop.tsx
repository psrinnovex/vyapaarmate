import { ConsoleMain } from "@/ui/vm";
import { OwnerSync } from "./parts/live";
import { Counter } from "./parts/counter";

/** B14 Counter: the desktop board from 900px, the phone board below it (one page, one DOM). */
export default function ScreenB14Counter() {
  return (
    <ConsoleMain>
      <OwnerSync>
        <Counter />
      </OwnerSync>
    </ConsoleMain>
  );
}

export const title = "Counter";
