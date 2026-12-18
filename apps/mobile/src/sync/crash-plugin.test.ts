import { readFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addCrashCapture } = require("../../plugins/with-crash-capture") as { addCrashCapture: (contents: string) => string };

// MainApplication.kt as `expo prebuild` writes it for this app (SDK 57).
const generated = readFileSync(join(__dirname, "fixtures/MainApplication.kt.txt"), "utf8");

describe("with-crash-capture", () => {
  it("starts the crash recorder first thing in onCreate, before React Native loads", () => {
    const out = addCrashCapture(generated);
    const onCreate = out.slice(out.indexOf("override fun onCreate()"));
    expect(onCreate.indexOf("installVmCrashCapture(this)")).toBeGreaterThan(onCreate.indexOf("super.onCreate()"));
    expect(onCreate.indexOf("installVmCrashCapture(this)")).toBeLessThan(onCreate.indexOf("loadReactNative(this)"));
    expect(out).toContain("private fun installVmCrashCapture(app: Application)");
    expect(out).toContain('"vm-crash.txt"');
    expect(out).toContain('"vm-exit.txt"');
  });

  it("asks Android for exit reasons only where the phone has them (Android 11 and up)", () => {
    const out = addCrashCapture(generated);
    expect(out).toContain("@androidx.annotation.RequiresApi(30)");
    expect(out).toMatch(/if \(android\.os\.Build\.VERSION\.SDK_INT >= 30\)/);
  });

  it("adds itself once, however many times prebuild runs", () => {
    const once = addCrashCapture(generated);
    expect(addCrashCapture(once)).toBe(once);
  });

  it("refuses a MainApplication it doesn't recognise instead of building an app without it", () => {
    expect(() => addCrashCapture("class MainApplication")).toThrow(/onCreate/);
  });
});
