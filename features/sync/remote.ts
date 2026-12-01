import { emptyWorld, type Actor, type Change, type Mutation, type SyncEvent, type Table, type World } from "./model";
import type { HubLink, PushResult } from "./hub";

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
}

export interface Stream {
  close(): void;
}

export interface RemoteOptions {
  /** "" for the website (same origin), the API origin for the phone apps. */
  base: string;
  device: string;
  /** Bearer token for the phone apps; the website uses its cookie. */
  token?: () => string | null;
  /** Opens the live stream; defaults to EventSource where it exists. */
  openStream?: (url: string, handlers: { onHead: (shopId: string, seq: number) => void; onOpen: () => void; onError: () => void }) => Stream;
  /** Told when requests start failing or work again. */
  onNetwork?: (online: boolean) => void;
  /** Told who is signed in after each load. */
  onAccount?: (account: Account | null) => void;
  fetch?: typeof fetch;
}

const BUFFER = 600;
const POLL_MS = 30_000;
/** A push answered before its event arrived: the change stays pending until the event comes. */
export const NOT_YET = Number.MAX_SAFE_INTEGER;

export class RemoteError extends Error {
  constructor(
    readonly status: number,
    message: string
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
      throw error;
    }
    this.options.onNetwork?.(true);
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) throw new RemoteError(response.status, data.error ?? "The server did not answer.");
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
    const result = await this.call<{ world: World; heads: Record<string, number>; account: Account | null }>("/api/v2/sync/snapshot", this.scope);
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
    if (!a) return { role: "customer", shopId: null, device: this.options.device, phone: null };
    return {
      role: a.role === "staff" ? "owner" : a.role,
      shopId: a.role === "owner" || a.role === "staff" ? a.shopId : null,
      device: this.options.device,
      phone: a.phone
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
    this.schedulePull(0);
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

  private openStream() {
    const all = this.scope.shops?.includes("*");
    const shops = [...this.cursors.keys()].sort();
    const key = all ? "*" : shops.join(",");
    if (key === this.streamKey && this.stream) return;
    this.stream?.close();
    this.streamKey = key;
    this.stream = null;
    if (!key) return;
    const url = `${this.options.base}/api/v2/sync/stream?${all ? "all=1" : `shops=${encodeURIComponent(shops.join(","))}`}`;
    const open = this.options.openStream ?? browserStream;
    this.stream = open(url, {
      onHead: (shopId, seq) => {
        if (seq > (this.cursors.get(shopId) ?? 0)) this.schedulePull();
        // An admin hears about businesses registered after loading.
        if (all && !this.cursors.has(shopId)) void this.follow({ shops: [shopId] }).then(() => this.schedulePull());
      },
      onOpen: () => {
        this.options.onNetwork?.(true);
        this.schedulePull(0);
      },
      onError: () => this.options.onNetwork?.(false)
    });
    // Belt and braces: a slow poll in case the stream is blocked by a network in between.
    this.poll ??= setInterval(() => this.schedulePull(0), POLL_MS);
  }

  close() {
    this.stream?.close();
    this.stream = null;
    this.streamKey = "";
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }
}

function browserStream(url: string, handlers: { onHead: (shopId: string, seq: number) => void; onOpen: () => void; onError: () => void }): Stream {
  if (typeof EventSource === "undefined") return { close: () => undefined };
  const source = new EventSource(url, { withCredentials: true });
  source.addEventListener("head", (event) => {
    try {
      const { shopId, seq } = JSON.parse((event as MessageEvent<string>).data) as { shopId: string; seq: number };
      handlers.onHead(shopId, seq);
    } catch {
      // ignore a malformed message
    }
  });
  source.addEventListener("ready", () => handlers.onOpen());
  source.onerror = () => handlers.onError();
  return { close: () => source.close() };
}
