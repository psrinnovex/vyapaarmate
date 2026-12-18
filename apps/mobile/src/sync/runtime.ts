import { AppState } from "react-native";
import { SyncClient } from "@shared/sync/client";
import { demoNet } from "@shared/sync/hub";
import { RemoteLink, type Account, type Scope } from "@shared/sync/remote";
import { DEMO_OWNER_SHOP } from "@shared/sync/seed";
import type { Actor } from "@shared/sync/model";
import { API_URL, SYNC_MODE, VARIANT } from "./config";
import { queueStore } from "./queue";
import { deviceId, prepareStorage, session } from "./storage";
import { kickStreams, openXhrStream } from "./stream";
import { appReporter, reportError, startReporter } from "./report";
import { loadHere, onHere } from "./here";

/**
 * The app's one sync device. Remote: a RemoteLink to the VyapaarMate API with this install's
 * device id and bearer token, an XHR event stream, and a queue of unsent changes in AsyncStorage.
 * Demo: the in-memory demo server, exactly as the website's demo runs it.
 */

interface Runtime {
  client: SyncClient;
  link: RemoteLink | null;
  device: string;
}

let runtime: Runtime | null = null;
let starting: Promise<Runtime> | null = null;
const accountListeners = new Set<(account: Account | null) => void>();

/** Headers every API call from the app carries. */
export function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (runtime?.device) headers["x-vm-device"] = runtime.device;
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  return headers;
}

/** fetch without cookies: the apps sign in with a bearer token only. */
export const appFetch: typeof fetch = (input, init) => fetch(input, { ...init, credentials: "omit" });

/** What a person's devices load by default (as features/sync/account.tsx). */
export function scopeFor(account: Account | null): Scope {
  if (!account) return {};
  if ((account.role === "owner" || account.role === "staff") && account.shopId) return { shops: [account.shopId], mine: true };
  return { mine: true };
}

function demoActor(): Actor {
  return VARIANT === "business"
    ? { role: "owner", shopId: DEMO_OWNER_SHOP, device: "owner-app" }
    : { role: "customer", shopId: null, device: "customer-app" };
}

async function start(): Promise<Runtime> {
  if (SYNC_MODE === "demo") {
    const client = new SyncClient({ link: demoNet(), actor: demoActor() });
    return { client, link: null, device: "demo" };
  }
  await prepareStorage();
  const [device] = await Promise.all([deviceId(), session.load()]);
  startReporter(device);
  const known = session.token ? await session.loadAccount<Account>() : null;
  let retry: ReturnType<typeof setInterval> | null = null;
  // The link's callbacks reach the client made just after it.
  const made: { client?: SyncClient } = {};
  const link: RemoteLink = new RemoteLink(
    {
      base: API_URL,
      device,
      token: () => session.token,
      fetch: appFetch,
      openStream: (url, handlers) => openXhrStream(url, handlers, { headers: authHeaders, poll: () => link.schedulePull(0), onHandlerError: (error) => reportError(error, "live updates") }),
      onIssue: (issue) => appReporter()?.capture(issue),
      visible: () => AppState.currentState === "active",
      onAccount: (account) => {
        for (const listener of accountListeners) listener(account);
      },
      onNetwork: (online) => {
        made.client?.setOnline(online);
        if (online && retry) {
          clearInterval(retry);
          retry = null;
        }
        if (!online && !retry) retry = setInterval(() => link.schedulePull(0), 4_000);
      },
    },
    scopeFor(known)
  );
  // The directory holds the businesses whose reach covers where this customer is (docs/reach.md).
  void link.setNear(await loadHere());
  onHere((here) => void link.setNear(here));
  const client = new SyncClient({ link, actor: link.actor(), latency: () => 0, store: queueStore(device), onSample: (name, ms) => appReporter()?.sample(name, ms) });
  made.client = client;
  AppState.addEventListener("change", (state) => {
    if (state !== "active") {
      void appReporter()?.flush();
      return;
    }
    link.schedulePull(0);
    kickStreams();
  });
  return { client, link, device };
}

/** Starts the device once (storage, device id, session); resolves with the started client. A start that failed can be tried again. */
export function startRuntime(): Promise<Runtime> {
  starting ??= start().then(
    (r) => {
      runtime = r;
      r.client.start();
      return r;
    },
    (error: unknown) => {
      starting = null;
      throw error;
    }
  );
  return starting;
}

/** The app's sync client. Only after startRuntime() has resolved (SyncRoot waits for it). */
export function appClient(): SyncClient {
  if (!runtime) throw new Error("The sync runtime hasn't started yet. Render screens inside <SyncRoot>.");
  return runtime.client;
}

export function runtimeReady() {
  return runtime !== null;
}

export function remoteLink(): RemoteLink | null {
  return runtime?.link ?? null;
}

/** Told who is signed in each time the data loads (remote mode). */
export function onLinkAccount(listener: (account: Account | null) => void) {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
  };
}

/** Adds to what this device loads and follows live (a shop, the directory, own orders, a tracking link). */
export function follow(scope: Scope): Promise<void> {
  const link = remoteLink();
  return link ? link.follow(scope) : Promise.resolve();
}

/** After signing in or out: drop what was loaded and load again as the new person. */
export function restartSync(scope: Scope = {}) {
  remoteLink()?.restart(scope);
}

/** Pull to refresh: asks the server for anything new; resolves when it has answered. */
export async function refresh() {
  const link = remoteLink();
  if (!link) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return;
  }
  kickStreams();
  await link.catchUp().catch(() => undefined);
}
