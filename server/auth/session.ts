import type { NextResponse } from "next/server";
import { accessOf, type TeamAccess } from "@/features/team";
import { query } from "@/server/db";
import { clientIp, HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";
import { newToken, sha256 } from "./tokens";

/**
 * Signed-in devices. The browser keeps the token in an httpOnly cookie; the phone apps keep it in
 * secure storage and send it as a bearer token. Only its SHA-256 is stored, so a database leak
 * does not sign anyone in.
 */

export const SESSION_COOKIE = "vm_sid";
export const DEVICE_HEADER = "x-vm-device";

export interface Account {
  id: string;
  phone: string | null;
  email: string | null;
  name: string;
  role: "customer" | "owner" | "staff" | "admin";
  shop_id: string | null;
  job?: string | null;
  totp_secret: string | null;
  password_hash: string | null;
  disabled_at: Date | null;
  /** An admin's: what their role may see and do now (vm.team_role over features/team.ts). */
  access?: TeamAccess;
}

export interface Session {
  account: Account;
  tokenHash: string;
  device: string;
  kind: "web" | "app";
  twoStepOk: boolean;
}

const DAY = 86_400_000;

function lifetime(role: Account["role"], kind: "web" | "app") {
  if (role === "admin") return 12 * 60 * 60 * 1000;
  if (kind === "app") return 180 * DAY;
  return role === "customer" ? 90 * DAY : 30 * DAY;
}

export function cleanDevice(value: string | null | undefined) {
  const clean = String(value ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return clean.length >= 8 ? clean : null;
}

export async function createSession(account: Account, device: string, kind: "web" | "app", twoStepOk: boolean) {
  const token = newToken();
  const ttl = lifetime(account.role, kind);
  await query("INSERT INTO vm.session (token_hash, account_id, device, kind, two_step_ok, expires_at) VALUES ($1, $2, $3, $4, $5, $6)", [
    sha256(token),
    account.id,
    device,
    kind,
    twoStepOk,
    new Date(Date.now() + ttl)
  ]);
  return { token, maxAge: Math.floor(ttl / 1000) };
}

export function setSessionCookie(response: NextResponse, token: string, maxAge: number) {
  response.cookies.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge, priority: "high" });
  return response;
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

function tokenFrom(request: Request) {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return { token: header.slice(7).trim(), kind: "app" as const };
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.split(/;\s*/).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return match ? { token: decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)), kind: "web" as const } : null;
}

export async function readSession(request: Request): Promise<Session | null> {
  const found = tokenFrom(request);
  if (!found?.token || found.token.length > 200) return null;
  const tokenHash = sha256(found.token);
  const [row] = await query<Account & { device: string; kind: "web" | "app"; two_step_ok: boolean; last_seen: Date; saved: string[] | null }>(
    // An owner's device works on the business chosen on it (server/businesses), while they still own it.
    `SELECT a.id, a.phone, a.email, a.name, a.role, a.job, a.totp_secret, a.password_hash, a.disabled_at,
            CASE WHEN a.role = 'owner' AND s.shop_id IS NOT NULL
                  AND EXISTS (SELECT 1 FROM vm.owner_shop o WHERE o.account_id = a.id AND o.shop_id = s.shop_id)
                 THEN s.shop_id ELSE a.shop_id END AS shop_id,
            s.device, s.kind, s.two_step_ok, s.last_seen, r.access AS saved
       FROM vm.session s JOIN vm.account a ON a.id = s.account_id
       LEFT JOIN vm.team_role r ON a.role = 'admin' AND r.name = a.job
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash]
  );
  if (!row || row.disabled_at) return null;
  if (Date.now() - new Date(row.last_seen).getTime() > 5 * 60_000) {
    await query("UPDATE vm.session SET last_seen = now() WHERE token_hash = $1", [tokenHash]);
  }
  const { device, kind, two_step_ok, last_seen: _seen, saved, ...account } = row;
  void _seen;
  if (account.role === "admin") account.access = accessOf(account.job, saved);
  return { account, tokenHash, device, kind, twoStepOk: two_step_ok };
}

export async function endSession(session: Session) {
  await query("DELETE FROM vm.session WHERE token_hash = $1", [session.tokenHash]);
}

/** Whether a session may act: admins must have passed the two-step check. */
export function sessionActive(session: Session | null): session is Session {
  return Boolean(session && (session.account.role !== "admin" || session.twoStepOk));
}

/** Who is asking. Signed-out visitors are customers with no verified phone. */
export async function grantFor(request: Request): Promise<Grant> {
  const session = await readSession(request);
  if (sessionActive(session)) {
    const { account } = session;
    return {
      accountId: account.id,
      role: account.role,
      shopId: account.role === "owner" || account.role === "staff" ? account.shop_id : null,
      phone: account.phone,
      device: session.device,
      name: account.name,
      job: account.job ?? null,
      ...(account.role === "admin" ? { access: account.access ?? [], ip: clientIp(request) } : {})
    };
  }
  const device = cleanDevice(request.headers.get(DEVICE_HEADER)) ?? `anon${sha256(`${request.headers.get("user-agent")}`).slice(0, 12)}`;
  return { accountId: null, role: "customer", shopId: null, phone: null, device: `guest-${device}` };
}

export async function requireSession(request: Request) {
  const session = await readSession(request);
  if (!sessionActive(session)) throw new HttpError(401, "Sign in to continue.");
  return session;
}

export function publicAccount(account: Account) {
  return { id: account.id, name: account.name, phone: account.phone, email: account.email, role: account.role, shopId: account.shop_id, job: account.job ?? null, ...(account.role === "admin" ? { access: account.access ?? [] } : {}) };
}
