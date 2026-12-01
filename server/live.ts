import { Client } from "pg";
import { databaseUrl } from "./db";

/**
 * Tells open streams when a business's log moves. Each server instance keeps one Postgres
 * connection that LISTENs on "vm_event" (sent by every committed change) and fans the news out to
 * the streams it serves. It needs a direct (session) connection: set VM_DATABASE_DIRECT_URL when
 * VM_DATABASE_URL goes through a transaction pooler.
 */

type Listener = (shopId: string, seq: number) => void;

class LiveHub {
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private byShop = new Map<string, Set<Listener>>();
  private everything = new Set<Listener>();

  private async connect() {
    if (this.client) return;
    this.connecting ??= (async () => {
      const client = new Client({ connectionString: process.env.VM_DATABASE_DIRECT_URL || databaseUrl() });
      client.on("notification", (message) => {
        const [shopId, seq] = (message.payload ?? "").split(":");
        if (!shopId || !seq) return;
        for (const listener of this.byShop.get(shopId) ?? []) listener(shopId, Number(seq));
        for (const listener of this.everything) listener(shopId, Number(seq));
      });
      const drop = () => {
        if (this.client !== client) return;
        this.client = null;
        client.end().catch(() => undefined);
        // Streams reconnect on their own; reconnect here when anyone is still listening.
        if (this.byShop.size || this.everything.size) setTimeout(() => void this.connect().catch(() => undefined), 1_000);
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

  async subscribe(shops: string[] | "*", listener: Listener) {
    if (shops === "*") this.everything.add(listener);
    else for (const shopId of shops) this.byShop.set(shopId, (this.byShop.get(shopId) ?? new Set()).add(listener));
    await this.connect();
    return () => {
      if (shops === "*") this.everything.delete(listener);
      else
        for (const shopId of shops) {
          const set = this.byShop.get(shopId);
          set?.delete(listener);
          if (set && !set.size) this.byShop.delete(shopId);
        }
    };
  }
}

declare global {
  var __vmLive: LiveHub | undefined;
}

export const live = () => (globalThis.__vmLive ??= new LiveHub());
