"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "@/ui/link";
import { adoptBusiness } from "./business";
import type { MyBusiness } from "./businesses";
import type { Account, Scope } from "./remote";
import { follow, onAccount, restartSync, syncMode } from "./runtime";

/**
 * Who is signed in on this browser (remote mode), and the calls the sign-in screens make.
 * In the demo every screen works without signing in, as before.
 */

type State = { loaded: boolean; account: Account | null; next: "two-step" | null };

let state: State = { loaded: false, account: null, next: null };
let loading: Promise<State> | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  if (next.account?.shopId && (next.account.role === "owner" || next.account.role === "staff")) adoptBusiness(next.account.shopId);
  for (const listener of listeners) listener();
}

/** When someone last signed out on this browser (real data only): other tabs and pages Back restores follow it. */
const SIGNED_OUT = "vm.signed-out";
const openedAt = Date.now();

function signedOutSince(time: number) {
  try {
    return Number(localStorage.getItem(SIGNED_OUT) ?? 0) > time;
  } catch {
    return false;
  }
}

/**
 * Shows nothing more of this page and loads it again, signed out: no private screen stays in memory.
 * The account is dropped first, so nothing this page does before it unloads acts as signed in.
 */
function reloadSignedOut() {
  document.documentElement.style.visibility = "hidden";
  set({ loaded: true, account: null, next: null });
  window.location.reload();
}

if (typeof window !== "undefined") {
  onAccount((account) => {
    if (account?.id !== state.account?.id || account?.shopId !== state.account?.shopId) set({ loaded: true, account, next: null });
  });
  // Signed out in another tab: this tab leaves its signed-in screens too.
  window.addEventListener("storage", (event) => {
    if (event.key === SIGNED_OUT && syncMode() === "remote" && state.account) reloadSignedOut();
  });
  // A page that Back or Forward brings back from the browser's memory checks the sign-in again first.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || syncMode() !== "remote" || !state.account) return;
    if (signedOutSince(openedAt)) reloadSignedOut();
    else void refreshAccount();
  });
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

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  let device = "";
  try {
    device = localStorage.getItem("vm.device") ?? "";
  } catch {
    // no storage
  }
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(device ? { "x-vm-device": device } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include"
  }).catch(() => {
    throw new ApiError(0, "No internet connection. Check it and try again.");
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new ApiError(response.status, String(data.error ?? "Something went wrong. Try again."), data);
  return data as T;
}

export function refreshAccount(): Promise<State> {
  loading ??= api<{ account: Account | null; next: "two-step" | null }>("/api/v2/auth/me")
    .then((data) => {
      set({ loaded: true, account: data.account, next: data.next ?? null });
      return state;
    })
    .catch(() => {
      set({ loaded: true, account: null, next: null });
      return state;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** The name of whoever is signed in on this browser (real data), or null before it loads. */
export function signedInName(): string | null {
  return state.account?.name || null;
}

export function useAccount(): State {
  const snap = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state
  );
  useEffect(() => {
    if (syncMode() === "remote" && !state.loaded) void refreshAccount();
  }, []);
  return snap;
}

// ---------- Sign-in calls ----------

export type CodePurpose = "customer" | "business" | "join";

/** Sends a sign-in code to a phone number, or to an email address (while phone codes are off). */
export function requestCode(to: string, purpose: CodePurpose) {
  return api<{ otpId: string; resendIn: number; devCode?: string }>("/api/v2/auth/code", to.includes("@") ? { email: to, purpose } : { phone: to, purpose });
}

export type CodeRoutes = { phone: boolean; email: boolean };
const DEMO_ROUTES: CodeRoutes = { phone: true, email: false };
let routes: Promise<CodeRoutes> | null = null;

/** Where sign-in codes can go right now. Phone codes need WhatsApp set up; until then they go by email. */
export function codeRoutes(): Promise<CodeRoutes> {
  if (syncMode() !== "remote") return Promise.resolve(DEMO_ROUTES);
  routes ??= api<CodeRoutes>("/api/v2/auth/code").catch(() => {
    routes = null;
    return DEMO_ROUTES;
  });
  return routes;
}

/** The same for a screen: null until known (real data only; the demo uses phone codes). */
export function useCodeRoutes(): CodeRoutes | null {
  const [known, setKnown] = useState<CodeRoutes | null>(() => (syncMode() === "remote" ? null : DEMO_ROUTES));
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

async function signedIn(data: { account: Account; next: "two-step" | null }, scope: Scope) {
  set({ loaded: true, account: data.account, next: data.next });
  if (!data.next) restartSync(scope);
  return data;
}

/** Checks a code. A phone code may carry an email to save; an email code has `email` and no `phone`. */
export async function confirmCode(input: { otpId: string; phone?: string; code: string; purpose: CodePurpose; name?: string; email?: string }) {
  const data = await api<{ account: Account; next: null }>("/api/v2/auth/code/verify", { ...input, kind: "web" });
  return signedIn(data, scopeFor(data.account));
}

export async function passwordSignIn(login: string, password: string, app: "customer" | "business" | "admin") {
  const data = await api<{ account: Account; next: "two-step" | null }>("/api/v2/auth/password", { login, password, app, kind: "web" });
  return signedIn(data, scopeFor(data.account));
}

export async function twoStep(code: string, recovery = false) {
  const data = await api<{ account: Account; next: null; recoveryCodesLeft: number | null }>("/api/v2/auth/two-step", { code, recovery });
  await signedIn(data, scopeFor(data.account));
  return data;
}

/** An admin's first sign-in: whether an authenticator still has to be added, and a new secret for it. */
export function twoStepSetup() {
  return api<{ needed: false } | { needed: true; secret: string; uri: string; ticket: string }>("/api/v2/auth/two-step/setup");
}

/** Saves the authenticator with a code from it; answers with the 10 recovery codes, shown this once. */
export async function finishTwoStepSetup(secret: string, ticket: string, code: string) {
  const data = await api<{ account: Account; next: null; recoveryCodes: string[] }>("/api/v2/auth/two-step/setup", { secret, ticket, code });
  await signedIn(data, scopeFor(data.account));
  return data;
}

export async function signOut() {
  await api("/api/v2/auth/sign-out", {}).catch(() => undefined);
  try {
    localStorage.setItem(SIGNED_OUT, String(Date.now()));
  } catch {
    // No storage: other tabs find out at their next sync.
  }
  set({ loaded: true, account: null, next: null });
  restartSync({});
}

export function requestEmailCode(email: string) {
  return api<{ otpId: string; resendIn: number; devCode?: string }>("/api/v2/auth/email/code", { email });
}

export async function confirmEmailCode(otpId: string, email: string, code: string) {
  const data = await api<{ account: Account }>("/api/v2/auth/email/verify", { otpId, email, code });
  set({ ...state, account: data.account });
  return data.account;
}

/**
 * Waits until the server says the signed-in person runs `shopId` (just after registering it), then
 * reloads as them. An owner adding another business switches this browser to it.
 */
export async function becomeOwnerOf(shopId: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const now = await refreshAccount();
    if (now.account?.shopId === shopId) {
      restartSync(scopeFor(now.account));
      return true;
    }
    if (now.account?.role === "owner" && (await switchBusiness(shopId).catch(() => null))) return true;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return false;
}

/** The businesses the signed-in person works on, each with its review status (an owner may run several). */
export async function listBusinesses(): Promise<MyBusiness[]> {
  return (await api<{ businesses: MyBusiness[] }>("/api/v2/account/businesses")).businesses;
}

/** Makes this browser work on another of the owner's businesses, and loads that one's data. */
export async function switchBusiness(shopId: string): Promise<Account> {
  const data = await api<{ account: Account }>("/api/v2/account/businesses", { shopId });
  set({ loaded: true, account: data.account, next: null });
  restartSync(scopeFor(data.account));
  return data.account;
}

/** The phone of the person signed in on this browser, if any (remote mode). */
export function signedInPhone() {
  return state.account?.phone ?? null;
}

/** Deletes the signed-in customer's account (after a fresh code). Shops keep past bills without the login. */
export async function deleteAccount() {
  await api("/api/v2/account/delete", {});
  set({ loaded: true, account: null, next: null });
  restartSync({});
}

export function requestReset(email: string) {
  return api("/api/v2/auth/reset", { email });
}

export async function resetPassword(token: string, password: string) {
  const data = await api<{ account: Account; next: "two-step" | null }>("/api/v2/auth/reset/confirm", { token, password });
  return signedIn(data, scopeFor(data.account));
}

/** What a person's devices load by default. */
export function scopeFor(account: Account | null): Scope {
  if (!account) return {};
  if (account.role === "admin") return { shops: ["*"] };
  if ((account.role === "owner" || account.role === "staff") && account.shopId) return { shops: [account.shopId], mine: true };
  return { mine: true };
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
    if (!key || syncMode() !== "remote") return;
    let live = true;
    void follow(JSON.parse(key) as Scope)
      .catch(() => undefined)
      .then(() => live && setDone(key));
    return () => {
      live = false;
    };
  }, [key]);
  return syncMode() !== "remote" || !key || done === key;
}

/**
 * Keeps an area for the people it is for. In remote mode, anyone else is sent to `signIn`, which
 * lands them on the area's home afterwards, not back on this page (so never on settings or More);
 * the business console also adopts the owner's business before its screens render.
 */
export function RequireSignIn({ area, signIn, children }: { area: "business" | "admin" | "customer"; signIn: string; children: ReactNode }) {
  const router = useRouter();
  const { loaded, account, next } = useAccount();
  const remote = syncMode() === "remote";
  const allowed =
    !remote ||
    (loaded &&
      account !== null &&
      next === null &&
      (area === "admin" ? account.role === "admin" : area === "business" ? (account.role === "owner" || account.role === "staff") && Boolean(account.shopId) : true));
  useEffect(() => {
    if (!remote || !loaded || allowed) return;
    router.replace(signIn);
  }, [remote, loaded, allowed, router, signIn]);
  useEffect(() => {
    if (remote && allowed && account) void follow(scopeFor(account)).catch(() => undefined);
  }, [remote, allowed, account]);
  // The team console keeps checking: someone removed, or given another role, leaves its screens within half a minute.
  const watched = remote && allowed && area === "admin" ? account : null;
  useEffect(() => {
    if (!watched) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const now = await api<{ account: Account | null }>("/api/v2/auth/me").catch(() => null);
      if (now && (now.account?.id !== watched.id || String(now.account.access) !== String(watched.access))) reloadSignedOut();
    };
    const timer = window.setInterval(() => void check(), 20_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [watched]);
  if (!allowed) return <div aria-busy="true" style={{ minHeight: "60vh" }} />;
  return <>{children}</>;
}
