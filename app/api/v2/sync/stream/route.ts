import { grantFor } from "@/server/auth/session";
import { live } from "@/server/live";

/**
 * Server-sent events: `head` messages say a business’s log moved, so the device pulls. Streams end
 * after about four minutes and the device reconnects, which keeps them inside hosting time limits.
 */
export const maxDuration = 300;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const grant = await grantFor(request);
  const asked = (url.searchParams.get("shops") ?? "").split(",").filter(Boolean).slice(0, 50);
  const all = url.searchParams.get("all") === "1" && grant.role === "admin";
  // A stream only says that a log moved; what changed is fetched by pull, which checks who may see it.
  const shops = asked;
  const encoder = new TextEncoder();
  let stop = () => undefined as void;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      send("retry: 3000\n\n");
      let unsubscribe = () => undefined as void;
      try {
        unsubscribe = await live().subscribe(all ? "*" : shops, (shopId, seq) => send(`event: head\ndata: ${JSON.stringify({ shopId, seq })}\n\n`));
      } catch {
        send("event: unavailable\ndata: {}\n\n");
        controller.close();
        return;
      }
      const beat = setInterval(() => send(": keep-alive\n\n"), 25_000);
      const end = setTimeout(() => stop(), 240_000);
      stop = () => {
        clearInterval(beat);
        clearTimeout(end);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      request.signal.addEventListener("abort", () => stop());
      send(`event: ready\ndata: ${JSON.stringify({ shops: all ? "*" : shops })}\n\n`);
    },
    cancel() {
      stop();
    }
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
