import { useEffect, useState, useSyncExternalStore } from "react";
import type { MyBusiness } from "@shared/sync/businesses";
import type { Account, Scope } from "@shared/sync/remote";
import { DEMO_OWNER_SHOP } from "@shared/sync/seed";
import { API_URL, SYNC_MODE, VARIANT } from "./config";
import { appClient, appFetch, authHeaders, follow, onLinkAccount, restartSync, scopeFor } from "./runtime";
import { session } from "./storage";

/**
 * Who is signed in on this phone, and the sign-in calls (/api/v2/auth/*, kind "app": the server
 * answers with a bearer token, kept in SecureStore). Mirrors features/sync/account.tsx.
 * Admins and the authenticator two-step are web-only.
 *
 * Demo mode signs in without a server: any 6 digits work. The customer app starts signed in as
 * the demo customer (Kavya Rao), the business app signed out, so its sign-in can be tried.
 */

export type { Account, Scope };
export type CodePurpose = "customer" | "business" | "join";
type State = { loaded: boolean; account: Account | null };

export const DEMO_CUSTOMER: Account = { id: "a_demo_customer", name: "Kavya Rao", phone: "9000001008", email: null, role: "customer", shopId: null };
export const DEMO_OWNER: Account = { id: "a_demo_owner", name: "Venkata Ramana", phone: "9000000101", email: null, role: "owner", shopId: DEMO_OWNER_SHOP };

let state: State = { loaded: false, account: null };
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

/** A JSON call to the API with this device's headers and bearer token. GET when there's no body. */
export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await appFetch(`${API_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "No internet connection. Check it and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new ApiError(response.status, String(data.error ?? "Something went wrong. Try again."), data);
  return data as T;
}

const demo = SYNC_MODE === "demo";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Called once by SyncRoot after the device starts: loads who is signed in. */
export async function startAccount() {
  if (demo) {
    set({ loaded: true, account: VARIANT === "customer" ? DEMO_CUSTOMER : null });
    return;
  }
  onLinkAccount((account) => {
    // Loaded as nobody while holding a token: ask the server whether the token still works
    // (signed out elsewhere, account removed); refreshAccount forgets it if not.
    if (!account && session.token) {
      void refreshAccount();
      return;
    }
    if (account) void session.saveAccount(account);
    if (account?.id !== state.account?.id || account?.shopId !== state.account?.shopId || !state.loaded) set({ loaded: true, account });
  });
  if (!session.token) {
    set({ loaded: true, account: null });
    return;
  }
  const cached = await session.loadAccount<Account>();
  set({ loaded: true, account: cached });
  void refreshAccount();
}

export function refreshAccount(): Promise<State> {
  if (demo || !session.token) return Promise.resolve(state);
  return api<{ account: Account | null }>("/api/v2/auth/me")
    .then(async (data) => {
      if (!data.account) {
        await session.clear();
        restartSync({});
      } else await session.saveAccount(data.account);
      set({ loaded: true, account: data.account });
      return state;
    })
    .catch(() => state); // Offline: keep the last known account.
}

/** The signed-in account (null when signed out); `loaded` is false until the phone knows. */
export function useAccount(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state
  );
}

export function currentAccount() {
  return state.account;
}

async function signedIn(data: { account: Account; token?: string }) {
  if (!data.token) throw new ApiError(500, "The server didn't send a session for the app. Try again.");
  await session.save(data.token);
  await session.saveAccount(data.account);
  set({ loaded: true, account: data.account });
  restartSync(scopeFor(data.account));
  return data.account;
}

// ---------- Sign-in calls ----------

/**
 * Sends a 6-digit code by SMS/WhatsApp, or to an email address (`to` has an @) while phone codes
 * are off. In development the server also returns `devCode`.
 */
export async function requestCode(to: string, purpose: CodePurpose) {
  if (demo) {
    await wait(350);
    return { otpId: "demo", resendIn: 30, devCode: undefined as string | undefined };
  }
  return api<{ otpId: string; resendIn: number; devCode?: string }>("/api/v2/auth/code", to.includes("@") ? { email: to, purpose } : { phone: to, purpose });
}

export type CodeRoutes = { phone: boolean; email: boolean };
const DEMO_ROUTES: CodeRoutes = { phone: true, email: false };
let routesAsked: Promise<CodeRoutes> | null = null;

/** Where sign-in codes can go right now. Phone codes need WhatsApp set up; until then they go by email. */
export function codeRoutes(): Promise<CodeRoutes> {
  if (demo) return Promise.resolve(DEMO_ROUTES);
  routesAsked ??= api<CodeRoutes>("/api/v2/auth/code").catch(() => {
    routesAsked = null;
    return DEMO_ROUTES;
  });
  return routesAsked;
}

/** The same for a screen: null until known (the demo uses phone codes). */
export function useCodeRoutes(): CodeRoutes | null {
  const [known, setKnown] = useState<CodeRoutes | null>(() => (demo ? DEMO_ROUTES : null));
  useEffect(() => {
    let live = true;
    void codeRoutes().then((r) => live && setKnown(r));
    return () => {
      live = false;
    };
  }, []);
  return known;
}

/** Codes go to an email address: phone codes are off and email works. */
export const codesByEmail = (r: CodeRoutes | null) => Boolean(r && !r.phone && r.email);

/** Checks a code. A phone code may carry an email to save; an email code has `email` and no `phone`. */
export async function confirmCode(input: { otpId: string; phone?: string; code: string; purpose: CodePurpose; name?: string; email?: string }) {
  if (demo) {
    await wait(450);
    const account = input.purpose === "business" ? DEMO_OWNER : { ...DEMO_CUSTOMER, phone: input.phone ?? DEMO_CUSTOMER.phone, name: input.name || DEMO_CUSTOMER.name };
    set({ loaded: true, account });
    return account;
  }
  return signedIn(await api<{ account: Account; token?: string }>("/api/v2/auth/code/verify", { ...input, kind: "app" }));
}

export async function passwordSignIn(login: string, password: string, app: "customer" | "business") {
  if (demo) {
    await wait(450);
    const account = app === "business" ? DEMO_OWNER : DEMO_CUSTOMER;
    set({ loaded: true, account });
    return account;
  }
  return signedIn(await api<{ account: Account; token?: string }>("/api/v2/auth/password", { login, password, app, kind: "app" }));
}

export async function signOut() {
  if (!demo) await api("/api/v2/auth/sign-out", {}).catch(() => undefined);
  await session.clear();
  set({ loaded: true, account: null });
  restartSync({});
}

export function requestEmailCode(email: string) {
  if (demo) return wait(350).then(() => ({ otpId: "demo", resendIn: 30, devCode: undefined as string | undefined }));
  return api<{ otpId: string; resendIn: number; devCode?: string }>("/api/v2/auth/email/code", { email });
}

export async function confirmEmailCode(otpId: string, email: string, code: string) {
  if (demo) {
    const account = { ...(state.account ?? DEMO_CUSTOMER), email };
    set({ loaded: true, account });
    return account;
  }
  const data = await api<{ account: Account }>("/api/v2/auth/email/verify", { otpId, email, code });
  await session.saveAccount(data.account);
  set({ loaded: true, account: data.account });
  return data.account;
}

/** Emails a reset link (same answer whether or not the email has an account). */
export function requestReset(email: string) {
  if (demo) return wait(350).then(() => ({ ok: true }));
  return api("/api/v2/auth/reset", { email });
}

/**
 * Sets a new password from a reset link's token. The server signs the web in with a cookie, not
 * the app: unless it sends a token, `signedIn` is false and the screen asks to sign in.
 */
export async function resetPassword(token: string, password: string): Promise<{ signedIn: boolean; account: Account | null }> {
  if (demo) return { signedIn: false, account: null };
  const data = await api<{ account: Account; token?: string }>("/api/v2/auth/reset/confirm", { token, password, kind: "app" });
  if (data.token) return { signedIn: true, account: await signedIn(data) };
  return { signedIn: false, account: data.account ?? null };
}

/** Deletes the signed-in customer's account (after a fresh code). Shops keep past bills without the login. */
export async function deleteAccount() {
  if (!demo) await api("/api/v2/account/delete", {});
  await session.clear();
  set({ loaded: true, account: null });
  restartSync({});
}

/** What deleting this account does (server/deletion.ts): businesses that close, a team left, or what to finish first. */
export type DeletionPlan = { role: "customer" | "owner" | "staff"; name: string; businesses: { id: string; name: string }[]; team: string | null; blocked: string | null };

export function deletionPlan(): Promise<DeletionPlan> {
  if (demo) return wait(300).then(() => ({ role: "owner" as const, name: DEMO_OWNER.name, businesses: [{ id: DEMO_OWNER_SHOP, name: "Sri Sai Tiffins" }], team: null, blocked: null }));
  return api<DeletionPlan>("/api/v2/account/delete");
}

/** A code to the account's phone or email, only for deleting it. */
export function sendDeletionCode(to: string) {
  if (demo) return wait(350).then(() => ({ otpId: "demo", resendIn: 30, devCode: undefined as string | undefined }));
  return api<{ otpId: string; resendIn: number; devCode?: string }>("/api/v2/account/delete/code", to.includes("@") ? { email: to } : { phone: to });
}

/** Checks the code: the plan again, with a 10-minute ticket to delete. */
export function checkDeletionCode(otpId: string, to: string, code: string) {
  if (demo) return deletionPlan().then((plan) => ({ ...plan, ticket: "demo" }));
  return api<DeletionPlan & { ticket: string }>("/api/v2/account/delete/check", { otpId, code, ...(to.includes("@") ? { email: to } : { phone: to }) });
}

/** Deletes the account now, then forgets it on this phone. */
export async function confirmDeletion(ticket: string) {
  if (!demo) await api("/api/v2/account/delete/confirm", { ticket });
  await session.clear();
  set({ loaded: true, account: null });
  restartSync({});
}

/**
 * Waits until the server says the signed-in person runs `shopId` (just after registering it), then
 * reloads as them. An owner adding another business switches this phone to it.
 */
export async function becomeOwnerOf(shopId: string) {
  if (demo) {
    if (state.account?.role === "owner" && state.account.shopId !== shopId) await switchBusiness(shopId);
    return true;
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const now = await refreshAccount();
    if (now.account?.shopId === shopId) {
      restartSync(scopeFor(now.account));
      return true;
    }
    if (now.account?.role === "owner" && (await switchBusiness(shopId).catch(() => null))) return true;
    await wait(600);
  }
  return false;
}

/** The businesses this account works on, each with its review status (an owner may run several). */
export async function listBusinesses(): Promise<MyBusiness[]> {
  const data = await api<{ businesses: MyBusiness[] }>("/api/v2/account/businesses");
  return data.businesses;
}

/** Makes this phone work on another of the owner's businesses, and loads that one's data. */
export async function switchBusiness(shopId: string): Promise<Account> {
  if (demo) {
    const account = { ...(state.account ?? DEMO_OWNER), shopId };
    appClient().actor = { ...appClient().actor, shopId };
    set({ loaded: true, account });
    return account;
  }
  const data = await api<{ account: Account }>("/api/v2/account/businesses", { shopId });
  await session.saveAccount(data.account);
  set({ loaded: true, account: data.account });
  restartSync(scopeFor(data.account));
  return data.account;
}

/** The phone this customer is known by (signed in), if any. */
export function signedInPhone() {
  return state.account?.phone ?? null;
}

// ---------- Following from screens ----------

/**
 * Loads and follows part of the data while a screen is open. True once it has loaded, so a screen
 * doesn't say "not found" before its shop or order arrives. Always true in the demo.
 */
export function useFollow(scope: Scope | null): boolean {
  const key = scope ? JSON.stringify(scope) : "";
  const [done, setDone] = useState("");
  useEffect(() => {
    if (!key || demo) return;
    let live = true;
    void follow(JSON.parse(key) as Scope)
      .catch(() => undefined)
      .then(() => live && setDone(key));
    return () => {
      live = false;
    };
  }, [key]);
  return demo || !key || done === key;
}

/** The business the business app works on: the signed-in owner's or staff member's shop (the demo shop in the demo). */
export function useBusinessId(): string | null {
  const { account } = useAccount();
  if (demo) return account?.shopId ?? DEMO_OWNER_SHOP;
  return isBusiness(account) ? account!.shopId : null;
}

/** True when this account may use the business app. */
export const isBusiness = (account: Account | null) => Boolean(account && (account.role === "owner" || account.role === "staff") && account.shopId);

/** The time, ticking every `ms` (default 15 s), for "4 min ago" and today's totals. */
export function useClock(ms = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

/** One place this account is signed in (B48 Devices). `id` is a short handle, never the token. */
export type SignedInDevice = { id: string; kind: "web" | "app"; createdAt: number; lastSeen: number; current: boolean };

/** Where this account is signed in, most recently used first. */
export async function listDevices(): Promise<SignedInDevice[]> {
  const data = await api<{ sessions: SignedInDevice[] }>("/api/v2/auth/sessions");
  return data.sessions;
}

/** Signs another device out (its id from listDevices), or every other device ("others"). */
export async function signOutDevice(id: string | "others"): Promise<number> {
  let response: Response;
  try {
    response = await appFetch(`${API_URL}/api/v2/auth/sessions?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() });
  } catch {
    throw new ApiError(0, "No internet connection. Check it and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string; signedOut?: number };
  if (!response.ok) throw new ApiError(response.status, data.error ?? "Something went wrong. Try again.", data);
  return data.signedOut ?? 0;
}
