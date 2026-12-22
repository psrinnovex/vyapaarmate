import { after, NextResponse } from "next/server";
import type { z, ZodTypeAny } from "zod";
import { captureServer } from "@/server/ops/issues";
import { flushDue, flushMetrics, routeName, track } from "@/server/ops/metrics";
import { openApi } from "@/features/launch";
import { requireEntry } from "@/server/launch";
import { loadPlatform } from "@/server/platform";

/** Small helpers shared by the v2 API routes. */

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

export function json(body: unknown, init: ResponseInit = {}) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store", ...(init.headers ?? {}) } });
}

/** Reads a JSON body of at most `limit` bytes and checks it against a schema. */
export async function body<S extends ZodTypeAny>(request: Request, schema: S, limit = 256 * 1024): Promise<z.output<S>> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > limit) throw new HttpError(413, "That request is too large.");
  const text = await request.text();
  if (text.length > limit) throw new HttpError(413, "That request is too large.");
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "That request could not be read.");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "That request could not be read.");
  return parsed.data;
}

/** Writes the counted metrics after the answer has gone, about twice a minute per instance. */
function flushLater() {
  if (!flushDue()) return;
  try {
    after(() => flushMetrics());
  } catch {
    void flushMetrics();
  }
}

/**
 * Wraps a route so thrown HttpErrors become JSON answers and anything else a logged 500. Every
 * request is counted (vm.metric), and a 500 is recorded as an issue the team sees in System health.
 * The team's settings (company, prices, payment keys, pauses) are loaded first, and before launch only
 * the team and the people it invited get past the public parts (features/launch.ts).
 */
export function route<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const started = Date.now();
    const request = args[0] instanceof Request ? args[0] : null;
    const name = request ? routeName(request.method, new URL(request.url).pathname) : "api.unknown";
    try {
      await loadPlatform();
      if (request && !openApi(new URL(request.url).pathname)) await requireEntry(request);
      const response = await handler(...args);
      track(name, Date.now() - started, response.status >= 500);
      return response;
    } catch (error) {
      if (error instanceof HttpError) {
        track(name, Date.now() - started, error.status >= 500);
        const headers: Record<string, string> = {};
        if (typeof error.extra.retryAfter === "number") headers["Retry-After"] = String(error.extra.retryAfter);
        return json({ error: error.message, ...error.extra }, { status: error.status, headers });
      }
      track(name, Date.now() - started, true);
      console.error("[api/v2]", error);
      captureServer(error, { place: request ? `${request.method} ${new URL(request.url).pathname}` : name, device: request?.headers.get("x-vm-device") ?? null });
      return json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
    } finally {
      flushLater();
    }
  };
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}
