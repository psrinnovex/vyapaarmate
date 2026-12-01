import { Stack } from "expo-router";
import { color } from "@/ui";

/** The business app (VyapaarMate Business): sign-in, then the tabs and every screen pushed over them. */
export default function BusinessLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }} />;
}
