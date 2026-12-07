import { readOps, resetOps, setOps } from "./ops-store";

const mockSaved = new Map<string, string>();
jest.mock("@/sync", () => ({
  prefs: {
    get: async (key: string) => mockSaved.get(key) ?? null,
    set: async (key: string, value: string) => void mockSaved.set(key, value),
  },
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("this phone's shop notes", () => {
  beforeEach(() => {
    resetOps();
    mockSaved.clear();
  });

  it("keeps a change made before the mockSaved copy arrived", async () => {
    mockSaved.set("shop-ops.s1", JSON.stringify({ notes: { c1: "Extra chutney" } }));
    setOps("s1", (s) => ({ tips: [...s.tips, "stock"] }));
    await flush();
    expect(readOps("s1").notes).toEqual({ c1: "Extra chutney" });
    expect(readOps("s1").tips).toEqual(["stock"]);
    expect(JSON.parse(mockSaved.get("shop-ops.s1") as string).tips).toEqual(["stock"]);
  });

  it("keeps each shop apart", async () => {
    readOps("a");
    readOps("b");
    await flush();
    setOps("a", () => ({ closed: { day: "2026-11-26", at: 1 } }));
    expect(readOps("b").closed).toBeNull();
    expect(JSON.parse(mockSaved.get("shop-ops.a") as string).closed.day).toBe("2026-11-26");
  });
});
