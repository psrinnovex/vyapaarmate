import { claim, done, failed, type Job } from "./queue";
import { handlers, onGiveUp } from "./handlers";
import { captureServer } from "@/server/ops/issues";
import { flushDue, flushMetrics, track } from "@/server/ops/metrics";

/**
 * Runs due jobs until none are left or time is up. Called right after a change that queued work
 * (so a WhatsApp update goes out in seconds), every minute by the scheduler, and in a loop by
 * scripts/jobs/worker.ts when self-hosting.
 */
export async function runJobs({ limit = 20, deadlineMs = 25_000 } = {}) {
  const until = Date.now() + deadlineMs;
  let ran = 0;
  while (Date.now() < until) {
    const jobs = await claim(limit);
    if (!jobs.length) break;
    await Promise.all(jobs.map(runOne));
    ran += jobs.length;
  }
  if (flushDue()) await flushMetrics();
  return ran;
}

async function runOne(job: Job) {
  const handler = handlers[job.kind];
  const started = Date.now();
  try {
    if (!handler) throw new Error(`No handler for ${job.kind}.`);
    await handler(job);
    await done(job);
    track(`job.${job.kind}`, Date.now() - started);
  } catch (error) {
    track(`job.${job.kind}`, Date.now() - started, true);
    const dead = await failed(job, error);
    console.error(`[jobs] ${job.kind} #${job.id} attempt ${job.attempts}${dead ? " (gave up)" : ""}:`, error instanceof Error ? error.message : error);
    // The team sees a job once it has failed twice, and again when it gives up.
    if (dead || job.attempts === 2) captureServer(error, { source: "job", area: "jobs", kind: dead ? "gave-up" : "retrying", place: job.kind, shop: job.shop_id ?? null });
    if (dead) await onGiveUp(job).catch(() => undefined);
  }
}
