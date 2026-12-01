import { SyncClient } from "./client";
import { demoNet, type HubLink } from "./hub";
import { DEMO_OWNER_SHOP } from "./seed";
import type { Actor } from "./model";

/**
 * Devices in this browser. Each key is one device with its own queue and cursor, all talking to
 * the same demo server, the way an owner's phone and the counter computer talk to VyapaarMate.
 */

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

/** The sync client for a device key, created once per tab. On the server it never connects. */
export function deviceClient(key: string): SyncClient {
  if (typeof window === "undefined") return serverClient;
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
