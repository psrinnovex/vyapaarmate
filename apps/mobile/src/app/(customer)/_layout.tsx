import { useEffect } from "react";
import { Redirect, router, Stack, usePathname } from "expo-router";
import { color } from "@/ui";
import { useUpdateRequired } from "@/sync";
import { routes } from "@/routes";
import { useOfflinePage } from "@/screens/customer/offline";
import { useWelcomed } from "@/screens/customer/onboarding";
import { LaunchGate } from "@/screens/opening";
import { UnderNotices } from "@/screens/notice-bar";
import { CrashScreen, guardScreen } from "@/screens/crash";

/** Each screen has its own boundary (guardScreen); this one catches a failure in the layout itself. */
export const ErrorBoundary = CrashScreen;

/**
 * The customer app (VyapaarMate): tabs, then every screen pushed over them. The first launch
 * shows the welcome pages (CA02) once; losing the connection for a while shows CA11. Item (C02)
 * and cancel (C15) are sheets over the screen they came from. A version the server no longer takes
 * orders from opens CA10 once per launch (and checkout stays closed). Until VyapaarMate opens to
 * everyone, LaunchGate covers it all with CA13.
 */
export default function CustomerLayout() {
  const pathname = usePathname();
  const welcomed = useWelcomed();
  useOfflinePage();
  const updateRequired = useUpdateRequired();
  useEffect(() => {
    if (updateRequired) router.push(routes.customer.update);
  }, [updateRequired]);
  // Only a plain launch (Home) goes to the welcome pages; links and notification taps open what they point at.
  if (welcomed === false && (pathname === "/home" || pathname === "/")) return <Redirect href={routes.customer.welcome} />;
  return (
    <LaunchGate>
      <UnderNotices>
        <Stack screenLayout={guardScreen} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
          <Stack.Screen name="intro" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="shop/[slug]/item/[item]" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } }} />
          <Stack.Screen name="track/[key]/cancel" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } }} />
          <Stack.Screen name="offline" options={{ animation: "fade", gestureEnabled: true }} />
        </Stack>
      </UnderNotices>
    </LaunchGate>
  );
}
