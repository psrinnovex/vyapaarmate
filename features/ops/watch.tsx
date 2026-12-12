"use client";

import { useEffect } from "react";
import { webReporter } from "./web-reporter";

/**
 * Listens for what breaks in this browser (uncaught errors, failed promises) and sends it to the
 * team, together with what the sync link reported; whatever is left goes when the page is hidden.
 */
export function IssueWatch() {
  useEffect(() => {
    const reporter = webReporter();
    if (!reporter) return;
    const onError = (event: ErrorEvent) => reporter.error(event.error ?? event.message);
    const onRejection = (event: PromiseRejectionEvent) => reporter.error(event.reason);
    const onHide = () => {
      if (document.visibilityState === "hidden") void reporter.flush(true);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);
  return null;
}
