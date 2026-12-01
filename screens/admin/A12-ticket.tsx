import { ConsoleMain } from "@/ui/vm";
import { TicketPage } from "./parts/support";

/** A12 Ticket */
export default function ScreenA12Ticket({ id = "T-2291" }: { id?: string }) {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <TicketPage id={id} />
    </ConsoleMain>
  );
}

export const title = "Ticket";
