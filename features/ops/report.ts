/**
 * Reports problems from a device to the VyapaarMate team (System health): screens that crashed,
 * requests that keep failing, live updates that keep dropping, saves that took long. Shared by the
 * website and the phone apps; only how it sends and where it runs differ.
 *
 * It is careful with the server: the same problem is sent once per ten minutes with a count, at
 * most 30 problems per ten minutes leave a device, and they go together every 15 seconds.
 */

export interface DeviceIssue {
  kind: "error" | "network" | "sync" | "slow" | "deploy";
  message: string;
  detail?: string;
  /** The page or screen, or the API path. */
  place?: string;
}

export interface ReporterOptions {
  /** "" for the website, the API origin for the phone apps. */
  base: string;
  app: "web" | "app";
  device: () => string;
  token?: () => string | null;
  version: string;
  /** customer, business, admin, join or site, from the current page. */
  area: () => string;
  place: () => string;
  agent?: string;
  fetch?: typeof fetch;
  /** Sends what is left when the page goes away (navigator.sendBeacon on the web). */
  beacon?: (url: string, body: string) => boolean;
}

interface Queued extends DeviceIssue {
  count: number;
  area: string;
  at: number;
}

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 30;
const FLUSH_MS = 15_000;

/**
 * Messages that are noise, not problems: browser quirks and extensions. A page-change animation the
 * browser cut short (the page resized or was hidden) still changes the page; newer Chrome adds a
 * reason to that message, so React no longer recognises it and reports it.
 */
const IGNORE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /AbortError|The user aborted a request|signal is aborted/i,
  /Transition was aborted because of invalid state|Skipping view transition|View transition was skipped/i
];

export function createReporter(options: ReporterOptions) {
  const queue = new Map<string, Queued>();
  const seen = new Map<string, number>();
  const recent: (DeviceIssue & { at: number })[] = [];
  const samples: Record<string, number[]> = {};
  let windowStart = Date.now();
  let sentInWindow = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, FLUSH_MS);
  };

  function capture(issue: DeviceIssue) {
    const text = `${issue.message} ${issue.detail ?? ""}`;
    if (!issue.message || IGNORE.some((pattern) => pattern.test(text))) return;
    const place = issue.place ?? options.place();
    const key = `${issue.kind}|${issue.message.slice(0, 160)}|${place}`;
    const now = Date.now();
    recent.push({ ...issue, place, at: now });
    if (recent.length > 20) recent.shift();
    const queued = queue.get(key);
    if (queued) {
      queued.count += 1;
      return;
    }
    if (now - (seen.get(key) ?? 0) < WINDOW_MS) return;
    if (now - windowStart > WINDOW_MS) {
      windowStart = now;
      sentInWindow = 0;
    }
    if (sentInWindow >= MAX_PER_WINDOW) return;
    sentInWindow += 1;
    seen.set(key, now);
    if (seen.size > 500) seen.clear();
    queue.set(key, { ...issue, place, count: 1, area: options.area(), at: now });
    schedule();
  }

  function error(err: unknown, place?: string) {
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err ?? "Unknown error"));
    const deploy = /Loading chunk|ChunkLoadError|dynamically imported module|Importing a module script failed/i.test(e.message);
    capture({ kind: deploy ? "deploy" : "error", message: `${e.name && e.name !== "Error" ? `${e.name}: ` : ""}${e.message}`, detail: (e.stack ?? "").slice(0, 4_000), place });
  }

  /** A timing worth watching (how long a save took to be confirmed); a slow one is also an issue. */
  function sample(name: string, ms: number) {
    const list = (samples[name] ??= []);
    list.push(Math.round(ms));
    if (list.length > 30) list.shift();
    if (name === "client.confirm" && ms > 8_000) capture({ kind: "slow", message: "A change took more than 8 seconds to be confirmed" });
    schedule();
  }

  function payload() {
    const items = [...queue.values()].map(({ kind, message, detail, place, count, area }) => ({ kind, message, detail, place, count, area }));
    queue.clear();
    const metrics = Object.fromEntries(Object.entries(samples).map(([name, list]) => [name, list.splice(0)]));
    return { app: options.app, version: options.version, agent: options.agent ?? "", device: options.device(), items, metrics };
  }

  /** Sends what is queued; true when it reached the server (or there was nothing to send). */
  async function flush(leaving = false): Promise<boolean> {
    const body = payload();
    if (!body.items.length && !Object.values(body.metrics).some((list) => list.length)) return true;
    const url = `${options.base}/api/v2/ops/report`;
    const text = JSON.stringify(body);
    try {
      if (leaving && options.beacon?.(url, text)) return true;
      const headers: Record<string, string> = { "Content-Type": "application/json", "x-vm-device": options.device() };
      const token = options.token?.();
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await (options.fetch ?? fetch)(url, { method: "POST", headers, body: text, credentials: "include", keepalive: true });
      return response.ok;
    } catch {
      // Reporting never makes things worse: if it can't send, it lets go.
      return false;
    }
  }

  /** The last problems on this device, for a support request. */
  function recentIssues() {
    return recent.slice(-8).map((i) => ({ kind: i.kind, message: i.message, place: i.place, at: i.at }));
  }

  return { capture, error, sample, flush, recentIssues };
}

export type Reporter = ReturnType<typeof createReporter>;
