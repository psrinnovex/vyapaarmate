import { unseal } from "@/server/secrets";

/**
 * VyapaarMate's own Cashfree keys and the account shops pay us into directly. An Admin saves them in
 * the team console (Settings); what is not saved there comes from the environment. server/platform.ts
 * loads the saved copy before each request, so the readers below stay simple lookups.
 */

/** As saved in vm.platform_setting: both keys sealed (server/secrets.ts), `end` to tell them apart. */
export interface SavedGateway {
  appId: string;
  secret: string;
  end: string;
  mode: "sandbox" | "production";
}

export interface SavedPayee {
  name: string | null;
  upi: string | null;
  bankAccount: string | null;
  ifsc: string | null;
  bankName: string | null;
  phone: string | null;
}

export const GATEWAY_APP_CONTEXT = "platform:cashfree-app";
export const GATEWAY_SECRET_CONTEXT = "platform:cashfree-secret";

interface Loaded {
  gateway: { appId: string; secret: string; mode: "sandbox" | "production" } | null;
  payee: SavedPayee | null;
  /** The saved row the gateway was opened from, so it is opened once. */
  from: string;
}

const shared = globalThis as { __vmPayments?: Loaded };
const loaded = () => shared.__vmPayments ?? { gateway: null, payee: null, from: "" };

/** Takes the rows server/platform.ts read. Keys that don't open are left out, and the environment's are used. */
export function applyPayments(gateway: SavedGateway | null, payee: SavedPayee | null) {
  const from = gateway ? JSON.stringify(gateway) : "";
  let keys = loaded().from === from ? loaded().gateway : null;
  if (gateway && !keys) {
    try {
      keys = { appId: unseal(gateway.appId, GATEWAY_APP_CONTEXT), secret: unseal(gateway.secret, GATEWAY_SECRET_CONTEXT), mode: gateway.mode };
    } catch {
      console.error("[payments] the Cashfree keys saved in Settings don't open with VM_SECRETS_KEY");
    }
  }
  shared.__vmPayments = { gateway: keys, payee, from: keys ? from : "" };
}

const env = (name: string) => process.env[name]?.trim() || null;

/** Our Cashfree keys: the saved pair, else the environment's; null when neither is complete. */
export function gatewayKeys() {
  const saved = loaded().gateway;
  if (saved) return saved;
  const appId = env("CASHFREE_APP_ID");
  const secret = env("CASHFREE_SECRET_KEY");
  return appId && secret ? { appId, secret, mode: gatewayMode() } : null;
}

export function gatewayMode(): "sandbox" | "production" {
  return loaded().gateway?.mode ?? (process.env.CASHFREE_ENV === "production" ? "production" : "sandbox");
}

/** Saved keys switch Cashfree on; without them VM_PAYMENT_PROVIDER decides. */
export const gatewayOn = () => Boolean(loaded().gateway) || process.env.VM_PAYMENT_PROVIDER === "cashfree";

/** Where shops pay us directly: the saved account as a whole, else the environment's. */
export function payeeSettings(): SavedPayee {
  return loaded().payee ?? { name: env("VM_PAY_NAME"), upi: env("VM_PAY_UPI_ID"), bankAccount: env("VM_PAY_BANK_ACCOUNT"), ifsc: env("VM_PAY_BANK_IFSC"), bankName: env("VM_PAY_BANK_NAME"), phone: env("VM_PAY_PHONE") };
}
