import { Stack } from "expo-router";
import { color } from "@/ui";

/** The customer app (VyapaarMate): tabs, then every screen pushed over them. */
export default function CustomerLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }} />;
}
