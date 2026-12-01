import { ConsoleMain } from "@/ui/vm";
import { Doctors } from "./parts/reception";

/** B58 Doctors: who consults at the clinic, their fees and hours */
export default function ScreenB58Doctors() {
  return (
    <ConsoleMain>
      <Doctors />
    </ConsoleMain>
  );
}

export const title = "Doctors";
