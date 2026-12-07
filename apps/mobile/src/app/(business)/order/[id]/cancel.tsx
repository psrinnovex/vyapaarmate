import { useLocalSearchParams } from "expo-router";
import { CancelOrder } from "@/screens/business/order-screen";

/** B18 Cancel and refund: a sheet over the order (a transparent route, see the business layout). */
export default function CancelOrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CancelOrder id={String(id ?? "")} />;
}
