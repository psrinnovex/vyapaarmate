import { timingSafeEqual } from "node:crypto";
import { enqueue } from "@/server/jobs/queue";
import { runJobs } from "@/server/jobs/run";
import { machineReady } from "@/server/i18n/translate";
import { json } from "@/server/http";

/**
 * The scheduler (Vercel Cron) runs due jobs here, as a backstop for retries; it also queues the
 * daily clean-up (the 04:00 IST run, 22:30 UTC in vercel.json), the plan check (billing.tick) and
 * the day's translations (i18n.fill).
 * Requires Authorization: Bearer $CRON_SECRET.
 */
export const maxDuration = 60;

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), expected);
}

export async function GET(request: Request) {
  if (!authorised(request)) return json({ error: "Not allowed." }, { status: 401 });
  const ist = new Date(Date.now() + 5.5 * 3600_000).toISOString();
  if (ist.slice(11, 13) === "04") await enqueue("retention", {}, { dedupe: `retention:${ist.slice(0, 10)}` });
  // Plans: reminders, AutoPay, grace periods and unfinished checkouts (once an hour at most).
  await enqueue("billing.tick", {}, { dedupe: `billing.tick:${ist.slice(0, 13)}` });
  // Screens in every language: phrases still missing are translated once a day, when a service is set up.
  if (machineReady()) await enqueue("i18n.fill", {}, { dedupe: `i18n.fill:${ist.slice(0, 10)}` });
  return json({ ran: await runJobs({ deadlineMs: 50_000 }) });
}
