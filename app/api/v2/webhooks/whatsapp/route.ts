import { HttpError, json, route } from "@/server/http";
import { sameToken, signedByMeta } from "@/server/notify/whatsapp";
import { receiveWhatsApp } from "@/server/notify/whatsapp-inbox";
import { whatsAppWebhookKeys } from "@/server/notify/whatsapp-settings";
import { loadPlatform } from "@/server/platform";

/** Meta's calls are at most 3 MB. */
const MOST = 4 * 1024 * 1024;

/**
 * Meta's WhatsApp webhook (docs/whatsapp.md). GET: Meta checks the URL with our verify token when it
 * is first connected. POST: receipts, customers' messages and notices about our account, signed with
 * the app secret; anything unsigned is refused. Both keys are the ones saved in Settings, else the
 * environment's.
 */
export const GET = route(async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const given = params.get("hub.verify_token") ?? "";
  const challenge = params.get("hub.challenge") ?? "";
  if (params.get("hub.mode") !== "subscribe" || !given || !/^[\w-]{1,200}$/.test(challenge)) throw new HttpError(403, "Not verified.");
  // Meta calls while an Admin is still connecting, so this server may not have seen the new token yet.
  if (!sameToken(given, whatsAppWebhookKeys().verify)) await loadPlatform({ fresh: true });
  if (!sameToken(given, whatsAppWebhookKeys().verify)) throw new HttpError(403, "Not verified.");
  return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
});

export const POST = route(async (request: Request) => {
  const { secret } = whatsAppWebhookKeys();
  if (!secret) throw new HttpError(503, "WhatsApp is not set up on this site.");
  if (Number(request.headers.get("content-length") ?? 0) > MOST) throw new HttpError(413, "That request is too large.");
  const raw = await request.text();
  if (!signedByMeta(raw, request.headers.get("x-hub-signature-256"), secret)) throw new HttpError(401, "Invalid signature.");
  return json({ ok: true, events: await receiveWhatsApp(raw) });
});
