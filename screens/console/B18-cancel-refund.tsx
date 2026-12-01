import { OwnerSync } from "./parts/live";
import { CancelSheet } from "./parts/orders";

/** B18 Cancel and refund: a sheet over the order */
export default function ScreenB18CancelRefund() {
  return (
    <OwnerSync>
      <CancelSheet />
    </OwnerSync>
  );
}

export const title = "Cancel order";
