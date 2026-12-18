import { Stack } from "expo-router";
import { color } from "@/ui";
import { guardScreen } from "@/screens/crash";

export const unstable_settings = { initialRouteName: "index" };

/** The Orders tab: your orders (C21), and bookings (C22) over it, with the tab bar still showing. */
export default function OrdersStack() {
  return (
    <Stack
      screenLayout={guardScreen}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: color.paper },
      }}
    />
  );
}
