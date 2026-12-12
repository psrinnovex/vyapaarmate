import { Client } from "pg";
import { databaseUrl, pool } from "./db";
import { pgConfig } from "./db-url";
import type { EventRow } from "./sync/service";

/**
 * Tells open streams what changed, as it commits. Each server instance keeps one Postgres
 * connection that LISTENs on "vm_event" (sent by every committed change, see notifyPayload). When
 * a business's log moves, the instance reads that one event once and hands it to every stream it
 * serves for that business; each stream shapes it for its viewer and sends it straight down. So a
 * change seen by a thousand phones costs one database read per instance, not a thousand pulls.
 *
 * It needs a direct (session) connection: set VM_DATABASE_DIRECT_URL when VM_DATABASE_URL goes
 * through a transaction pooler.
 */

export interface LiveListener {
  /** One committed event of a followed business; `row` is null when it could not be read (pull instead). */
  event(shopId: string, seq: number, row: EventRow | null, flags: string): void;
  /** The link to the database dropped, so events may have been missed: catch up. */
  drop(): void;
}

export interface LiveScope {
  shops: string[] | "*";
  /** Also told about any business whose shop row changed (open or closed, name, logo): the directory. */
  directory?: boolean;
}

const EVENT_COLUMNS = "shop_id, seq, id, kind, summary, changes, audience, at, by_device, mutation_id";

class LiveHub {
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private byShop = new Map<string, Set<LiveListener>>();
  private everything = new Set<LiveListener>();
  private directory = new Set<LiveListener>();
  /** Per business, the events being read, so they are handed on in order. */
  private chains = new Map<string, Promise<void>>();
  private listeners = 0;

  /** Streams open on this instance right now. */
  get open() {
    return this.listeners;
  }

  private notified(payload: string) {
    const [shopId, seqText, flags = ""] = payload.split(":");
    const seq = Number(seqText);
    if (!shopId || !Number.isFinite(seq)) return;
    const targets = new Set<LiveListener>([...(this.byShop.get(shopId) ?? []), ...this.everything, ...(flags.includes("s") ? this.directory : [])]);
    if (!targets.size) return;
    const previous = this.chains.get(shopId) ?? Promise.resolve();
    const next = previous.then(async () => {
      const row = await readEvent(shopId, seq);
      for (const listener of targets) {
        try {
          listener.event(shopId, seq, row, flags);
        } catch {
          // One broken stream never stops the others.
        }
      }
    });
    this.chains.set(shopId, next);
    void next.finally(() => {
      if (this.chains.get(shopId) === next) this.chains.delete(shopId);
    });
  }

  private async connect() {
    if (this.client) return;
    this.connecting ??= (async () => {
      const client = new Client(pgConfig(process.env.VM_DATABASE_DIRECT_URL || databaseUrl()));
      client.on("notification", (message) => this.notified(message.payload ?? ""));
      const drop = () => {
        if (this.client !== client) return;
        this.client = null;
        client.end().catch(() => undefined);
        // Anything committed while the link was down was not heard: every stream catches up.
        for (const listener of this.all()) {
          try {
            listener.drop();
          } catch {
            // ignore
          }
        }
        if (this.listeners > 0) setTimeout(() => void this.connect().catch(() => undefined), 1_000);
      };
      client.on("error", drop);
      client.on("end", drop);
      await client.connect();
      await client.query("LISTEN vm_event");
      this.client = client;
    })().finally(() => {
      this.connecting = null;
    });
    await this.connecting;
  }

  private all() {
    const set = new Set<LiveListener>([...this.everything, ...this.directory]);
    for (const listeners of this.byShop.values()) for (const listener of listeners) set.add(listener);
    return set;
  }

  async subscribe(scope: LiveScope, listener: LiveListener) {
    if (scope.shops === "*") this.everything.add(listener);
    else for (const shopId of scope.shops) this.byShop.set(shopId, (this.byShop.get(shopId) ?? new Set()).add(listener));
    if (scope.directory) this.directory.add(listener);
    this.listeners += 1;
    let done = false;
    const unsubscribe = () => {
      if (done) return;
      done = true;
      this.listeners -= 1;
      this.everything.delete(listener);
      this.directory.delete(listener);
      if (scope.shops !== "*")
        for (const shopId of scope.shops) {
          const set = this.byShop.get(shopId);
          set?.delete(listener);
          if (set && !set.size) this.byShop.delete(shopId);
        }
    };
    try {
      await this.connect();
    } catch (error) {
      unsubscribe();
      throw error;
    }
    return unsubscribe;
  }
}

/** The event as stored; null when it can't be read (the stream then asks the device to pull). */
async function readEvent(shopId: string, seq: number): Promise<EventRow | null> {
  try {
    const { rows } = await pool().query(`SELECT ${EVENT_COLUMNS} FROM vm.event WHERE shop_id = $1 AND seq = $2`, [shopId, seq]);
    return (rows[0] as EventRow | undefined) ?? null;
  } catch {
    return null;
  }
}

declare global {
  var __vmLive: LiveHub | undefined;
}

export const live = () => (globalThis.__vmLive ??= new LiveHub());
