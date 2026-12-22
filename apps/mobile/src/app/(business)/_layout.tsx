import { useEffect } from "react";
import { router, Stack } from "expo-router";
import { color } from "@/ui";
import { useUpdateRequired } from "@/sync";
import { routes } from "@/routes";
import { BusinessLive } from "@/screens/business/live-alerts";
import { LaunchGate } from "@/screens/opening";
import { UnderNotices } from "@/screens/notice-bar";
import { CrashScreen, guardScreen } from "@/screens/crash";

/** Each screen has its own boundary (guardScreen); this one catches a failure in the layout itself. */
export const ErrorBoundary = CrashScreen;

/**
 * The business app (VyapaarMate Business): sign-in, then the tabs and every screen pushed over them.
 * BusinessLive rings new orders over every screen and runs the soundbox. A version the server no
 * longer takes orders from opens BA07 once per launch. Cancel (B18) is a sheet over the order. Until
 * VyapaarMate opens to everyone, LaunchGate covers it all with BA10.
 */
export default function BusinessLayout() {
  const updateRequired = useUpdateRequired();
  useEffect(() => {
    if (updateRequired) router.push(routes.business.update);
  }, [updateRequired]);
  return (
    <LaunchGate>
      <UnderNotices>
        <Stack screenLayout={guardScreen} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
          <Stack.Screen name="order/[id]/cancel" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } }} />
        </Stack>
      </UnderNotices>
      <BusinessLive />
    </LaunchGate>
  );
}
