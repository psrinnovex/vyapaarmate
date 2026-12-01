import type { Mutation } from "@shared/sync/model";
import { queueStore } from "./queue";

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      data.delete(key);
    }),
  };
}

const change = (id: string): Mutation => ({ id, name: "shop.open", args: { shopId: "s_sai", open: true }, at: 1 }) as Mutation;

describe("queueStore", () => {
  it("keeps unsent changes across a restart", async () => {
    const storage = memory();
    const store = queueStore("dev1", storage);
    store.save([change("a"), change("b")]);
    await store.flushed();
    const again = queueStore("dev1", storage);
    expect((await again.load()).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("removes the key when the queue empties", async () => {
    const storage = memory();
    const store = queueStore("dev1", storage);
    store.save([change("a")]);
    store.save([]);
    await store.flushed();
    expect(storage.data.has("vm.queue.dev1")).toBe(false);
  });

  it("writes in order, so the last save wins", async () => {
    const storage = memory();
    let release: () => void = () => undefined;
    storage.setItem.mockImplementationOnce(
      (key: string, value: string) =>
        new Promise<void>((resolve) => {
          release = () => {
            storage.data.set(key, value);
            resolve();
          };
        })
    );
    const store = queueStore("dev1", storage);
    store.save([change("old")]);
    store.save([change("new")]);
    await new Promise((resolve) => setTimeout(resolve, 0)); // the first write has started
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    release();
    await store.flushed();
    expect(JSON.parse(storage.data.get("vm.queue.dev1")!)[0].id).toBe("new");
  });

  it("keeps each device's queue apart", async () => {
    const storage = memory();
    queueStore("one", storage).save([change("a")]);
    const two = queueStore("two", storage);
    await queueStore("one", storage).flushed();
    expect(await two.load()).toEqual([]);
  });

  it("ignores damaged storage", async () => {
    const storage = memory();
    storage.data.set("vm.queue.dev1", "{not json");
    expect(await queueStore("dev1", storage).load()).toEqual([]);
    storage.data.set("vm.queue.dev1", JSON.stringify([{ nope: 1 }, change("ok")]));
    expect((await queueStore("dev1", storage).load()).map((m) => m.id)).toEqual(["ok"]);
  });

  it("survives a full disk", async () => {
    const storage = memory();
    storage.setItem.mockRejectedValueOnce(new Error("full"));
    const store = queueStore("dev1", storage);
    store.save([change("a")]);
    await expect(store.flushed()).resolves.toBeUndefined();
    store.save([change("b")]);
    await store.flushed();
    expect(JSON.parse(storage.data.get("vm.queue.dev1")!)[0].id).toBe("b");
  });
});
