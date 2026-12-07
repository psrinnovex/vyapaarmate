import { SyncClient } from "@shared/sync/client";
import { demoNet } from "@shared/sync/hub";
import type { Actor } from "@shared/sync/model";

/**
 * The demo only (EXPO_PUBLIC_SYNC_MODE=demo): plays another device on the in-memory demo server,
 * as the website's join.tsx does with its "admin:web" and "owner:<shop>" devices. Runs `act` once
 * that device can see the shop; resolves false after 4 seconds.
 */
export function asDemoDevice(actor: Actor, shopId: string, act: (client: SyncClient) => boolean) {
  const client = new SyncClient({ link: demoNet(), actor });
  client.start();
  return new Promise<boolean>((resolve) => {
    let done = false;
    let stop = () => {};
    const attempt = () => {
      const snap = client.getSnapshot();
      if (done || !snap.ready || !snap.world.shops[shopId]) return;
      done = true;
      stop();
      resolve(act(client));
    };
    stop = client.subscribe(attempt);
    attempt();
    setTimeout(() => {
      if (done) return;
      done = true;
      stop();
      resolve(false);
    }, 4000);
  });
}

/** Plays the VyapaarMate team: approves the shop or sends it back with a note. */
export function demoTeamReview(shopId: string, decision: "APPROVED" | "REJECTED", note?: string) {
  return asDemoDevice({ role: "admin", shopId: null, device: "team-demo" }, shopId, (client) => client.getSnapshot().world.shops[shopId].status === decision || client.mutate("shop.review", { shopId, decision, note }).ok);
}

/** Adds the quick-menu items to the new shop's first section, as its owner. */
export function demoAddItems(shopId: string, items: { name: string; price: number }[]) {
  return asDemoDevice({ role: "owner", shopId, device: `owner-${shopId}` }, shopId, (client) => {
    const section = Object.values(client.getSnapshot().world.categories).find((c) => c.shopId === shopId);
    if (!section) return false;
    let ok = true;
    for (const it of items) ok = client.mutate("item.add", { shopId, categoryId: section.id, name: it.name, price: it.price, food: "VEG" }).ok && ok;
    return ok;
  });
}
