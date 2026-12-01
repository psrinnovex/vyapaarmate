import { NextResponse } from "next/server";
import type { z, ZodTypeAny } from "zod";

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

/** Wraps a route so thrown HttpErrors become JSON answers and anything else a logged 500. */
export function route<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message, ...error.extra }, { status: error.status });
      console.error("[api/v2]", error);
      return json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
    }
  };
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}
