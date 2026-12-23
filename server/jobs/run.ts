import { claim, done, failed, later, RunLater, type Job } from "./queue";
import { handlers, onGiveUp } from "./handlers";
import { captureServer } from "@/server/ops/issues";
import { flushDue, flushMetrics, track } from "@/server/ops/metrics";
import { platformKnown } from "@/server/platform";

/**
 * Runs due jobs until none are left or time is up. Started once a request that queued work has
 * answered (kick.ts, so an invite email or a WhatsApp update goes out in seconds), by the apps'
 * regular loads at most once a minute for jobs that waited, by the daily run, and in a loop by
 * scripts/jobs/worker.ts when self-hosting.
 */
export async function runJobs({ limit = 20, deadlineMs = 25_000 } = {}) {
  const until = Date.now() + deadlineMs;
  let ran = 0;
  // Charges and messages go by the keys saved in Settings, which a server started by the daily run hasn't read yet.
  if (!(await platformKnown())) return ran;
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
    if (error instanceof RunLater) return later(job, error.at);
    track(`job.${job.kind}`, Date.now() - started, true);
    const dead = await failed(job, error);
    console.error(`[jobs] ${job.kind} #${job.id} attempt ${job.attempts}${dead ? " (gave up)" : ""}:`, error instanceof Error ? error.message : error);
    // The team sees a job once it has failed twice, and again when it gives up.
    if (dead || job.attempts === 2) captureServer(error, { source: "job", area: "jobs", kind: dead ? "gave-up" : "retrying", place: job.kind, shop: job.shop_id ?? null });
    if (dead) await onGiveUp(job).catch(() => undefined);
  }
}
