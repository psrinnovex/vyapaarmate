import { claim, done, failed, type Job } from "./queue";
import { handlers, onGiveUp } from "./handlers";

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
  return ran;
}

async function runOne(job: Job) {
  const handler = handlers[job.kind];
  try {
    if (!handler) throw new Error(`No handler for ${job.kind}.`);
    await handler(job);
    await done(job);
  } catch (error) {
    const dead = await failed(job, error);
    console.error(`[jobs] ${job.kind} #${job.id} attempt ${job.attempts}${dead ? " (gave up)" : ""}:`, error instanceof Error ? error.message : error);
    if (dead) await onGiveUp(job).catch(() => undefined);
  }
}
