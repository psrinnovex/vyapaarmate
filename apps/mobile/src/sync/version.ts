import Constants from "expo-constants";
import { compareVersions } from "@shared/platform";
import { VARIANT } from "./config";
import { usePlatform } from "./platform";

/** This build's version (app.config.ts `version`). */
export const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

/** True once the team has said this version of this app is too old (BA07, CA10). Offline, the last answer holds. */
export function useUpdateRequired(): boolean {
  return compareVersions(APP_VERSION, usePlatform().apps[VARIANT].min) < 0;
}

/** Where the update button goes when the team set a download link; null means the app's store. */
export const useUpdateLink = (): string | null => usePlatform().apps[VARIANT].link;
