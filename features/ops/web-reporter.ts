import { browserDevice } from "../sync/device";
import { createReporter, type Reporter } from "./report";
import { demoDocument } from "../sync/demo-scope";

/** Which side of VyapaarMate a page belongs to, for grouping problems. */
export function areaOf(path: string) {
  if (path.startsWith("/console")) return "business";
  if (path.startsWith("/admin")) return "admin";
  if (path.startsWith("/join")) return "join";
  if (/^\/(s|o|b|me|cart|checkout|shops|booking|signin|signup|offline|reset-password)(\/|$)/.test(path)) return "customer";
  return "site";
}

let instance: Reporter | null = null;

/** The website's reporter (null on the server, and on demo pages, which send nothing to VyapaarMate). */
export function webReporter(): Reporter | null {
  if (typeof window === "undefined" || demoDocument) return null;
  instance ??= createReporter({
    base: "",
    app: "web",
    device: browserDevice,
    version: (process.env.NEXT_PUBLIC_RELEASE_COMMIT ?? "local").slice(0, 12),
    area: () => areaOf(window.location.pathname),
    place: () => window.location.pathname,
    agent: navigator.userAgent.slice(0, 200),
    beacon: (url, body) => (typeof navigator.sendBeacon === "function" ? navigator.sendBeacon(url, new Blob([body], { type: "application/json" })) : false)
  });
  return instance;
}
