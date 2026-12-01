import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueueStore } from "@shared/sync/client";
import type { Mutation } from "@shared/sync/model";

type Storage = Pick<typeof AsyncStorage, "getItem" | "setItem" | "removeItem">;

const looksLikeMutation = (m: unknown): m is Mutation =>
  typeof m === "object" && m !== null && typeof (m as Mutation).id === "string" && typeof (m as Mutation).name === "string" && typeof (m as Mutation).at === "number";

/**
 * Keeps this device's unsent changes across restarts (the SyncClient's QueueStore). Writes run one
 * after another, so the last save always wins even when saves come quickly.
 */
export function queueStore(device: string, storage: Storage = AsyncStorage): QueueStore & { flushed(): Promise<void> } {
  const key = `vm.queue.${device}`;
  let writing: Promise<void> = Promise.resolve();
  return {
    async load() {
      try {
        const list: unknown = JSON.parse((await storage.getItem(key)) ?? "[]");
        return Array.isArray(list) ? list.filter(looksLikeMutation) : [];
      } catch {
        return [];
      }
    },
    save(pending) {
      const text = pending.length ? JSON.stringify(pending) : null;
      writing = writing
        .then(() => (text ? storage.setItem(key, text) : storage.removeItem(key)))
        .catch(() => undefined); // Storage full: changes still send while the app stays open.
    },
    flushed: () => writing,
  };
}
