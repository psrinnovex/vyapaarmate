import { HttpError, json, route } from "@/server/http";
import { sameToken, signedByMeta } from "@/server/notify/whatsapp";
import { receiveWhatsApp } from "@/server/notify/whatsapp-inbox";

/**
 * Meta's WhatsApp webhook (docs/whatsapp.md). GET: Meta checks the URL with our verify token
 * (WHATSAPP_WEBHOOK_VERIFY_TOKEN) when it is first connected. POST: receipts and customers' messages,
 * signed with the app secret (WHATSAPP_APP_SECRET); anything unsigned is refused.
 */
export const GET = route(async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "";
  const challenge = params.get("hub.challenge") ?? "";
  if (params.get("hub.mode") !== "subscribe" || !sameToken(params.get("hub.verify_token") ?? "", token) || !/^[\w-]{1,200}$/.test(challenge)) {
    throw new HttpError(403, "Not verified.");
  }
  return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
});

export const POST = route(async (request: Request) => {
  const secret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!secret) throw new HttpError(503, "WhatsApp is not set up on this site.");
  if (Number(request.headers.get("content-length") ?? 0) > 1024 * 1024) throw new HttpError(413, "That request is too large.");
  const raw = await request.text();
  if (!signedByMeta(raw, request.headers.get("x-hub-signature-256"), secret)) throw new HttpError(401, "Invalid signature.");
  return json({ ok: true, events: await receiveWhatsApp(raw) });
});
