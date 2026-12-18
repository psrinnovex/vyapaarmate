/**
 * Work a request queues starts as soon as the request has answered, not at the daily run.
 *   node --import tsx --test server/jobs/kick.test.ts
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { kickJobs, sweepDueJobs } from "./kick";

describe("starting queued work", () => {
  test("a kick schedules one run after the answer", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    let ran = 0;
    kickJobs({ schedule: (task) => void tasks.push(task), run: async () => void (ran += 1) });
    assert.equal(tasks.length, 1);
    assert.equal(ran, 0, "nothing runs before the answer is sent");
    await tasks[0]();
    assert.equal(ran, 1);
  });

  test("outside a request a kick does nothing and never throws", () => {
    assert.doesNotThrow(() =>
      kickJobs({
        schedule: () => {
          throw new Error("`after` was called outside a request scope");
        },
      })
    );
  });

  test("a failed run is logged, not thrown into the request", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const errors: unknown[] = [];
    const log = console.error;
    console.error = (...args: unknown[]) => void errors.push(args);
    try {
      kickJobs({ schedule: (task) => void tasks.push(task), run: async () => Promise.reject(new Error("database away")) });
      await tasks[0]();
    } finally {
      console.error = log;
    }
    assert.equal(errors.length, 1);
  });

  test("jobs that came due are swept at most once a minute", () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const schedule = (task: () => Promise<unknown>) => void tasks.push(task);
    const start = 1_000_000_000;
    assert.equal(sweepDueJobs(start, { schedule }), true);
    assert.equal(sweepDueJobs(start + 30_000, { schedule }), false);
    assert.equal(sweepDueJobs(start + 61_000, { schedule }), true);
    assert.equal(tasks.length, 2);
  });
});
