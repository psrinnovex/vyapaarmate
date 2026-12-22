import { useEffect } from "react";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FONTS, Toaster, color } from "@/ui";
import { SyncRoot, VARIANT, registerPushToken, useAccount, useNotificationTaps, usePlatformUpdates } from "@/sync";
import { Splash } from "@/screens/splash";
import { markAppStarted, setScreen } from "@/sync/report";
import { CrashScreen } from "@/screens/crash";

void SplashScreen.preventAutoHideAsync();

/** A failure anywhere below (fonts, the sync device, either app) shows CrashScreen instead of closing the app. */
export const ErrorBoundary = CrashScreen;
SplashScreen.setOptions({ duration: 200, fade: true });

/**
 * The root: fonts (the native splash stays up until they load), gestures, the keyboard, safe
 * areas, the sync device (its splash shows until it starts), toasts, and one stack per app.
 */
export default function RootLayout() {
  const [loaded, error] = useFonts(FONTS);
  const ready = loaded || Boolean(error);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.paper }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <SyncRoot fallback={<Splash />}>
            <Navigation />
          </SyncRoot>
          <Toaster />
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { loaded, account } = useAccount();
  const path = usePathname();
  useNotificationTaps(loaded);
  usePlatformUpdates();
  // Problems the app reports say which screen they happened on.
  useEffect(() => setScreen(path), [path]);
  // A screen is up: a failed tap or timer from now on keeps the app open (sync/crash-guard.ts).
  useEffect(markAppStarted, []);
  useEffect(() => {
    if (account) void registerPushToken();
  }, [account]);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
      <Stack.Screen name="index" options={{ animation: "fade" }} />
      {/* Each store app only reaches its own screens. */}
      <Stack.Protected guard={VARIANT === "customer"}>
        <Stack.Screen name="(customer)" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={VARIANT === "business"}>
        <Stack.Screen name="(business)" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}
