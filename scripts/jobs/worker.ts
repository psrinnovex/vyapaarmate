/**
 * A job worker for self-hosting (on Vercel the scheduler calls /api/v2/jobs/run instead):
 *   VM_DATABASE_URL=... npx tsx scripts/jobs/worker.ts
 * Wakes on new jobs (LISTEN vm_job), and every 10 seconds anyway; runs the daily clean-up at 03:30 IST.
 */
import { Client } from "pg";
import { databaseUrl } from "../../server/db";
import { pgConfig } from "../../server/db-url";
import { enqueue } from "../../server/jobs/queue";
import { runJobs } from "../../server/jobs/run";

let wake: () => void = () => undefined;

async function main() {
  const listener = new Client(pgConfig(process.env.VM_DATABASE_DIRECT_URL || databaseUrl()));
  await listener.connect();
  await listener.query("LISTEN vm_job");
  listener.on("notification", () => wake());
  let lastCleanUp = "";
  for (;;) {
    const ist = new Date(Date.now() + 5.5 * 3600_000).toISOString();
    if (ist.slice(11, 16) >= "03:30" && lastCleanUp !== ist.slice(0, 10)) {
      lastCleanUp = ist.slice(0, 10);
      await enqueue("retention", {}, { dedupe: `retention:${lastCleanUp}` });
    }
    // Plans: reminders, AutoPay, grace periods and unfinished checkouts, each hour.
    await enqueue("billing.tick", {}, { dedupe: `billing.tick:${ist.slice(0, 13)}` });
    const ran = await runJobs({ deadlineMs: 50_000 }).catch((error) => {
      console.error("[worker]", error);
      return 0;
    });
    if (!ran) await new Promise<void>((resolve) => ((wake = resolve), setTimeout(resolve, 10_000)));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
