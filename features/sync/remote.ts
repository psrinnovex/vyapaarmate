import { inIndia, roundNear, type LatLng } from "../geo";
import { emptyWorld, type Actor, type Change, type Mutation, type SyncEvent, type Table, type World } from "./model";
import type { HubLink, PushResult } from "./hub";
import type { TeamAccess } from "../team";

/**
 * The link between a device's SyncClient and the VyapaarMate server (app/api/v2/sync).
 *
 * The server keeps one gap-free log per business. A device may follow several (a customer's
 * favourite shops, an admin's every business), so this link keeps a cursor per business and
 * hands the SyncClient a single local sequence: every event it passes on gets the next local
 * number. Rows loaded part-way through a session (opening another shop, a tracking link) arrive
 * as a local "follow" event made of puts.
 *
 * Shared by the web apps and the phone apps: only `fetch`, the stream and storage differ.
 */

export interface Scope {
  shops?: string[];
  /** Businesses by link name (/s/<slug>), resolved by the server. */
  slugs?: string[];
  directory?: boolean;
  /** Set by the link from setNear, never by screens: where the directory is looked up from. */
  near?: LatLng | null;
  mine?: boolean;
  tokens?: string[];
}

export interface Account {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: "customer" | "owner" | "staff" | "admin";
  shopId: string | null;
  /** A business's job title, or an admin's team role (features/team.ts). */
  job?: string | null;
  /** An admin's: what their role may see and do (features/team.ts). */
  access?: TeamAccess;
}

export interface Stream {
  close(): void;
}

/** What the live stream tells the link (app/api/v2/sync/stream). */
export interface StreamHandlers {
  /** A business's log moved: pull it (older servers, or an event the server could not read). */
  onHead: (shopId: string, seq: number) => void;
  /** One change as this device may see it; null when nothing in it is ours (just move on). */
  onEvent?: (shopId: string, seq: number, event: SyncEvent | null) => void;
  /** Shop rows that changed (open, closed, renamed), for the shops directory. */
  onDirectory?: (shopId: string, changes: Change[]) => void;
  /** The stream is live; `heads` says where each followed business stands. */
  onOpen: (heads?: Record<string, number>) => void;
  /** The server may have missed changes: catch up. */
  onResync?: () => void;
  onError: () => void;
}

/** Something that went wrong on this device that the team should see (System health). */
export interface LinkIssue {
  kind: "network" | "sync" | "slow";
  message: string;
  place?: string;
}

export interface RemoteOptions {
  /** "" for the website (same origin), the API origin for the phone apps. */
  base: string;
  device: string;
  /** Bearer token for the phone apps; the website uses its cookie. */
  token?: () => string | null;
  /** Opens the live stream; defaults to EventSource where it exists. */
  openStream?: (url: string, handlers: StreamHandlers) => Stream;
  /** Told when requests start failing or work again. */
  onNetwork?: (online: boolean) => void;
  /** Told who is signed in after each load. */
  onAccount?: (account: Account | null) => void;
  /** Told about problems worth reporting (repeated failures, server errors, a stream that keeps dropping). */
  onIssue?: (issue: LinkIssue) => void;
  /** Whether the screen is showing (a hidden tab or a backgrounded app skips the safety poll). */
  visible?: () => boolean;
  fetch?: typeof fetch;
}

const BUFFER = 600;
/** How often the link checks whether it should pull without being told. */
const TICK_MS = 15_000;
/** With a working stream, a safety pull this often catches anything a dropped message missed. */
const SAFETY_MS = 180_000;
/** After a change is sent, how long to wait for the stream to bring its event before pulling. */
const CONFIRM_WAIT_MS = 1_500;
/** A push answered before its event arrived: the change stays pending until the event comes. */
export const NOT_YET = Number.MAX_SAFE_INTEGER;

export class RemoteError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Seconds the server asked to wait (429). */
    readonly retryAfter = 0
  ) {
    super(message);
  }
}

function covers(scope: Scope, part: Scope) {
  return (
    (part.shops ?? []).every((id) => scope.shops?.includes(id) || scope.shops?.includes("*")) &&
    (part.slugs ?? []).every((slug) => scope.slugs?.includes(slug) || scope.shops?.includes("*")) &&
    (!part.directory || scope.directory) &&
    (!part.mine || scope.mine) &&
    (part.tokens ?? []).every((t) => scope.tokens?.includes(t))
  );
}

function merge(scope: Scope, part: Scope): Scope {
  return {
    shops: [...new Set([...(scope.shops ?? []), ...(part.shops ?? [])])],
    slugs: [...new Set([...(scope.slugs ?? []), ...(part.slugs ?? [])])],
    directory: scope.directory || part.directory,
    mine: scope.mine || part.mine,
    tokens: [...new Set([...(scope.tokens ?? []), ...(part.tokens ?? [])])]
  };
}

function putsOf(world: World): Change[] {
  const changes: Change[] = [];
  for (const table of Object.keys(world) as (keyof World)[]) {
    if (table === "history") continue;
    for (const [id, row] of Object.entries(world[table] as Record<string, unknown>)) changes.push({ table: table as Table, op: "put", id, row });
  }
  return changes;
}

export class RemoteLink implements HubLink {
  private scope: Scope;
  private near: LatLng | null = null;
  private cursors = new Map<string, number>();
  private local = 0;
  private buffer: SyncEvent[] = [];
  private listeners = new Set<(events: SyncEvent[]) => void>();
  private resetListeners = new Set<() => void>();
  private stream: Stream | null = null;
  private streamKey = "";
  private pullTimer: ReturnType<typeof setTimeout> | null = null;
  private pulling: Promise<void> | null = null;
  private again = false;
  private poll: ReturnType<typeof setInterval> | null = null;
  private streamUp = false;
  private streamDrops = 0;
  private lastPull = 0;
  private failures = 0;
  /** Loads run one after another: a follow never lands in the middle of a full load. */
  private following: Promise<void> = Promise.resolve();
  private loading: Promise<unknown> = Promise.resolve();
  /** A full load is queued and will include whatever is followed before it runs. */
  private helloWaiting = false;
  account: Account | null = null;

  constructor(
    private options: RemoteOptions,
    scope: Scope = {}
  ) {
    this.scope = scope;
  }

  // ---------- HTTP ----------

  private async call<T>(path: string, body: unknown): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json", "x-vm-device": this.options.device };
    const token = this.options.token?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    let response: Response;
    try {
      response = await (this.options.fetch ?? fetch)(`${this.options.base}${path}`, { method: "POST", headers, body: JSON.stringify(body), credentials: "include" });
    } catch (error) {
      this.options.onNetwork?.(false);
      // One failure is a phone moving between towers; three in a row is worth telling the team.
      if (++this.failures === 3) this.options.onIssue?.({ kind: "network", message: "Requests to the server keep failing", place: path });
      throw error;
    }
    this.failures = 0;
    this.options.onNetwork?.(true);
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) {
      if (response.status >= 500) this.options.onIssue?.({ kind: "network", message: `The server answered ${response.status}`, place: path });
      else if (response.status === 429) this.options.onIssue?.({ kind: "sync", message: "The server asked this device to slow down", place: path });
      const wait = Number(response.headers.get("retry-after") ?? 0);
      throw new RemoteError(response.status, data.error ?? "The server did not answer.", Number.isFinite(wait) ? wait : 0);
    }
    return data;
  }

  // ---------- HubLink ----------

  hello(): Promise<{ world: World; seq: number; actor?: Actor }> {
    this.helloWaiting = true;
    const run = this.following
      .catch(() => undefined)
      .then(() => {
        this.helloWaiting = false;
        return this.load();
      });
    this.loading = run.catch(() => undefined);
    return run;
  }

  private async load(): Promise<{ world: World; seq: number; actor?: Actor }> {
    const result = await this.call<{ world: World; heads: Record<string, number>; account: Account | null }>("/api/v2/sync/snapshot", { ...this.scope, near: this.near });
    this.cursors = new Map(Object.entries(result.heads));
    this.account = result.account;
    this.options.onAccount?.(result.account);
    this.local += 1;
    this.buffer = [];
    this.openStream();
    return { world: { ...emptyWorld(), ...result.world }, seq: this.local, actor: this.actor() };
  }

  /** The actor the shared rules check on this device, from the signed-in account. */
  actor(): Actor {
    const a = this.account;
    if (!a) return { role: "customer", shopId: null, device: this.options.device, phone: null, account: null };
    return {
      role: a.role === "staff" ? "owner" : a.role,
      shopId: a.role === "owner" || a.role === "staff" ? a.shopId : null,
      device: this.options.device,
      phone: a.phone,
      // Someone signed in with an email code owns their orders through the account.
      account: a.id,
      name: a.name
    };
  }

  async pull(after: number): Promise<SyncEvent[] | null> {
    await this.catchUp();
    if (after >= this.local) return [];
    const first = this.buffer[0];
    if (!first || first.seq > after + 1) return null;
    return this.buffer.filter((event) => event.seq > after);
  }

  async push(_actor: Actor, mutations: Mutation[]): Promise<PushResult[]> {
    const { results } = await this.call<{ results: (PushResult & { shopId?: string })[] }>("/api/v2/sync/push", { mutations });
    const unfollowed = new Set<string>();
    for (const result of results) if (result.ok && result.shopId && !this.cursors.has(result.shopId)) unfollowed.add(result.shopId);
    // A change to a business this device did not follow yet (a new registration): load it first.
    if (unfollowed.size) await this.follow({ shops: [...unfollowed] }).catch(() => undefined);
    // The stream brings the events of these changes in a moment; pull only if it hasn't by then.
    const behind = () => results.some((r) => r.ok && r.shopId && r.seq !== undefined && (this.cursors.get(r.shopId) ?? 0) < r.seq);
    if (behind()) {
      if (this.streamUp) setTimeout(() => behind() && this.schedulePull(0), CONFIRM_WAIT_MS);
      else this.schedulePull(0);
    }
    return results.map((result) => {
      if (!result.ok || !result.shopId || result.seq === undefined) return result;
      const cursor = this.cursors.get(result.shopId) ?? 0;
      return { ...result, seq: cursor >= result.seq ? this.local : NOT_YET };
    });
  }

  subscribe(onEvents: (events: SyncEvent[]) => void, onReset: () => void) {
    this.listeners.add(onEvents);
    this.resetListeners.add(onReset);
    return () => {
      this.listeners.delete(onEvents);
      this.resetListeners.delete(onReset);
    };
  }

  // ---------- Following ----------

  /** Adds businesses, the directory, the signed-in person's orders or tracking links to what this device loads. */
  follow(part: Scope): Promise<void> {
    // Wait for a full load already running (not one queued after this follow, which includes it).
    const running = this.loading;
    this.following = this.following.catch(() => undefined).then(async () => {
      await running;
      if (covers(this.scope, part)) return;
      const fresh: Scope = {
        shops: (part.shops ?? []).filter((id) => !this.scope.shops?.includes(id)),
        slugs: (part.slugs ?? []).filter((slug) => !this.scope.slugs?.includes(slug)),
        directory: part.directory && !this.scope.directory,
        near: this.near,
        mine: part.mine && !this.scope.mine,
        tokens: (part.tokens ?? []).filter((t) => !this.scope.tokens?.includes(t))
      };
      this.scope = merge(this.scope, part);
      // Not started, or a full load is queued: it loads the whole scope, this part included.
      if (!this.listeners.size || this.helloWaiting) return;
      const result = await this.call<{ world: World; heads: Record<string, number> }>("/api/v2/sync/snapshot", fresh);
      for (const [shopId, seq] of Object.entries(result.heads)) if (!this.cursors.has(shopId)) this.cursors.set(shopId, seq);
      this.emit([{ seq: 0, id: `follow-${this.local + 1}`, shopId: "", kind: "sync.follow", summary: "", changes: putsOf(result.world), at: Date.now(), by: "", mutationId: null }]);
      this.openStream();
      // Resolve after the client has applied the rows (it receives on the next task).
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return this.following;
  }

  /**
   * Where this customer is, rounded to about 1 km before it leaves the device (features/geo). The
   * directory then holds the businesses whose reach covers that place; a new place loads its shops
   * and moves the live stream. Shops loaded for an earlier place stay, and screens filter by reach.
   */
  setNear(place: LatLng | null) {
    const next = place && inIndia(place) ? roundNear(place) : null;
    if (next?.lat === this.near?.lat && next?.lng === this.near?.lng) return Promise.resolve();
    this.near = next;
    this.following = this.following.catch(() => undefined).then(async () => {
      await this.loading;
      // Not started, or a full load is queued: that load sends the new place.
      if (!this.listeners.size || this.helloWaiting) return;
      if (!this.scope.directory || !this.near) {
        this.openStream();
        return;
      }
      const result = await this.call<{ world: World; heads: Record<string, number> }>("/api/v2/sync/snapshot", { directory: true, near: this.near });
      this.emit([{ seq: 0, id: `near-${this.local + 1}-${Date.now()}`, shopId: "", kind: "sync.follow", summary: "", changes: putsOf(result.world), at: Date.now(), by: "", mutationId: null }]);
      this.openStream();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return this.following;
  }

  /** Signs out or switches account: forget everything and load again. */
  restart(scope: Scope = {}) {
    this.scope = scope;
    this.cursors.clear();
    this.buffer = [];
    for (const listener of this.resetListeners) listener();
  }

  // ---------- Catching up ----------

  private emit(events: SyncEvent[]) {
    if (!events.length) return;
    const numbered = events.map((event) => ({ ...event, seq: ++this.local }));
    this.buffer.push(...numbered);
    if (this.buffer.length > BUFFER) this.buffer.splice(0, this.buffer.length - BUFFER);
    for (const listener of this.listeners) listener(numbered);
  }

  schedulePull(ms = 40) {
    if (this.pullTimer) return;
    this.pullTimer = setTimeout(() => {
      this.pullTimer = null;
      void this.catchUp().catch(() => undefined);
    }, ms);
  }

  /** Pulls every followed business up to its head. Calls made meanwhile run once more after. */
  catchUp(): Promise<void> {
    if (this.pulling) {
      this.again = true;
      return this.pulling;
    }
    this.pulling = (async () => {
      try {
        do {
          this.again = false;
          await this.following.catch(() => undefined);
          if (!this.cursors.size) return;
          const result = await this.call<{ shops: Record<string, { events: SyncEvent[]; head: number; reset?: boolean; more?: boolean }> }>("/api/v2/sync/pull", {
            cursors: Object.fromEntries(this.cursors),
            tokens: this.scope.tokens ?? []
          });
          const out: SyncEvent[] = [];
          let reset = false;
          let more = false;
          for (const [shopId, answer] of Object.entries(result.shops)) {
            if (answer.reset) reset = true;
            if (answer.more) more = true;
            const cursor = this.cursors.get(shopId) ?? 0;
            // Each business's events stay in their own order; businesses don't depend on each other.
            out.push(...answer.events.filter((e) => e.seq > cursor));
            this.cursors.set(shopId, Math.max(cursor, answer.head));
          }
          this.lastPull = Date.now();
          if (reset) {
            for (const listener of this.resetListeners) listener();
            return;
          }
          this.emit(out);
          if (more) this.again = true;
        } while (this.again);
      } finally {
        this.pulling = null;
      }
    })();
    return this.pulling;
  }

  // ---------- Live stream ----------

  /** A change the stream brought: applied at once when it is the next one, else a pull fills the gap. */
  private streamed(shopId: string, seq: number, event: SyncEvent | null) {
    const cursor = this.cursors.get(shopId);
    if (cursor === undefined) {
      // An admin hears about businesses registered after loading.
      if (this.scope.shops?.includes("*")) void this.follow({ shops: [shopId] }).then(() => this.schedulePull());
      return;
    }
    if (seq <= cursor) return;
    if (seq !== cursor + 1) {
      this.schedulePull();
      return;
    }
    this.cursors.set(shopId, seq);
    if (event) this.emit([event]);
  }

  /** Shop rows that changed in the directory (shops this device does not follow): quietly applied. */
  private directoryChange(shopId: string, changes: Change[]) {
    if (this.cursors.has(shopId) || !changes.length) return;
    this.emit([{ seq: 0, id: `dir-${shopId}-${Date.now()}`, shopId: "", kind: "sync.follow", summary: "", changes, at: Date.now(), by: "", mutationId: null }]);
  }

  private openStream() {
    const all = this.scope.shops?.includes("*");
    const shops = [...this.cursors.keys()].sort();
    const tokens = [...(this.scope.tokens ?? [])].sort().slice(0, 20);
    const directory = !!this.scope.directory && !!this.near && !all;
    const params = new URLSearchParams({ v: "2", device: this.options.device });
    if (all) params.set("all", "1");
    else if (shops.length) params.set("shops", shops.join(","));
    if (tokens.length) params.set("tokens", tokens.join(","));
    if (directory && this.near) {
      params.set("dir", "1");
      params.set("near", `${this.near.lat},${this.near.lng}`);
    }
    const key = all || shops.length || directory ? params.toString() : "";
    if (key === this.streamKey && this.stream) return;
    this.stream?.close();
    this.streamKey = key;
    this.stream = null;
    this.streamUp = false;
    if (!key) return;
    const url = `${this.options.base}/api/v2/sync/stream?${key}`;
    const open = this.options.openStream ?? browserStream;
    this.stream = open(url, {
      onHead: (shopId, seq) => {
        if (seq > (this.cursors.get(shopId) ?? 0)) this.schedulePull();
        if (all && !this.cursors.has(shopId)) void this.follow({ shops: [shopId] }).then(() => this.schedulePull());
      },
      onEvent: (shopId, seq, event) => this.streamed(shopId, seq, event),
      onDirectory: (shopId, changes) => this.directoryChange(shopId, changes),
      onOpen: (heads) => {
        this.streamUp = true;
        this.streamDrops = 0;
        this.options.onNetwork?.(true);
        // Pull only when something moved while the stream was closed.
        if (!heads || Object.entries(heads).some(([shopId, seq]) => seq > (this.cursors.get(shopId) ?? 0))) this.schedulePull(0);
      },
      onResync: () => this.schedulePull(0),
      onError: () => {
        this.streamUp = false;
        this.streamDrops += 1;
        if (this.streamDrops === 4) this.options.onIssue?.({ kind: "sync", message: "Live updates keep dropping on this device", place: "/api/v2/sync/stream" });
        // Streams end every few minutes and reconnect: only a second failure in a row means offline.
        if (this.streamDrops >= 2) this.options.onNetwork?.(false);
      }
    });
    // Without a working stream, pull every tick; with one, a safety pull now and then. A hidden
    // screen doesn't pull at all (it catches up the moment it shows again).
    this.poll ??= setInterval(() => {
      if (this.options.visible && !this.options.visible()) return;
      if (!this.streamUp || Date.now() - this.lastPull > SAFETY_MS) this.schedulePull(0);
    }, TICK_MS);
  }

  close() {
    this.stream?.close();
    this.stream = null;
    this.streamKey = "";
    this.streamUp = false;
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }
}

function browserStream(url: string, handlers: StreamHandlers): Stream {
  if (typeof EventSource === "undefined") return { close: () => undefined };
  const source = new EventSource(url, { withCredentials: true });
  const on = (name: string, handle: (data: never) => void) =>
    source.addEventListener(name, (event) => {
      try {
        handle(JSON.parse((event as MessageEvent<string>).data) as never);
      } catch {
        // ignore a malformed message
      }
    });
  on("head", (d: { shopId: string; seq: number }) => handlers.onHead(d.shopId, d.seq));
  on("ev", (d: { s: string; q: number; e: SyncEvent | null }) => handlers.onEvent?.(d.s, d.q, d.e));
  on("dir", (d: { s: string; c: Change[] }) => handlers.onDirectory?.(d.s, d.c));
  on("ready", (d: { heads?: Record<string, number> }) => handlers.onOpen(d.heads));
  on("resync", () => handlers.onResync?.());
  source.onerror = () => handlers.onError();
  return { close: () => source.close() };
}
