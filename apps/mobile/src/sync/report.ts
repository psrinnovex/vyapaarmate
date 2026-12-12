import { Platform } from "react-native";
import { createReporter, type Reporter } from "@shared/ops/report";
import { API_URL, SYNC_MODE, VARIANT } from "./config";
import { session } from "./storage";
import { APP_VERSION } from "./version";

/**
 * The app's problem reporter (shared with the website, features/ops/report.ts): crashes, requests
 * that keep failing and live updates that keep dropping reach the team's System health, with the
 * app's version and the screen. Nothing is sent from the demo.
 */

let device = "";
let screen = "";
let reporter: Reporter | null = null;

/** Called once the install's device id is known. */
export function startReporter(deviceId: string) {
  device = deviceId;
  if (SYNC_MODE !== "remote" || reporter) return;
  reporter = createReporter({
    base: API_URL,
    app: "app",
    device: () => device,
    token: () => session.token,
    version: APP_VERSION,
    area: () => VARIANT,
    place: () => screen || `${VARIANT} app`,
    agent: `${VARIANT} app ${APP_VERSION}, ${Platform.OS} ${String(Platform.Version)}`,
    fetch: (input, init) => fetch(input, { ...init, credentials: "omit" })
  });
  // Crashes that reach the top: report, then let React Native show or handle them as before.
  const utils = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (utils) {
    const previous = utils.getGlobalHandler();
    utils.setGlobalHandler((error, fatal) => {
      reporter?.error(error, screen);
      if (fatal) void reporter?.flush();
      previous(error, fatal);
    });
  }
}

/** The screen showing now (the router path), so problems say where they happened. */
export function setScreen(path: string) {
  screen = path;
}

export function appReporter(): Reporter | null {
  return reporter;
}
