import { Linking, Platform } from "react-native";
import Constants from "expo-constants";
import * as Battery from "expo-battery";
import * as IntentLauncher from "expo-intent-launcher";

/**
 * Whether Android may put the Business app to sleep, so a new order's ring comes late. "free"
 * means the phone lets it run; "limited" means battery saving can pause it; "unknown" is any other
 * phone, or an Android phone that couldn't say.
 */
export type BatteryState = "free" | "limited" | "unknown";

const PACKAGE = Constants.expoConfig?.android?.package;

export async function batteryState(os: string = Platform.OS): Promise<BatteryState> {
  if (os !== "android") return "unknown";
  try {
    return (await Battery.isBatteryOptimizationEnabledAsync()) ? "limited" : "free";
  } catch {
    return "unknown";
  }
}

/**
 * Asks Android, for this app alone, to let it keep running (the system's Allow or Deny question,
 * which needs REQUEST_IGNORE_BATTERY_OPTIMIZATIONS in the manifest). A phone without that question
 * gets this app's own settings page instead, where Battery has the choice. Returns how it stands
 * afterwards, and whether the settings page was opened.
 */
export async function askBatteryFree(pkg: string | null = PACKAGE ?? null, os: string = Platform.OS): Promise<{ state: BatteryState; settings: boolean }> {
  if (os !== "android") return { state: "unknown", settings: false };
  if (pkg) {
    try {
      await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, { data: `package:${pkg}` });
      return { state: await batteryState(os), settings: false };
    } catch {
      // Some phones don't offer the question: open the app's page below.
    }
  }
  try {
    if (!pkg) throw new Error("no package name");
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, { data: `package:${pkg}` });
  } catch {
    await Linking.openSettings().catch(() => undefined);
  }
  return { state: await batteryState(os), settings: true };
}
