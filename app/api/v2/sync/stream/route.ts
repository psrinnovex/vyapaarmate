import { openIn } from "@/features/areas";
import { platformFacts } from "@/features/platform";
import type { Change } from "@/features/sync/model";
import { cleanDevice, DEVICE_HEADER, grantFor } from "@/server/auth/session";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { live, type LiveListener } from "@/server/live";
import { limit } from "@/server/ops/limit";
import { flushDue, flushMetrics, track } from "@/server/ops/metrics";
import { forgetReach, shapeEvent, shopReach } from "@/server/sync/service";
import { PUBLIC, shapeChange } from "@/server/sync/visibility";
import { ROUNDING_KM, inIndia, roundNear, withinReach } from "@/features/geo";

/**
 * Server-sent events, the live half of sync.
 *
 * Version 2 (`v=2`, today's web and phone apps) sends each change itself as it commits: `ev` with
 * the business, its position and the event as this viewer may see it (null when nothing in it is
 * theirs, so they just move their place on). The device applies it at once and pulls only when it
 * finds a gap. `ready` carries every followed business's position, so a reconnect pulls only what
 * was missed. With `dir=1`, `dir` brings shop rows that changed (open, closed, renamed) for the
 * shops list. `resync` asks the device to catch up because the server lost its database link.
 *
 * Older apps (no `v`) get `head` messages and pull, as before.
 *
 * Streams end after about four minutes and the device reconnects, which keeps them inside hosting
 * time limits.
 */
export const maxDuration = 300;

const json = (data: unknown) => JSON.stringify(data);

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    limit(request, "sync.stream", 0.5, 12);
  } catch (error) {
    const wait = error instanceof HttpError ? Number(error.extra.retryAfter ?? 5) : 5;
    return new Response(`retry: ${wait * 1000}\n\n`, { status: 429, headers: { "Content-Type": "text/event-stream", "Retry-After": String(wait) } });
  }
  // EventSource can't send headers, so a signed-out browser names its device in the address.
  let asker = request;
  const device = cleanDevice(url.searchParams.get("device"));
  if (device && !request.headers.get(DEVICE_HEADER)) {
    const headers = new Headers(request.headers);
    headers.set(DEVICE_HEADER, device);
    asker = new Request(request.url, { headers });
  }
  const grant = await grantFor(asker);
  const v2 = url.searchParams.get("v") === "2";
  const shops = [...new Set((url.searchParams.get("shops") ?? "").split(",").filter(Boolean))].slice(0, 50);
  const all = url.searchParams.get("all") === "1" && grant.role === "admin";
  // The directory stream carries only businesses whose reach covers where the customer is, in the open areas.
  const nearParam = (url.searchParams.get("near") ?? "").split(",").map(Number);
  const near = nearParam.length === 2 && inIndia({ lat: nearParam[0], lng: nearParam[1] }) ? roundNear({ lat: nearParam[0], lng: nearParam[1] }) : null;
  const directory = v2 && url.searchParams.get("dir") === "1" && !!near;
  const tokens = (url.searchParams.get("tokens") ?? "").split(",").filter((t) => /^[a-z0-9]{6,40}$/.test(t)).slice(0, 20);
  if (tokens.length) {
    const rows = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'orders' AND data->>'publicToken' = ANY($1::text[])", [tokens]).catch(() => []);
    grant.orderIds = new Set(rows.map((r) => r.id));
  }
  const followed = new Set(shops);
  const encoder = new TextEncoder();
  let stop = () => undefined as void;
  const opened = Date.now();
  track("sync.stream.open");

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      send("retry: 3000\n\n");

      const listener: LiveListener = {
        event(shopId, seq, row) {
          if (!v2 || !row) {
            // Older apps, or the event could not be read here: the device pulls.
            if (all || followed.has(shopId)) send(`event: head\ndata: ${json({ shopId, seq })}\n\n`);
            return;
          }
          if (all || followed.has(shopId)) {
            send(`event: ev\ndata: ${json({ s: shopId, q: seq, e: shapeEvent(grant, row) })}\n\n`);
            return;
          }
          if (directory && near) {
            const changes = row.changes.filter((c) => c.table === "shops").map((c) => shapeChange(grant, shopId, c, PUBLIC)).filter((c): c is Change => c !== null);
            if (!changes.length) return;
            const moved = changes.some((c) => c.op !== "patch" || "geo" in c.patch || "reachKm" in c.patch || "status" in c.patch);
            if (moved) forgetReach(shopId);
            void shopReach(shopId).then((r) => {
              const { served } = platformFacts();
              if (withinReach(r, near, ROUNDING_KM) && openIn(served, near, ROUNDING_KM) && openIn(served, r.geo)) send(`event: dir\ndata: ${json({ s: shopId, c: changes })}\n\n`);
            });
          }
        },
        drop() {
          send(`event: resync\ndata: {}\n\n`);
          stop();
        }
      };

      let unsubscribe = () => undefined as void;
      try {
        unsubscribe = await live().subscribe({ shops: all ? "*" : shops, directory }, listener);
      } catch {
        send("event: unavailable\ndata: {}\n\n");
        closed = true;
        controller.close();
        return;
      }
      // Someone on the team who is removed, or whose role changes, stops receiving what they no longer may see.
      const recheck = async () => {
        const now = await grantFor(asker).catch(() => null);
        if (!now || (now.role === "admin" && String(now.access) === String(grant.access))) return;
        send("event: resync\ndata: {}\n\n");
        stop();
      };
      const beat = setInterval(() => {
        send(": keep-alive\n\n");
        if (grant.role === "admin") void recheck();
      }, 25_000);
      const end = setTimeout(() => stop(), 240_000);
      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(beat);
        clearTimeout(end);
        unsubscribe();
        track("sync.stream.minutes", Date.now() - opened);
        if (flushDue()) void flushMetrics();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      request.signal.addEventListener("abort", () => stop());
      // Where each followed business stands now, read after subscribing, so nothing falls between.
      let heads: Record<string, number> | undefined;
      if (v2 && !all && shops.length) {
        heads = {};
        try {
          const rows = await query<{ shop_id: string; seq: string | number }>("SELECT shop_id, seq FROM vm.shop_head WHERE shop_id = ANY($1::text[])", [shops]);
          for (const id of shops) heads[id] = 0;
          for (const row of rows) heads[row.shop_id] = Number(row.seq);
        } catch {
          heads = undefined;
        }
      }
      send(`event: ready\ndata: ${json({ shops: all ? "*" : shops, ...(heads ? { heads } : {}) })}\n\n`);
    },
    cancel() {
      stop();
    }
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
