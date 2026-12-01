import { CancelSheet } from "./parts/order";

/** C15 Cancel order (a sheet over the order) */
export default function Screen({ orderKey }: { orderKey: string }) {
  return (
    <CancelSheet orderKey={orderKey} />
  );
}

export const title = "Cancel order";
