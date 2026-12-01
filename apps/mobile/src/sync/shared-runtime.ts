/**
 * Stands in for features/sync/runtime.ts (the website's) when features/sync/react.tsx is bundled
 * into the apps: metro.config.js points react.tsx's `./runtime` import here, so its SyncProvider
 * and hooks use the app's one client. Nothing else imports this file.
 */
import { appClient } from "./runtime";

export function deviceClient(_key: string) {
  return appClient();
}
