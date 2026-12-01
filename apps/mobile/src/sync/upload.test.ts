import { sendMedia, UploadError, type UploadDeps } from "./upload";

const photo = { uri: "file:///shop.webp", type: "image/webp", name: "shop.webp" };
const blob = { size: 1234, type: "image/webp" } as Blob;

function deps(overrides: Partial<UploadDeps> = {}) {
  const calls: string[] = [];
  const base: UploadDeps = {
    read: jest.fn(async () => blob),
    sleep: jest.fn(async () => undefined),
    call: jest.fn(async <T,>(path: string, body: unknown) => {
      calls.push(path);
      if (path === "/api/v2/media") {
        expect(body).toMatchObject({ purpose: "item", shopId: "s_sai", contentType: "image/webp", bytes: 1234 });
        return { id: "m_0123456789abcdef", upload: { url: "https://storage/put?sig=1", method: "PUT", headers: { "Content-Type": "image/webp" } } } as T;
      }
      return { id: "m_0123456789abcdef", ref: "m_0123456789abcdef.1280x853.8a6b4c" } as T;
    }) as UploadDeps["call"],
    put: jest.fn(async (_url, _headers, _body, onProgress) => {
      onProgress(0.5);
      onProgress(1);
    }),
  };
  return { deps: { ...base, ...overrides }, calls };
}

describe("sendMedia", () => {
  it("asks for a slot, uploads, then marks it done", async () => {
    const { deps: d, calls } = deps();
    const progress: number[] = [];
    const done = await sendMedia(photo, { purpose: "item", shopId: "s_sai", onProgress: (p) => progress.push(p.value) }, d);
    expect(done.ref).toBe("m_0123456789abcdef.1280x853.8a6b4c");
    expect(calls).toEqual(["/api/v2/media", "/api/v2/media/m_0123456789abcdef/done"]);
    expect(d.put).toHaveBeenCalledWith("https://storage/put?sig=1", { "Content-Type": "image/webp" }, blob, expect.any(Function), undefined);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress.at(-1)).toBe(1);
  });

  it("retries a dropped connection, waiting longer each time", async () => {
    let tries = 0;
    const { deps: d } = deps({
      put: jest.fn(async () => {
        tries += 1;
        if (tries < 3) throw new UploadError("The connection dropped during the upload. Try again.", true);
      }),
    });
    await expect(sendMedia(photo, { purpose: "item", shopId: "s_sai" }, d)).resolves.toMatchObject({ id: "m_0123456789abcdef" });
    expect(tries).toBe(3);
    expect((d.sleep as jest.Mock).mock.calls.map((c) => c[0])).toEqual([800, 1600]);
  });

  it("gives up after three tries", async () => {
    const { deps: d } = deps({ put: jest.fn(async () => Promise.reject(new UploadError("The connection dropped during the upload. Try again.", true))) });
    await expect(sendMedia(photo, { purpose: "item", shopId: "s_sai" }, d)).rejects.toThrow("The connection dropped");
    expect(d.put).toHaveBeenCalledTimes(3);
  });

  it("doesn't retry what can't succeed (a refused file)", async () => {
    const { deps: d } = deps({ call: jest.fn(async () => Promise.reject(new UploadError("Choose a JPG, PNG or WebP photo.", false))) as UploadDeps["call"] });
    await expect(sendMedia(photo, { purpose: "item", shopId: "s_sai" }, d)).rejects.toThrow("Choose a JPG");
    expect(d.call).toHaveBeenCalledTimes(1);
    expect(d.sleep).not.toHaveBeenCalled();
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    const { deps: d } = deps({
      put: jest.fn(async () => {
        controller.abort();
        throw new UploadError("Upload cancelled.", true);
      }),
    });
    await expect(sendMedia(photo, { purpose: "item", shopId: "s_sai", signal: controller.signal }, d)).rejects.toThrow("Upload cancelled.");
    expect(d.put).toHaveBeenCalledTimes(1);
  });

  it("sends a relative slot to the API's own origin", async () => {
    const { deps: d } = deps({
      call: jest.fn(async <T,>(path: string) =>
        (path === "/api/v2/media" ? { id: "m_0123456789abcdef", upload: { url: "/api/v2/media/upload?key=o", method: "PUT", headers: {} } } : { id: "m_0123456789abcdef", ref: "m_0123456789abcdef.doc" }) as T
      ) as UploadDeps["call"],
    });
    await sendMedia(photo, { purpose: "document", shopId: "s_sai", label: "pan" }, d);
    expect((d.put as jest.Mock).mock.calls[0][0]).toMatch(/^https?:\/\/[^/]+\/api\/v2\/media\/upload\?key=o$/);
  });
});
