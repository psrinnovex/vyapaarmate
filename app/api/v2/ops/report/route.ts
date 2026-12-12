import { z } from "zod";
import { cleanDevice, DEVICE_HEADER, grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { recordIssues } from "@/server/ops/issues";
import { limit } from "@/server/ops/limit";
import { track } from "@/server/ops/metrics";

const text = (max: number) => z.string().max(max * 4).transform((s) => s.slice(0, max));

const report = z.object({
  app: z.enum(["web", "app"]),
  version: text(40).default(""),
  agent: text(200).default(""),
  device: text(40).optional(),
  items: z
    .array(
      z.object({
        kind: z.enum(["error", "network", "sync", "slow", "deploy"]),
        message: text(300),
        detail: text(4_000).optional(),
        place: text(200).optional(),
        area: text(20).optional(),
        count: z.number().int().min(1).max(1_000).default(1)
      })
    )
    .max(30)
    .default([]),
  metrics: z.record(z.string().max(40), z.array(z.number().min(0).max(600_000)).max(30)).default({})
});

/**
 * Problems a device ran into, for System health. Signed in or not; who it was comes from the
 * session, never from the report. A device sends at most a few of these a minute.
 */
export const POST = route(async (request: Request) => {
  limit(request, "ops.report", 0.2, 6);
  const input = await body(request, report, 64 * 1024);
  const grant = await grantFor(request);
  const device = cleanDevice(request.headers.get(DEVICE_HEADER)) ?? cleanDevice(input.device) ?? grant.device;
  try {
    await recordIssues(
      input.items.map((item) => ({
        source: input.app,
        area: item.area || (grant.role === "admin" ? "admin" : grant.shopId ? "business" : "customer"),
        kind: item.kind,
        message: item.message,
        detail: item.detail,
        place: item.place,
        version: input.version,
        agent: input.agent,
        count: item.count,
        account: grant.accountId,
        shop: grant.shopId,
        device
      }))
    );
  } catch {
    track("ops.report.unsaved", 0, true);
  }
  // Only known timings are kept, so a device cannot invent new metric names.
  for (const ms of input.metrics["client.confirm"] ?? []) track(`client.confirm.${input.app}`, ms);
  return json({ ok: true });
});
