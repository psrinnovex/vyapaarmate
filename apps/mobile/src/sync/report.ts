import { Platform } from "react-native";
import { createReporter, type DeviceIssue, type Reporter } from "@shared/ops/report";
import { API_URL, SYNC_MODE, VARIANT } from "./config";
import { crashIssues, guardErrors, type ErrorHandler } from "./crash-guard";
import { session } from "./storage";
import { APP_VERSION } from "./version";

/**
 * The app's problem reporter (shared with the website, features/ops/report.ts): crashes, requests
 * that keep failing and live updates that keep dropping reach the team's System health, with the
 * app's version and the screen. Nothing is sent from the demo.
 *
 * It watches from the first line of the app: errors before the reporter can start (it needs the
 * install's device id) wait in memory, and a crash Android recorded on the last run
 * (plugins/with-crash-capture.js) is sent on the next start.
 */

let device = "";
let screen = "";
let reporter: Reporter | null = null;
let started = false;
let lastTold = 0;
const early: { error: unknown; place?: string }[] = [];

/** Sends an error now (a screen that failed, a stream update that failed), or once the reporter starts. */
export function reportError(error: unknown, place?: string) {
  if (reporter) {
    reporter.error(error, place ?? screen);
    void reporter.flush();
  } else if (early.length < 10) early.push({ error, place: place ?? screen });
}

/** The first screen has drawn: from now on a failed tap or timer no longer closes the app. */
export function markAppStarted() {
  started = true;
}

type Utils = { getGlobalHandler(): ErrorHandler; setGlobalHandler(h: ErrorHandler): void };
const utils = (globalThis as { ErrorUtils?: Utils }).ErrorUtils;
if (utils) {
  utils.setGlobalHandler(
    guardErrors(utils.getGlobalHandler(), {
      started: () => started,
      report: (error) => reportError(error),
      told: () => {
        // One notice at a time, so a failing loop doesn't fill the screen.
        if (Date.now() - lastTold < 10_000) return;
        lastTold = Date.now();
        // Loaded only now: the sync layer doesn't pull the UI (and its animations) in.
        void import("@/ui/toast").then(({ toast }) => toast("That didn't work, please try again", { tone: "bad" }));
      },
    })
  );
}

/**
 * What Android saved about the last run's crash or forced close. The files are removed once the
 * team has them, so each is sent once, and kept for the next start while the phone is offline.
 */
async function savedCrashes(): Promise<{ issues: DeviceIssue[]; clear: () => void } | null> {
  if (Platform.OS !== "android") return null;
  try {
    const { File, Paths } = await import("expo-file-system");
    const files = [new File(Paths.document, "vm-crash.txt"), new File(Paths.document, "vm-exit.txt")];
    const [java, exits] = await Promise.all(files.map((file) => (file.exists ? file.text() : Promise.resolve(null))));
    const clear = () => {
      for (const file of files) {
        try {
          if (file.exists) file.delete();
        } catch {
          // Gone already.
        }
      }
    };
    return { issues: crashIssues(java, exits), clear };
  } catch {
    return null;
  }
}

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
  for (const { error, place } of early.splice(0)) reporter.error(error, place);
  void savedCrashes().then(async (saved) => {
    if (!saved || !reporter) return;
    for (const issue of saved.issues) reporter.capture({ ...issue, place: `${VARIANT} app, last run` });
    if (await reporter.flush()) saved.clear();
  });
}

/** The screen showing now (the router path), so problems say where they happened. */
export function setScreen(path: string) {
  screen = path;
}

export function appReporter(): Reporter | null {
  return reporter;
}
