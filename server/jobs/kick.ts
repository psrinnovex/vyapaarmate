import { after } from "next/server";

/**
 * Starts the job runner once the current request has answered, so work a request queued (a staff
 * invite email, an owner notice, a payment check) goes out in seconds instead of at the daily run.
 * Any number of runners can work side by side (claim uses SKIP LOCKED), so each request kicks its
 * own. Outside a request (the daily run, the self-hosted worker, tests) it does nothing: those run
 * jobs themselves.
 */

interface KickOptions {
  /** next/server's after; tests pass their own. */
  schedule?: (task: () => Promise<unknown>) => void;
  run?: () => Promise<unknown>;
}

async function runQueued() {
  const { runJobs } = await import("./run");
  return runJobs({ deadlineMs: 20_000 });
}

export function kickJobs({ schedule = after, run = runQueued }: KickOptions = {}) {
  try {
    schedule(() => run().catch((error: unknown) => console.error("[jobs]", error instanceof Error ? error.message : error)));
  } catch {
    // Not inside a request.
  }
}

let lastSweep = 0;

/**
 * Jobs that wait before running (a payment check after checkout closes, a refund check) come due
 * between daily runs. The apps' and console's regular loads sweep them, at most once a minute per
 * server. True when this call swept.
 */
export function sweepDueJobs(now = Date.now(), options: KickOptions = {}) {
  if (now - lastSweep < 60_000) return false;
  lastSweep = now;
  kickJobs(options);
  return true;
}
