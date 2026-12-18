import { pool, query } from "@/server/db";
import { kickJobs } from "./kick";

/**
 * The job queue in Postgres (vm.job). Jobs are added in the same transaction as the change that
 * needs them, so none is lost; workers claim them with FOR UPDATE SKIP LOCKED, so any number of
 * workers can run side by side without doing a job twice.
 */

export interface Job {
  id: string;
  kind: string;
  shop_id: string | null;
  payload: Record<string, unknown>;
  attempts: number;
}

export const MAX_ATTEMPTS = 8;

export async function enqueue(kind: string, payload: unknown, options: { shopId?: string | null; dedupe?: string; delaySeconds?: number } = {}) {
  await query("INSERT INTO vm.job (kind, shop_id, payload, dedupe, run_after) VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5)) ON CONFLICT (dedupe) DO NOTHING", [
    kind,
    options.shopId ?? null,
    JSON.stringify(payload),
    options.dedupe ?? null,
    options.delaySeconds ?? 0
  ]);
  // Due now: run it once this request has answered (later ones are swept, see kick.ts).
  if (!options.delaySeconds) kickJobs();
}

export async function claim(limit: number): Promise<Job[]> {
  // Jobs left running by a worker that died are taken back after five minutes.
  await pool().query("UPDATE vm.job SET status = 'queued', locked_at = NULL WHERE status = 'running' AND locked_at < now() - interval '5 minutes'");
  const { rows } = await pool().query(
    `UPDATE vm.job SET status = 'running', locked_at = now(), attempts = attempts + 1
      WHERE id IN (SELECT id FROM vm.job WHERE status = 'queued' AND run_after <= now() ORDER BY run_after LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING id, kind, shop_id, payload, attempts`,
    [limit]
  );
  return rows as Job[];
}

/** Thrown by a handler whose job must wait (an offer held until 7 am): not a failure, not a try. */
export class RunLater extends Error {
  constructor(readonly at: number) {
    super("Runs later.");
  }
}

export async function later(job: Job, at: number) {
  await query("UPDATE vm.job SET status = 'queued', locked_at = NULL, attempts = GREATEST(attempts - 1, 0), run_after = to_timestamp($2 / 1000.0) WHERE id = $1", [job.id, at]);
}

export async function done(job: Job) {
  await query("UPDATE vm.job SET status = 'done', done_at = now(), locked_at = NULL, last_error = NULL WHERE id = $1", [job.id]);
}

/** Tries again later (30 s, 1 min, 2 min... up to an hour), or gives up after MAX_ATTEMPTS. */
export async function failed(job: Job, error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
  const dead = job.attempts >= MAX_ATTEMPTS;
  const wait = Math.min(3600, 30 * 2 ** (job.attempts - 1));
  await query("UPDATE vm.job SET status = $2, last_error = $3, locked_at = NULL, run_after = now() + make_interval(secs => $4) WHERE id = $1", [job.id, dead ? "dead" : "queued", message, wait]);
  return dead;
}
