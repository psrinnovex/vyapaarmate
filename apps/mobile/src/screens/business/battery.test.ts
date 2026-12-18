import { Linking } from "react-native";
import * as Battery from "expo-battery";
import * as IntentLauncher from "expo-intent-launcher";
import { askBatteryFree, batteryState } from "./battery";

jest.mock("expo-battery", () => ({ isBatteryOptimizationEnabledAsync: jest.fn() }));
jest.mock("expo-intent-launcher", () => ({
  startActivityAsync: jest.fn(),
  ActivityAction: {
    REQUEST_IGNORE_BATTERY_OPTIMIZATIONS: "android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
    APPLICATION_DETAILS_SETTINGS: "android.settings.APPLICATION_DETAILS_SETTINGS",
  },
}));

const sleeps = Battery.isBatteryOptimizationEnabledAsync as jest.Mock;
const start = IntentLauncher.startActivityAsync as jest.Mock;
const PKG = "com.pshrinnovex.vyapaarmate.business";

beforeEach(() => {
  sleeps.mockReset();
  start.mockReset();
  start.mockResolvedValue({ resultCode: 0 });
});

describe("batteryState", () => {
  it("is unknown away from Android", async () => {
    expect(await batteryState("ios")).toBe("unknown");
    expect(await batteryState("web")).toBe("unknown");
    expect(sleeps).not.toHaveBeenCalled();
  });

  it("reads Android's own answer for this app", async () => {
    sleeps.mockResolvedValueOnce(true);
    expect(await batteryState("android")).toBe("limited");
    sleeps.mockResolvedValueOnce(false);
    expect(await batteryState("android")).toBe("free");
  });

  it("is unknown when the phone can't say", async () => {
    sleeps.mockRejectedValueOnce(new Error("no power service"));
    expect(await batteryState("android")).toBe("unknown");
  });
});

describe("askBatteryFree", () => {
  it("asks Android for this app alone, then reads the answer", async () => {
    sleeps.mockResolvedValueOnce(false);
    expect(await askBatteryFree(PKG, "android")).toEqual({ state: "free", settings: false });
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith("android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", { data: `package:${PKG}` });
  });

  it("reports a No as still limited", async () => {
    sleeps.mockResolvedValueOnce(true);
    expect(await askBatteryFree(PKG, "android")).toEqual({ state: "limited", settings: false });
  });

  it("opens this app's settings page when the phone has no such question", async () => {
    start.mockRejectedValueOnce(new Error("No Activity found to handle Intent"));
    sleeps.mockResolvedValueOnce(true);
    expect(await askBatteryFree(PKG, "android")).toEqual({ state: "limited", settings: true });
    expect(start).toHaveBeenLastCalledWith("android.settings.APPLICATION_DETAILS_SETTINGS", { data: `package:${PKG}` });
  });

  it("falls back to the general settings link without a package name", async () => {
    const open = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    sleeps.mockResolvedValueOnce(true);
    expect(await askBatteryFree(null, "android")).toEqual({ state: "limited", settings: true });
    expect(start).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalled();
    open.mockRestore();
  });

  it("does nothing away from Android", async () => {
    expect(await askBatteryFree(PKG, "ios")).toEqual({ state: "unknown", settings: false });
    expect(start).not.toHaveBeenCalled();
  });
});
