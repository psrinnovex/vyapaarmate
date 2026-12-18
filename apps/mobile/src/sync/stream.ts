import type { Change, SyncEvent } from "@shared/sync/model";
import type { Stream, StreamHandlers } from "@shared/sync/remote";

/**
 * The live stream for React Native: server-sent events read from an XMLHttpRequest as it arrives
 * (React Native has no EventSource). The server ends each stream after about four minutes; this
 * reconnects at once then, and with growing waits (1 s to 30 s) after errors. While it can't get a
 * stream going it asks for a pull every few seconds instead, so changes still arrive.
 */

export interface SseMessage {
  event: string;
  data: string;
}

/** Splits a growing text/event-stream into messages; keeps a partial message for the next chunk. */
export function createSseParser() {
  let buffer = "";
  let event = "";
  let data: string[] = [];
  return (chunk: string): SseMessage[] => {
    buffer += chunk;
    const out: SseMessage[] = [];
    let nl: number;
    while ((nl = buffer.search(/\r\n|\r|\n/)) >= 0) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + (buffer.startsWith("\r\n", nl) ? 2 : 1));
      if (line === "") {
        if (data.length) out.push({ event: event || "message", data: data.join("\n") });
        event = "";
        data = [];
        continue;
      }
      if (line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") event = value;
      else if (field === "data") data.push(value);
    }
    return out;
  };
}

export type { StreamHandlers };

function parsed<T>(data: string): T | null {
  try {
    return JSON.parse(data) as T;
  } catch {
    return null;
  }
}

export interface StreamOptions {
  headers?: () => Record<string, string>;
  /** Asked every `pollMs` while there is no working stream. */
  poll?: () => void;
  pollMs?: number;
  /** How long to wait for the server's "ready" before treating the stream as stuck. */
  readyMs?: number;
  /** For tests. */
  xhr?: () => XMLHttpRequest;
  /**
   * A screen that fails on one update must not stop the stream or close the app (an error in a
   * network callback is fatal in React Native): it is skipped and passed here to be reported.
   */
  onHandlerError?: (error: unknown) => void;
}

const live = new Set<{ kick(): void }>();

/** Reconnects every stream that isn't working right now (the app came back to the foreground). */
export function kickStreams() {
  for (const stream of live) stream.kick();
}

export function openXhrStream(url: string, handlers: StreamHandlers, options: StreamOptions = {}): Stream {
  const pollMs = options.pollMs ?? 5_000;
  const readyMs = options.readyMs ?? 12_000;
  let closed = false;
  let open = false;
  let failures = 0;
  let request: XMLHttpRequest | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let stall: ReturnType<typeof setTimeout> | null = null;
  let poller: ReturnType<typeof setInterval> | null = null;

  const startPolling = () => {
    if (poller || !options.poll) return;
    options.poll();
    poller = setInterval(() => options.poll?.(), pollMs);
  };
  const stopPolling = () => {
    if (poller) clearInterval(poller);
    poller = null;
  };
  const clearTimers = () => {
    if (retry) clearTimeout(retry);
    if (stall) clearTimeout(stall);
    retry = stall = null;
  };

  const schedule = (ms: number) => {
    if (closed || retry) return;
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, ms);
  };

  const fail = () => {
    if (closed) return;
    const wasOpen = open;
    open = false;
    request?.abort();
    request = null;
    failures += 1;
    if (wasOpen || failures === 1) handlers.onError();
    startPolling();
    schedule(Math.min(30_000, 1_000 * 2 ** Math.min(failures - 1, 5)));
  };

  function connect() {
    if (closed) return;
    clearTimers();
    const xhr = options.xhr ? options.xhr() : new XMLHttpRequest();
    request = xhr;
    const parse = createSseParser();
    let seen = 0;
    const read = () => {
      if (request !== xhr) return;
      const text = xhr.responseText ?? "";
      if (text.length <= seen) return;
      const chunk = text.slice(seen);
      seen = text.length;
      for (const message of parse(chunk)) {
        if (message.event === "unavailable") {
          fail();
          return;
        }
        try {
          handle(message);
        } catch (error) {
          options.onHandlerError?.(error);
        }
      }
    };
    const handle = (message: SseMessage) => {
      if (message.event === "ready") {
        open = true;
        failures = 0;
        if (stall) clearTimeout(stall);
        stall = null;
        stopPolling();
        handlers.onOpen(parsed<{ heads?: Record<string, number> }>(message.data)?.heads);
      } else if (message.event === "ev") {
        const d = parsed<{ s: string; q: number; e: SyncEvent | null }>(message.data);
        if (d) handlers.onEvent?.(d.s, d.q, d.e);
      } else if (message.event === "head") {
        const d = parsed<{ shopId: string; seq: number }>(message.data);
        if (d) handlers.onHead(d.shopId, d.seq);
      } else if (message.event === "dir") {
        const d = parsed<{ s: string; c: Change[] }>(message.data);
        if (d) handlers.onDirectory?.(d.s, d.c);
      } else if (message.event === "resync") {
        handlers.onResync?.();
      }
    };
    xhr.open("GET", url);
    xhr.setRequestHeader("Accept", "text/event-stream");
    for (const [key, value] of Object.entries(options.headers?.() ?? {})) xhr.setRequestHeader(key, value);
    xhr.onprogress = read;
    xhr.onreadystatechange = () => {
      if (xhr.readyState === 3) read();
    };
    xhr.onload = () => {
      if (request !== xhr) return;
      read();
      if (xhr.status >= 200 && xhr.status < 300) {
        // The server ends streams after a few minutes: reconnect straight away.
        open = false;
        request = null;
        schedule(300);
      } else fail();
    };
    xhr.onerror = () => request === xhr && fail();
    xhr.ontimeout = () => request === xhr && fail();
    stall = setTimeout(() => {
      stall = null;
      if (!open && request === xhr) fail();
    }, readyMs);
    xhr.send();
  }

  const handle = {
    kick() {
      if (closed || open) return;
      failures = 0;
      clearTimers();
      request?.abort();
      request = null;
      connect();
    },
  };
  live.add(handle);
  connect();

  return {
    close() {
      closed = true;
      live.delete(handle);
      clearTimers();
      stopPolling();
      const xhr = request;
      request = null;
      xhr?.abort();
    },
  };
}
