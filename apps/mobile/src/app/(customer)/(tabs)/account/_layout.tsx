import { Stack } from "expo-router";
import { color } from "@/ui";
import { guardScreen } from "@/screens/crash";

export const unstable_settings = { initialRouteName: "index" };

/** The Account tab: account (C24), and saved shops (C23) over it, with the tab bar still showing. */
export default function AccountStack() {
  return <Stack screenLayout={guardScreen} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }} />;
}
