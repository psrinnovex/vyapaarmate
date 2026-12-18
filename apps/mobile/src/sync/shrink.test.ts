import { shrinkPhoto } from "./upload";

const steps: string[] = [];
jest.mock("expo-image-manipulator", () => {
  const image = (width: number, height: number) => ({ width, height, saveAsync: async () => ({ uri: "file:///out.webp", width, height }) });
  return {
    SaveFormat: { WEBP: "webp", JPEG: "jpeg" },
    ImageManipulator: {
      manipulate: () => {
        let size = { width: 12000, height: 9000 };
        const context = {
          resize: (to: { width: number | null; height: number | null }) => {
            steps.push(`resize ${to.width ?? "auto"}x${to.height ?? "auto"}`);
            size = to.width ? { width: to.width, height: Math.round((to.width * 9000) / 12000) } : { width: Math.round(((to.height ?? 0) * 12000) / 9000), height: to.height ?? 0 };
            return context;
          },
          renderAsync: async () => {
            steps.push(`render ${size.width}x${size.height}`);
            return image(size.width, size.height);
          },
        };
        return context;
      },
    },
  };
});

describe("shrinkPhoto", () => {
  beforeEach(() => steps.splice(0));

  it("shrinks a huge camera photo before drawing it, so it is never held at full size", async () => {
    const out = await shrinkPhoto({ uri: "file:///big.jpg", type: "image/jpeg", name: "big.jpg", width: 12000, height: 9000 }, 2048);
    expect(steps).toEqual(["resize 2048xauto", "render 2048x1536"]);
    expect(out.type).toBe("image/webp");
  });

  it("still shrinks a photo whose size the picker didn't give", async () => {
    await shrinkPhoto({ uri: "file:///big.jpg", type: "image/jpeg", name: "big.jpg" }, 2048);
    expect(steps).toEqual(["render 12000x9000", "resize 2048xauto", "render 2048x1536"]);
  });
});
