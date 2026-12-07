import { useLocalSearchParams } from "expo-router";
import { OrderScreen } from "@/screens/business/order-screen";

/** B17 Order (also where a "New order" notification tap lands). */
export default function OrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrderScreen id={String(id ?? "")} />;
}
