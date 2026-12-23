/**
 * Meta's Graph API, for everything WhatsApp: sending (./senders) and the set-up from Settings
 * (./whatsapp-setup). Errors carry Meta's own code and never the token or the address asked.
 */

export const GRAPH = "https://graph.facebook.com/v27.0";

/** Meta answered with an error. `code` is Meta's (docs/whatsapp.md), 0 when it gave none. */
export class WhatsAppError extends Error {
  constructor(
    readonly code: number,
    message: string,
    /** Meta's sentence for people, when it sent one. */
    readonly said: string | null = null
  ) {
    super(message);
  }
}

/** An error that waiting won't change: the message shows as not sent straight away. */
export class WhatsAppRefused extends WhatsAppError {}

/**
 * Errors worth trying again (rate limits, Meta being down or in maintenance). Any other refusal (a
 * number not on WhatsApp, a template not approved yet, the customer having turned off offers) will
 * not change by waiting.
 */
const TRY_AGAIN = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 131057, 133004]);

/**
 * Errors about our own account and not the customer: the token, a permission, the payment method, a
 * restriction, a template or the number. Worth asking Meta at once how the account stands.
 */
const OURS = new Set([3, 10, 190, 200, 368, 131005, 131031, 131042, 131045, 132001, 132015, 132016, 133010]);
export const aboutOurAccount = (error: unknown) => error instanceof WhatsAppError && OURS.has(error.code);

/** Reads Meta's error body. */
export function graphError(status: number, body: string): WhatsAppError {
  let error: { code?: unknown; message?: unknown; error_user_msg?: unknown } = {};
  try {
    error = (JSON.parse(body) as { error?: typeof error }).error ?? {};
  } catch {
    // Not Meta's own answer (a gateway's page): only the status is known.
  }
  const code = Number(error.code);
  const known = Number.isFinite(code);
  const message = String(error.message ?? "").slice(0, 200);
  const said = typeof error.error_user_msg === "string" && error.error_user_msg.trim() ? error.error_user_msg.trim().slice(0, 300) : null;
  if (known && (status === 400 || status === 404) && !TRY_AGAIN.has(code)) return new WhatsAppRefused(code, `WhatsApp refused it (${code}): ${message}`, said);
  return new WhatsAppError(known ? code : 0, `WhatsApp answered ${status}${known ? ` (${code})` : ""}: ${message}`, said);
}

export interface GraphCall {
  /** The system user's token; or the app's own id and secret, for what belongs to the app itself. */
  token: string | { appId: string; secret: string };
  method?: "GET" | "POST" | "DELETE";
  query?: Record<string, string>;
  body?: unknown;
}

export async function graph<T>(path: string, { token, method = "GET", query, body }: GraphCall): Promise<T> {
  // Meta takes the app's own pair only as a parameter.
  const params = new URLSearchParams({ ...query, ...(typeof token === "string" ? {} : { access_token: `${token.appId}|${token.secret}` }) }).toString();
  const response = await fetch(`${GRAPH}/${path}${params && `?${params}`}`, {
    method,
    headers: { ...(typeof token === "string" ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10_000)
  });
  const text = await response.text();
  if (!response.ok) throw graphError(response.status, text);
  try {
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}
