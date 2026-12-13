import { SyncClient, type QueueStore } from "./client";
import { demoNet, type HubLink } from "./hub";
import { DEMO_OWNER_SHOP } from "./seed";
import { RemoteLink, type Account, type Scope } from "./remote";
import { browserDevice } from "./device";
import { webReporter } from "../ops/web-reporter";
import type { Actor, Mutation } from "./model";
import { onHere, readHere } from "./here";
import { demoDocument, localKey } from "./demo-scope";

/**
 * Devices in this browser.
 *
 * Demo (NEXT_PUBLIC_SYNC_MODE unset or "demo"): each key is one device with its own queue and
 * cursor, all talking to the in-browser demo server, the way an owner's phone and the counter
 * computer talk to VyapaarMate.
 *
 * Remote (NEXT_PUBLIC_SYNC_MODE="remote"): one device per browser, signed in as whoever the
 * session says, talking to the VyapaarMate server. The marketing pages' "lab-" devices always
 * stay on the demo server, and so does every page under /demo/ (features/sync/demo-scope.ts).
 */

export const syncMode = (): "demo" | "remote" => (!demoDocument && process.env.NEXT_PUBLIC_SYNC_MODE === "remote" ? "remote" : "demo");

const clients = new Map<string, SyncClient>();

const deadLink: HubLink = {
  hello: () => new Promise(() => undefined),
  pull: () => new Promise(() => undefined),
  push: () => new Promise(() => undefined),
  subscribe: () => () => undefined
};

const serverClient = new SyncClient({ link: deadLink, actor: { role: "customer", shopId: null, device: "server" } });

export function ownerKey(shopId = DEMO_OWNER_SHOP) {
  return `owner:${shopId}`;
}

function actorFor(key: string): Actor {
  const [kind, rest] = key.split(":");
  if (kind === "owner") return { role: "owner", shopId: rest || DEMO_OWNER_SHOP, device: "owner-web" };
  if (kind === "admin") return { role: "admin", shopId: null, device: "admin-web" };
  if (kind === "lab-phone") return { role: "owner", shopId: DEMO_OWNER_SHOP, device: "owner-phone" };
  if (kind === "lab-counter") return { role: "owner", shopId: DEMO_OWNER_SHOP, device: "counter-computer" };
  if (kind === "lab-customer") return { role: "customer", shopId: null, device: "customer-phone" };
  return { role: "customer", shopId: null, device: "customer-web" };
}

// ---------- Remote ----------

let remote: { link: RemoteLink; client: SyncClient } | null = null;
const accountListeners = new Set<(account: Account | null) => void>();


function browserQueue(device: string): QueueStore {
  const key = localKey(`vm.queue.${device}`);
  return {
    load: () => {
      try {
        const list = JSON.parse(localStorage.getItem(key) ?? "[]") as Mutation[];
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    save: (pending) => {
      try {
        if (pending.length) localStorage.setItem(key, JSON.stringify(pending));
        else localStorage.removeItem(key);
      } catch {
        // Storage full or blocked: changes still send while this tab stays open.
      }
    }
  };
}

function remoteDevice() {
  if (remote) return remote;
  const device = browserDevice();
  let retry: ReturnType<typeof setInterval> | null = null;
  const link = new RemoteLink({
    base: "",
    device,
    visible: () => document.visibilityState !== "hidden",
    onIssue: (issue) => webReporter()?.capture(issue),
    onAccount: (account) => {
      for (const listener of accountListeners) listener(account);
    },
    onNetwork: (online) => {
      client.setOnline(online && navigator.onLine !== false);
      if (online && retry) {
        clearInterval(retry);
        retry = null;
      }
      if (!online && !retry) retry = setInterval(() => link.schedulePull(0), 4_000);
    }
  });
  const client = new SyncClient({ link, actor: link.actor(), latency: () => 0, store: browserQueue(device), onSample: (name, ms) => webReporter()?.sample(name, ms) });
  window.addEventListener("online", () => client.setOnline(true));
  window.addEventListener("offline", () => client.setOnline(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") link.schedulePull(0);
  });
  // The directory holds the businesses whose reach covers where this customer is (docs/reach.md).
  void link.setNear(readHere());
  onHere((here) => void link.setNear(here));
  remote = { link, client };
  return remote;
}

/** Adds to what this browser loads and follows live (a shop, the directory, own orders, a tracking link). */
export function follow(scope: Scope) {
  if (typeof window === "undefined" || syncMode() !== "remote") return Promise.resolve();
  return remoteDevice().link.follow(scope);
}

/** Told who is signed in each time the data loads (remote mode). */
export function onAccount(listener: (account: Account | null) => void) {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
  };
}

/** After signing in or out: drop what was loaded and load again as the new person. */
export function restartSync(scope: Scope = {}) {
  if (typeof window === "undefined" || syncMode() !== "remote" || !remote) return;
  remote.link.restart(scope);
}

/** The sync client for a device key, created once per tab. On the server it never connects. */
export function deviceClient(key: string): SyncClient {
  if (typeof window === "undefined") return serverClient;
  if (syncMode() === "remote" && !key.startsWith("lab-")) return remoteDevice().client;
  let client = clients.get(key);
  if (!client) {
    client = new SyncClient({ link: demoNet(), actor: actorFor(key) });
    clients.set(key, client);
  }
  return client;
}

export function resetDemo() {
  if (typeof window !== "undefined") demoNet().reset();
}

export function demoRole() {
  if (typeof window === "undefined") return "solo";
  return demoNet().role;
}
