import { useEffect, useState } from "react";
import Constants from "expo-constants";
import { API_URL, SYNC_MODE } from "./config";
import { appFetch } from "./runtime";

/** This build's version (app.config.ts `version`). */
export const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

/** -1, 0 or 1 for two "1.2.3" versions; missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

let checked: Promise<boolean> | null = null;

/** Asks the server once per launch whether this version may still place orders. Offline means yes. */
export function updateRequired(): Promise<boolean> {
  if (SYNC_MODE === "demo") return Promise.resolve(false);
  checked ??= appFetch(`${API_URL}/api/v2/app/version`)
    .then((res) => (res.ok ? (res.json() as Promise<{ min?: string }>) : {}))
    .then((body: { min?: string }) => (body.min ? compareVersions(APP_VERSION, body.min) < 0 : false))
    .catch(() => {
      checked = null; // try again next time
      return false;
    });
  return checked;
}

/** True once the server has said this version is too old to order (CA10). */
export function useUpdateRequired(): boolean {
  const [required, setRequired] = useState(false);
  useEffect(() => {
    let live = true;
    void updateRequired().then((value) => live && setRequired(value));
    return () => {
      live = false;
    };
  }, []);
  return required;
}
