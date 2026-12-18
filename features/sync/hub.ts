import { seedWorld, DEMO_OWNER_SHOP } from "./seed";
import {
  applyChanges,
  MutationError,
  runMutation,
  type Actor,
  type Change,
  type EventDraft,
  type Mutation,
  type SyncEvent,
  type World
} from "./model";

/**
 * The demo server. In the MVP this role is played by the VyapaarMate API (Postgres outbox plus
 * SSE); here it runs inside the browser so the prototype works offline and on a phone. One tab
 * is the leader (it owns the log); other tabs talk to it over BroadcastChannel, so two tabs behave
 * like two devices on one shop.
 */

export interface PushResult {
  mutationId: string;
  ok: boolean;
  seq?: number;
  error?: string;
}

export interface HubLink {
  /** The world and its position; a link that knows who is signed in also says who acts on this device. */
  hello(): Promise<{ world: World; seq: number; actor?: Actor }>;
  /** Events after `after`, or null when the log no longer reaches back that far. */
  pull(after: number): Promise<SyncEvent[] | null>;
  push(actor: Actor, mutations: Mutation[]): Promise<PushResult[]>;
  subscribe(onEvents: (events: SyncEvent[]) => void, onReset: () => void): () => void;
}

const LOG_LIMIT = 600;
const STORE_KEY = "vyapaarmate.demo.v2";

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
    : Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);

export class DemoHub {
  world: World;
  seq: number;
  log: SyncEvent[] = [];
  private done = new Map<string, PushResult>();
  private listeners = new Set<(events: SyncEvent[]) => void>();
  private resetListeners = new Set<() => void>();
  onCommit: (() => void) | null = null;

  constructor(world: World, seq = 0, log: SyncEvent[] = []) {
    this.world = world;
    this.seq = seq;
    this.log = log.slice(-LOG_LIMIT);
    for (const event of this.log) if (event.mutationId) this.done.set(event.mutationId, { mutationId: event.mutationId, ok: true, seq: event.seq });
  }

  commit(draft: EventDraft, by: string, mutationId: string | null): SyncEvent {
    const event: SyncEvent = { ...draft, seq: this.seq + 1, id: uid(), at: Date.now(), by, mutationId };
    this.seq = event.seq;
    this.world = applyChanges(this.world, event.changes);
    this.log.push(event);
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
    for (const listener of this.listeners) listener([event]);
    this.onCommit?.();
    return event;
  }

  push(actor: Actor, mutations: Mutation[]): PushResult[] {
    return mutations.map((mutation) => {
      const seen = this.done.get(mutation.id);
      if (seen) return seen; // Idempotent: a retried mutation is answered, never applied twice.
      try {
        const draft = runMutation(this.world, mutation, actor, Date.now());
        const event = this.commit(draft, actor.device, mutation.id);
        const result = { mutationId: mutation.id, ok: true, seq: event.seq };
        this.done.set(mutation.id, result);
        return result;
      } catch (error) {
        if (!(error instanceof MutationError)) throw error;
        const result = { mutationId: mutation.id, ok: false, error: error.message };
        this.done.set(mutation.id, result);
        return result;
      }
    });
  }

  pull(after: number): SyncEvent[] | null {
    if (after >= this.seq) return [];
    const first = this.log[0];
    if (!first || first.seq > after + 1) return null;
    return this.log.filter((event) => event.seq > after);
  }

  subscribe(onEvents: (events: SyncEvent[]) => void, onReset: () => void) {
    this.listeners.add(onEvents);
    this.resetListeners.add(onReset);
    return () => {
      this.listeners.delete(onEvents);
      this.resetListeners.delete(onReset);
    };
  }

  reset(world: World) {
    this.world = world;
    this.seq += 1;
    this.log = [];
    this.done.clear();
    for (const listener of this.resetListeners) listener();
    this.onCommit?.();
  }

  /** Runs as a shop's customers and staff would: new orders, UPI payments, WhatsApp receipts. */
  startWorld() {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const system = (role: Actor["role"]): Actor => ({ role, shopId: null, device: role === "customer" ? "customer-phone" : "vyapaarmate" });
    const tryPush = (actor: Actor, name: Mutation["name"], args: unknown) => {
      this.push(actor, [{ id: uid(), name, args, at: Date.now() } as Mutation]);
    };
    const names = ["Harsha Vardhan", "Nandini Rao", "Imran Khan", "Divya Teja", "Karthik Raju", "Pooja Iyer", "Sai Charan", "Ayesha Siddiqui", "Bhavana Reddy", "Joseph Raj"];

    const placeOrder = (shopId: string) => {
      const shop = this.world.shops[shopId];
      if (!shop || !shop.open || shop.status !== "APPROVED") return;
      const items = Object.values(this.world.items).filter((i) => i.shopId === shopId && i.available && (i.stock === null || i.stock > 0));
      if (!items.length) return;
      const count = shop.kind === "salon" || shop.kind === "clinic" ? 1 : 1 + Math.floor(Math.random() * 3);
      const lines = new Map<string, number>();
      for (let n = 0; n < count; n++) {
        const item = items[Math.floor(Math.random() * items.length)];
        lines.set(item.id, Math.min((lines.get(item.id) ?? 0) + 1, item.stock ?? 9));
      }
      const name = names[Math.floor(Math.random() * names.length)];
      const known = Object.values(this.world.customers).find((c) => c.shopId === shopId && c.name === name);
      tryPush(system("customer"), "order.place", {
        shopId,
        customer: { name, phone: known?.phone ?? `90000${String(10000 + Math.floor(Math.random() * 89999))}`, updates: true, offers: Math.random() > 0.4 },
        type: shop.kind === "salon" || shop.kind === "clinic" ? "SERVICE_AT_LOCATION" : shop.delivery && Math.random() > 0.5 ? "DELIVERY" : "PICKUP",
        lines: [...lines.entries()].map(([itemId, qty]) => ({ itemId, qty })),
        slot: shop.kind === "salon" || shop.kind === "clinic" ? Date.now() + (45 + Math.floor(Math.random() * 6) * 15) * 60_000 : null,
        method: Math.random() > 0.15 ? "UPI" : "CASH"
      });
    };

    const loop = (fn: () => void, min: number, max: number) => {
      const run = () => {
        fn();
        timers.push(setTimeout(run, min + Math.random() * (max - min)));
      };
      timers.push(setTimeout(run, min + Math.random() * (max - min)));
    };

    // New orders at the demo owner's shop arrive every so often.
    loop(() => placeOrder(DEMO_OWNER_SHOP), 38_000, 70_000);

    // Customers pay by UPI a few seconds after ordering.
    loop(() => {
      const now = Date.now();
      for (const order of Object.values(this.world.orders)) {
        if (order.pay === "PENDING" && order.method === "UPI" && order.status !== "CANCELLED" && now - order.createdAt > 7_000 && now - order.createdAt < 30 * 60_000) {
          const age = now - order.createdAt;
          if (age > 7_000 + (order.token % 5) * 2_500) tryPush(system("system"), "payment.record", { orderId: order.id, method: "UPI" });
        }
      }
    }, 1_500, 2_500);

    // WhatsApp delivery receipts.
    loop(() => {
      const now = Date.now();
      const byShop = new Map<string, Change[]>();
      for (const message of Object.values(this.world.messages)) {
        // A scheduled campaign waits for its time.
        if (message.sendAt && message.sendAt > now) continue;
        const from = Math.max(message.at, message.sendAt ?? 0);
        const next = message.status === "QUEUED" && now - from > 900 ? "SENT" : message.status === "SENT" && now - from > 3_200 ? "DELIVERED" : null;
        if (!next) continue;
        const list = byShop.get(message.shopId) ?? [];
        list.push({ table: "messages", op: "patch", id: message.id, patch: { status: next } });
        byShop.set(message.shopId, list);
      }
      for (const [shopId, changes] of byShop) {
        this.commit({ shopId, kind: "message.status", summary: `${changes.length} WhatsApp ${changes.length === 1 ? "update" : "updates"} delivered`, changes }, "whatsapp", null);
      }
    }, 900, 1_200);

    // Other shops keep trading, so the directory and admin numbers move too.
    loop(() => {
      const shops = Object.values(this.world.shops).filter((s) => s.id !== DEMO_OWNER_SHOP && s.status === "APPROVED" && s.open);
      if (!shops.length) return;
      const shop = shops[Math.floor(Math.random() * shops.length)];
      const active = Object.values(this.world.orders).filter((o) => o.shopId === shop.id && !["DELIVERED", "CANCELLED"].includes(o.status));
      if (active.length && Math.random() > 0.35) {
        const order = active[0];
        const to = order.status === "NEW" ? "ACCEPTED" : order.status === "ACCEPTED" ? "PREPARING" : order.status === "PREPARING" ? (shop.kind === "salon" || shop.kind === "clinic" ? "DELIVERED" : "READY") : "DELIVERED";
        tryPush(system("system"), "order.status", { orderId: order.id, status: to });
      } else {
        placeOrder(shop.id);
      }
    }, 20_000, 45_000);

    return () => timers.forEach(clearTimeout);
  }
}

// ---------- Where the hub lives: this tab, or another tab of the same browser ----------

type Wire =
  | { t: "hello"; from: string; rid: string }
  | { t: "hello-ok"; to: string; rid: string; world: World; seq: number }
  | { t: "pull"; from: string; rid: string; after: number }
  | { t: "pull-ok"; to: string; rid: string; events: SyncEvent[] | null }
  | { t: "push"; from: string; rid: string; actor: Actor; mutations: Mutation[] }
  | { t: "push-ok"; to: string; rid: string; results: PushResult[] }
  | { t: "events"; events: SyncEvent[] }
  | { t: "reset" }
  | { t: "reset-req" };

function loadSaved(): { world: World; seq: number } | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { v: number; savedAt: number; world: World; seq: number };
    if (saved.v !== 2 || Date.now() - saved.savedAt > 10 * 60 * 60 * 1000) return null;
    return { world: saved.world, seq: saved.seq };
  } catch {
    return null;
  }
}

function save(hub: DemoHub) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, savedAt: Date.now(), world: hub.world, seq: hub.seq }));
  } catch {
    // Storage can be full or blocked (private mode); the demo still works for this visit.
  }
}

class DemoNet implements HubLink {
  readonly tabId = uid();
  private hub: DemoHub | null = null;
  private channel: BroadcastChannel | null = null;
  private waiting = new Map<string, (value: unknown) => void>();
  private listeners = new Set<(events: SyncEvent[]) => void>();
  private resetListeners = new Set<() => void>();
  private mirror: { world: World; seq: number; log: SyncEvent[] } | null = null;
  private ready: Promise<void>;
  private stopWorld: (() => void) | null = null;
  role: "leader" | "follower" | "solo" = "solo";

  constructor() {
    const canShare = typeof BroadcastChannel !== "undefined" && typeof navigator !== "undefined" && "locks" in navigator;
    if (!canShare) {
      this.lead(loadSaved(), false);
      this.ready = Promise.resolve();
      return;
    }
    this.channel = new BroadcastChannel("vyapaarmate-sync-demo");
    this.channel.onmessage = (event: MessageEvent<Wire>) => this.onWire(event.data);
    this.ready = new Promise<void>((resolve) => {
      navigator.locks.request("vyapaarmate-sync-leader", { ifAvailable: true }, (lock) => {
        if (lock) {
          this.lead(loadSaved(), false);
          resolve();
          return new Promise<void>(() => undefined); // Hold the lock for the life of this tab.
        }
        this.role = "follower";
        resolve();
        // Take over if the leading tab closes.
        void navigator.locks.request("vyapaarmate-sync-leader", () => {
          this.lead(this.mirror, true);
          return new Promise<void>(() => undefined);
        });
        return undefined;
      });
    });
  }

  private lead(state: { world: World; seq: number; log?: SyncEvent[] } | null, promoted: boolean) {
    this.role = this.channel ? "leader" : "solo";
    const hub = new DemoHub(state?.world ?? seedWorld(Date.now()), state?.seq ?? 0, state?.log ?? []);
    this.hub = hub;
    let timer: ReturnType<typeof setTimeout> | null = null;
    hub.onCommit = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        save(hub);
      }, 1_200);
    };
    hub.subscribe(
      (events) => {
        this.channel?.postMessage({ t: "events", events } satisfies Wire);
        for (const listener of this.listeners) listener(events);
      },
      () => {
        this.channel?.postMessage({ t: "reset" } satisfies Wire);
        for (const listener of this.resetListeners) listener();
      }
    );
    this.stopWorld?.();
    this.stopWorld = hub.startWorld();
    if (promoted) {
      // The old leading tab closed: everyone reloads from this tab's copy, so nobody keeps a stale cursor.
      this.channel?.postMessage({ t: "reset" } satisfies Wire);
      for (const listener of this.resetListeners) listener();
    }
  }

  private onWire(message: Wire) {
    const hub = this.hub;
    switch (message.t) {
      case "hello":
        if (hub) this.channel?.postMessage({ t: "hello-ok", to: message.from, rid: message.rid, world: hub.world, seq: hub.seq } satisfies Wire);
        return;
      case "pull":
        if (hub) this.channel?.postMessage({ t: "pull-ok", to: message.from, rid: message.rid, events: hub.pull(message.after) } satisfies Wire);
        return;
      case "push":
        if (hub) this.channel?.postMessage({ t: "push-ok", to: message.from, rid: message.rid, results: hub.push(message.actor, message.mutations) } satisfies Wire);
        return;
      case "reset-req":
        if (hub) hub.reset(seedWorld(Date.now()));
        return;
      case "hello-ok":
        if (message.to === this.tabId) this.mirror = { world: message.world, seq: message.seq, log: [] };
        this.answer(message.to, message.rid, { world: message.world, seq: message.seq });
        return;
      case "pull-ok":
        this.answer(message.to, message.rid, message.events);
        return;
      case "push-ok":
        this.answer(message.to, message.rid, message.results);
        return;
      case "events":
        if (hub) return;
        if (this.mirror) {
          for (const event of message.events) {
            if (event.seq === this.mirror.seq + 1) {
              this.mirror = { world: applyChanges(this.mirror.world, event.changes), seq: event.seq, log: [...this.mirror.log.slice(-200), event] };
            }
          }
        }
        for (const listener of this.listeners) listener(message.events);
        return;
      case "reset":
        if (hub) return;
        this.mirror = null;
        for (const listener of this.resetListeners) listener();
        return;
    }
  }

  private answer(to: string, rid: string, value: unknown) {
    if (to !== this.tabId) return;
    const resolve = this.waiting.get(rid);
    if (resolve) {
      this.waiting.delete(rid);
      resolve(value);
    }
  }

  private ask<T>(build: (rid: string) => Wire): Promise<T> {
    const rid = uid();
    return new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.waiting.delete(rid);
        reject(new Error("No answer from the demo server."));
      }, 2_500);
      this.waiting.set(rid, (value) => {
        clearTimeout(timeout);
        resolve(value as T);
      });
      this.channel?.postMessage(build(rid));
    });
  }

  async hello() {
    await this.ready;
    if (this.hub) return { world: this.hub.world, seq: this.hub.seq };
    return this.ask<{ world: World; seq: number }>((rid) => ({ t: "hello", from: this.tabId, rid }));
  }

  async pull(after: number) {
    await this.ready;
    if (this.hub) return this.hub.pull(after);
    return this.ask<SyncEvent[] | null>((rid) => ({ t: "pull", from: this.tabId, rid, after }));
  }

  async push(actor: Actor, mutations: Mutation[]) {
    await this.ready;
    if (this.hub) return this.hub.push(actor, mutations);
    return this.ask<PushResult[]>((rid) => ({ t: "push", from: this.tabId, rid, actor, mutations }));
  }

  subscribe(onEvents: (events: SyncEvent[]) => void, onReset: () => void) {
    this.listeners.add(onEvents);
    this.resetListeners.add(onReset);
    return () => {
      this.listeners.delete(onEvents);
      this.resetListeners.delete(onReset);
    };
  }

  /** Starts the demo shop over from the sample data, in every open tab. */
  reset() {
    if (this.hub) this.hub.reset(seedWorld(Date.now()));
    else this.channel?.postMessage({ t: "reset-req" } satisfies Wire);
  }
}

let net: DemoNet | null = null;

/** The demo server link for this browser tab. Browser only. */
export function demoNet() {
  if (!net) net = new DemoNet();
  return net;
}
