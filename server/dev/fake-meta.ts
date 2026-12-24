/**
 * A stand-in for Meta's Graph API, for tests and for trying the WhatsApp card on this machine. It
 * keeps one app, one WhatsApp Business Account, its numbers and templates, and answers the calls
 * server/notify makes as Meta's documentation describes. The site itself never uses it.
 */

interface FakeNumber {
  id: string;
  display_phone_number: string;
  verified_name: string;
  status: string;
  quality_rating: string;
  code_verification_status: string;
  /** Its two-step PIN; null while it has none. */
  pin: string | null;
}

interface FakeTemplate {
  name: string;
  language: string;
  category: string;
  status: string;
  rejected_reason: string;
  sent: Record<string, unknown>;
}

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const refuse = (code: number, message: string, status = 400, said?: string) => answer({ error: { message, type: "OAuthException", code, ...(said ? { error_user_msg: said } : {}) } }, status);

export class FakeMeta {
  app = { id: "123456789012345", name: "VyapaarMate", secret: "0123456789abcdef0123456789abcdef" };
  account = { id: "987654321098765", currency: "INR" };
  token = { value: `EAA${"b".repeat(120)}`, appId: "123456789012345", valid: true, expiresAt: 0, scopes: ["whatsapp_business_messaging", "whatsapp_business_management", "business_management"] };
  numbers: FakeNumber[] = [];
  templates: FakeTemplate[] = [];
  webhook: { callback_url: string; verify_token: string; fields: string } | null = null;
  subscribed = false;
  health: { can_send_message: string; entities: Record<string, unknown>[] } = { can_send_message: "AVAILABLE", entities: [] };
  /** Every call, as "GET 123/phone_numbers". */
  calls: string[] = [];
  /** Messages it took. */
  sent: { id: string; to: string; type: string; body: Record<string, unknown> }[] = [];
  /** Calls that match answer with a server error. */
  down: RegExp | null = null;
  /** Whether the app takes its webhook from the API; when not, it is set on the app's own page. */
  takesWebhook = true;
  /** The error the next message gets. */
  refuseNext: number | null = null;
  /** The number's daily limit, in Meta's words. */
  limit = "TIER_250";
  /** Whether the account may have a sign-in code template; Meta refuses one to a small or unverified account. */
  takesCodes = true;

  /** `ours` answers Meta's own call to our webhook address. */
  constructor(private ours: (url: string) => Promise<Response>) {
    this.addNumber("1111", "+91 90000 00001", "VyapaarMate");
  }

  addNumber(id: string, display: string, name: string, more: Partial<FakeNumber> = {}) {
    const number = { id, display_phone_number: display, verified_name: name, status: "PENDING", quality_rating: "UNKNOWN", code_verification_status: "VERIFIED", pin: null, ...more };
    this.numbers.push(number);
    return number;
  }

  template = (name: string) => this.templates.find((t) => t.name === name);

  handles = (url: string) => url.startsWith("https://graph.facebook.com/");

  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const at = new URL(url);
    const path = at.pathname.replace(/^\/v[\d.]+\//, "");
    const method = init.method ?? "GET";
    const call = `${method} ${path}`;
    this.calls.push(call);
    if (this.down?.test(call)) return answer({ error: { message: "An unexpected error has occurred. Please retry your request later.", code: 2 } }, 500);
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    const bearer = new Headers(init.headers).get("authorization")?.replace(/^Bearer /, "") ?? null;
    const asApp = at.searchParams.get("access_token");
    const [id, edge] = path.split("/");

    // What belongs to the app itself needs the app's own pair.
    if (path === "debug_token" || edge === "subscriptions") {
      if (asApp !== `${this.app.id}|${this.app.secret}`) return refuse(190, "Invalid OAuth access token signature.");
      if (path === "debug_token") {
        const known = at.searchParams.get("input_token") === this.token.value;
        if (!known) return answer({ data: { is_valid: false, error: { code: 190, message: "Malformed access token" }, scopes: [] } });
        return answer({ data: { app_id: this.token.appId, application: this.token.appId === this.app.id ? this.app.name : "Another app", type: "SYSTEM_USER", is_valid: this.token.valid, expires_at: this.token.expiresAt, scopes: this.token.scopes } });
      }
      if (method === "GET") {
        const fields = this.webhook?.fields.split(",").map((name) => ({ name, version: "v27.0" }));
        return answer({ data: this.webhook ? [{ object: "whatsapp_business_account", callback_url: this.webhook.callback_url, active: true, fields }] : [] });
      }
      if (!this.takesWebhook) return refuse(100, "(#100) This webhook is configured in the App Dashboard.");
      const callback = String(body.callback_url);
      const reply = await this.ours(`${callback}?hub.mode=subscribe&hub.challenge=1158201444&hub.verify_token=${encodeURIComponent(String(body.verify_token))}`);
      if (reply.status !== 200 || (await reply.text()) !== "1158201444") return refuse(2200, "(#2200) Callback verification failed.");
      this.webhook = { callback_url: callback, verify_token: String(body.verify_token), fields: String(body.fields) };
      return answer({ success: true });
    }

    if (bearer !== this.token.value || !this.token.valid) return refuse(190, "Error validating access token: Session has expired.", 401);

    if (id === this.account.id) {
      if (!edge) return answer({ id, name: "VyapaarMate", currency: this.account.currency });
      if (edge === "phone_numbers") return answer({ data: this.numbers.map((number) => ({ ...number, pin: undefined })) });
      if (edge === "subscribed_apps") {
        if (method !== "GET") this.subscribed = method === "POST";
        return answer(method === "GET" ? { data: this.subscribed ? [{ whatsapp_business_api_data: { id: this.app.id, name: this.app.name } }] : [] } : { success: true });
      }
      if (edge === "message_templates") {
        if (method === "GET") return answer({ data: this.templates.map((template) => ({ ...template, sent: undefined })) });
        const { name, language, category, ...sent } = body as Record<string, string>;
        if (this.template(name)) return refuse(100, "Invalid parameter", 400, "Content in this language already exists.");
        if (category === "AUTHENTICATION" && !this.takesCodes) return refuse(10, "Application does not have permission for this action", 400, "This WhatsApp Business account does not have permission to create message template");
        this.templates.push({ name, language, category, status: "PENDING", rejected_reason: "NONE", sent });
        return answer({ id: String(this.templates.length), status: "PENDING", category });
      }
    }

    const number = this.numbers.find((one) => one.id === id);
    if (number) {
      if (!edge) return answer({ id, health_status: this.health, whatsapp_business_manager_messaging_limit: this.limit });
      if (edge === "register") {
        if (number.code_verification_status !== "VERIFIED") return refuse(133006, "Phone number re-verification needed");
        if (number.pin && number.pin !== body.pin) return refuse(133005, "Two-step verification PIN mismatch");
        number.pin = String(body.pin);
        number.status = "CONNECTED";
        return answer({ success: true });
      }
      if (edge === "messages") {
        const code = this.refuseNext;
        this.refuseNext = null;
        if (code) return refuse(code, "Refused");
        if (number.status !== "CONNECTED") return refuse(133010, "The account is not registered");
        const template = body.template as { name: string } | undefined;
        if (template && this.template(template.name)?.status !== "APPROVED") return refuse(132001, "Template name does not exist in the translation", 404);
        const wamid = `wamid.fake${this.sent.length + 1}`;
        this.sent.push({ id: wamid, to: String(body.to), type: String(body.type), body });
        return answer({ messaging_product: "whatsapp", messages: [{ id: wamid }] });
      }
    }
    return refuse(100, "Unsupported request. The object does not exist or can't be loaded due to missing permissions.");
  };
}
