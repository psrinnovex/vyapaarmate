import {
  applyChanges,
  emptyWorld,
  MutationError,
  runMutation,
  type Actor,
  type Mutation,
  type MutationArgs,
  type MutationName,
  type SyncEvent,
  type World
} from "./model";
import type { HubLink } from "./hub";

/**
 * VyapaarSync client: one per device (a phone, a counter computer, a customer's browser).
 *
 * - Reads come from `view`: the confirmed log state with this device's unconfirmed changes on top.
 * - A change is applied locally at once, queued, and pushed with its mutation id. The server
 *   applies each id once, so retries after a bad network are safe.
 * - Events carry a sequence number. A gap means something was missed: the client pulls from its
 *   cursor before applying more. While offline, changes wait in the queue and send on reconnect.
 */

export type NetStatus = "connecting" | "live" | "syncing" | "offline";

export interface Notice {
  id: string;
  tone: "error" | "info" | "success";
  text: string;
  at: number;
}

export interface Snapshot {
  ready: boolean;
  device: string;
  status: NetStatus;
  world: World;
  pending: Mutation[];
  cursor: number;
  lastRoundTrip: number | null;
  flashes: Record<string, number>;
  notices: Notice[];
  recent: SyncEvent[];
}

export type MutateResult = { ok: true; id: string } | { ok: false; error: string };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
    : Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);

export const serverSnapshot: Snapshot = {
  ready: false,
  device: "server",
  status: "connecting",
  world: emptyWorld(),
  pending: [],
  cursor: 0,
  lastRoundTrip: null,
  flashes: {},
  notices: [],
  recent: []
};

/** Keeps a device's unsent changes across reloads (localStorage on the web, AsyncStorage in the apps). */
export interface QueueStore {
  load(): Mutation[] | Promise<Mutation[]>;
  save(pending: Mutation[]): void;
}

export class SyncClient {
  actor: Actor;
  private link: HubLink;
  private confirmed: World = emptyWorld();
  private cursor = 0;
  private pending: Mutation[] = [];
  private sent = new Map<string, number>();
  private online = true;
  private inflight = false;
  private pulling = false;
  private started = false;
  private latency: () => number;
  private listeners = new Set<() => void>();
  private eventListeners = new Set<(event: SyncEvent, own: boolean) => void>();
  private snap: Snapshot;
  private store: QueueStore | null;
  private saved: Mutation[] = [];

  constructor(options: { link: HubLink; actor: Actor; latency?: () => number; store?: QueueStore }) {
    this.link = options.link;
    this.actor = options.actor;
    this.latency = options.latency ?? (() => 70 + Math.random() * 140);
    this.store = options.store ?? null;
    this.snap = { ...serverSnapshot, device: options.actor.device };
  }

  start() {
    if (this.started) return;
    this.started = true;
    if (this.store) {
      void Promise.resolve(this.store.load())
        .catch(() => [] as Mutation[])
        .then((queued) => {
          const known = new Set(this.pending.map((m) => m.id));
          this.pending = [...queued.filter((m) => !known.has(m.id)), ...this.pending];
          this.saved = this.pending;
          this.connect();
        });
      return;
    }
    this.connect();
  }

  private connect() {
    this.link.subscribe(
      (events) => {
        const delay = this.latency();
        setTimeout(() => this.receive(events), delay);
      },
      () => void this.reload()
    );
    void this.reload();
  }

  private async reload() {
    this.update({ status: this.online ? "connecting" : "offline" });
    try {
      const { world, seq, actor } = await this.link.hello();
      if (actor) this.actor = actor;
      this.confirmed = world;
      this.cursor = seq;
      this.sent.clear();
      this.publish({ ready: true, status: this.online ? "live" : "offline" });
      void this.flush();
    } catch {
      setTimeout(() => void this.reload(), 1_000);
    }
  }

  getSnapshot = () => this.snap;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Called for every confirmed event; `own` is true when this device made the change. */
  onEvent(listener: (event: SyncEvent, own: boolean) => void) {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  mutate<N extends MutationName>(name: N, args: MutationArgs[N]): MutateResult {
    const mutation = { id: uid(), name, args, at: Date.now() } as Mutation;
    try {
      // Check the rules here first, so a mistake is explained at once instead of after a round trip.
      runMutation(this.snap.world, mutation, this.actor, mutation.at);
    } catch (error) {
      if (error instanceof MutationError) {
        this.notify("error", error.message);
        return { ok: false, error: error.message };
      }
      throw error;
    }
    this.pending = [...this.pending, mutation];
    this.publish({});
    void this.flush();
    return { ok: true, id: mutation.id };
  }

  setOnline(online: boolean) {
    if (this.online === online) return;
    this.online = online;
    if (!online) {
      this.update({ status: "offline" });
      return;
    }
    this.update({ status: "syncing" });
    void this.catchUp().then(() => this.flush());
  }

  setLatency(ms: number | (() => number)) {
    this.latency = typeof ms === "number" ? () => ms : ms;
  }

  dismiss(id: string) {
    this.update({ notices: this.snap.notices.filter((n) => n.id !== id) });
  }

  notify(tone: Notice["tone"], text: string) {
    const notice: Notice = { id: uid(), tone, text, at: Date.now() };
    this.update({ notices: [...this.snap.notices.slice(-3), notice] });
    setTimeout(() => this.dismiss(notice.id), tone === "error" ? 6_000 : 4_000);
  }

  private async flush() {
    if (!this.online || this.inflight || !this.snap.ready) return;
    const batch = this.pending.filter((m) => !this.sent.has(m.id));
    if (!batch.length) return;
    this.inflight = true;
    const started = Date.now();
    try {
      await sleep(this.latency());
      if (!this.online) throw new Error("offline");
      const results = await this.link.push(this.actor, batch);
      await sleep(this.latency());
      for (const result of results) {
        if (result.ok && result.seq !== undefined) this.sent.set(result.mutationId, result.seq);
        else {
          this.pending = this.pending.filter((m) => m.id !== result.mutationId);
          this.notify("error", result.error ?? "That change was not saved.");
        }
      }
      this.settle();
      this.publish({ lastRoundTrip: Date.now() - started });
    } catch {
      // Network trouble: everything stays queued and is retried.
      setTimeout(() => void this.flush(), 1_500);
    } finally {
      this.inflight = false;
    }
    if (this.pending.some((m) => !this.sent.has(m.id))) void this.flush();
  }

  /** Drops queued changes the log has now confirmed. */
  private settle() {
    this.pending = this.pending.filter((m) => {
      const seq = this.sent.get(m.id);
      return seq === undefined || seq > this.cursor;
    });
    for (const [id, seq] of this.sent) if (seq <= this.cursor) this.sent.delete(id);
  }

  private async catchUp() {
    if (this.pulling) return;
    this.pulling = true;
    try {
      const events = await this.link.pull(this.cursor);
      await sleep(this.latency());
      if (events === null) {
        await this.reload();
        return;
      }
      this.apply(events);
      if (this.online) this.update({ status: "live" });
    } catch {
      setTimeout(() => void this.catchUp(), 1_500);
    } finally {
      this.pulling = false;
    }
  }

  private receive(events: SyncEvent[]) {
    if (!this.online || !this.snap.ready) return;
    const first = events[0];
    if (first && first.seq > this.cursor + 1) {
      void this.catchUp();
      return;
    }
    this.apply(events);
  }

  private apply(events: SyncEvent[]) {
    let changed = false;
    const flashes: Record<string, number> = {};
    const now = Date.now();
    for (const [id, at] of Object.entries(this.snap.flashes)) if (now - at < 2_500) flashes[id] = at;
    const recent = [...this.snap.recent];
    const mine = new Set(this.pending.map((m) => m.id));
    const fresh: { event: SyncEvent; own: boolean }[] = [];
    for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
      if (event.seq <= this.cursor) continue;
      if (event.seq !== this.cursor + 1) break;
      this.confirmed = applyChanges(this.confirmed, event.changes);
      this.cursor = event.seq;
      changed = true;
      // Rows loaded on the way (another shop opened) are not news: no flash, no alerts.
      if (event.kind === "sync.follow") continue;
      const own = event.mutationId !== null && mine.has(event.mutationId);
      if (event.mutationId) this.sent.set(event.mutationId, event.seq);
      if (!own) for (const change of event.changes) flashes[change.id] = now;
      recent.push(event);
      fresh.push({ event, own });
    }
    if (!changed) return;
    this.settle();
    this.publish({ flashes, recent: recent.slice(-40) });
    for (const { event, own } of fresh) for (const listener of this.eventListeners) listener(event, own);
  }

  private publish(patch: Partial<Snapshot>) {
    let world = this.confirmed;
    for (const mutation of this.pending) {
      try {
        world = applyChanges(world, runMutation(world, mutation, this.actor, mutation.at).changes);
      } catch {
        // The log moved on; the server will accept or refuse this change.
      }
    }
    this.snap = { ...this.snap, ...patch, world, pending: this.pending, cursor: this.cursor };
    if (this.store && this.saved !== this.pending) {
      this.saved = this.pending;
      this.store.save(this.pending);
    }
    for (const listener of this.listeners) listener();
  }

  private update(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const listener of this.listeners) listener();
  }
}
