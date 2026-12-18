import type { DeviceIssue } from "@shared/ops/report";

/**
 * Keeping the app open when something goes wrong, and telling the team.
 *
 * React Native closes a release app when an error reaches its global handler as fatal: a button's
 * onPress, a timer or a network callback that throws. Once the app is running, guardErrors reports
 * the error and hands it on as not fatal, so the app stays open and the person can try again.
 * Errors while a screen draws never reach this handler: route error boundaries catch those
 * (screens/crash.tsx). An error while the app is still starting is left as it was, as an app
 * that can't start is better closed than frozen.
 */

export type ErrorHandler = (error: unknown, fatal?: boolean) => void;

export function guardErrors(
  previous: ErrorHandler,
  hooks: { started: () => boolean; report: (error: unknown, fatal: boolean) => void; told: () => void }
): ErrorHandler {
  return (error, fatal) => {
    const keepOpen = Boolean(fatal) && hooks.started();
    try {
      hooks.report(error, Boolean(fatal));
      if (keepOpen) hooks.told();
    } catch {
      // Reporting never makes things worse.
    }
    previous(error, keepOpen ? false : fatal);
  };
}

/** What the Android side saved before the app closed (plugins/with-crash-capture.js). */
interface JavaCrash {
  kind: "java";
  at: number;
  thread?: string;
  trace: string;
}

interface AppExit {
  kind: "anr" | "native" | "memory" | "crash";
  at: number;
  description?: string;
  trace?: string;
}

function parse<T>(text: string | null): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

const JS_EXCEPTION = /^com\.facebook\.react\.common\.JavascriptException:\s*/;

function headline(trace: string) {
  const first = (trace.split("\n")[0] ?? "").replace(JS_EXCEPTION, "");
  return first.split(/, js engine:|, stack:/)[0].trim().slice(0, 200) || "Unknown error";
}

const when = (at: number) => `At ${new Date(at).toISOString()}`;

/** Turns the saved files into issues for the team's System health. */
export function crashIssues(javaText: string | null, exitText: string | null): DeviceIssue[] {
  const issues: DeviceIssue[] = [];
  const java = parse<JavaCrash>(javaText);
  if (java && typeof java.trace === "string") {
    issues.push({ kind: "error", message: `Android crash: ${headline(java.trace)}`, detail: `${when(java.at)} on thread ${java.thread ?? "?"}\n${java.trace}`.slice(0, 4_000) });
  }
  const exits = parse<AppExit[]>(exitText);
  for (const exit of Array.isArray(exits) ? exits.slice(0, 5) : []) {
    const note = exit.description ? `: ${exit.description.slice(0, 160)}` : "";
    const message =
      exit.kind === "anr"
        ? `Android closed the app because it stopped answering${note}`
        : exit.kind === "native"
          ? `Android native crash${note}`
          : exit.kind === "memory"
            ? "Android closed the app while it was open, the phone ran out of memory"
            : `Android crash${note}`;
    issues.push({ kind: "error", message, detail: `${when(exit.at)}\n${exit.trace ?? ""}`.trim().slice(0, 4_000) });
  }
  return issues;
}
