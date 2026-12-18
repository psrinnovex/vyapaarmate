import { readFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addReleaseSigning } = require("../../plugins/with-release-signing") as { addReleaseSigning: (contents: string) => string };

// android/app/build.gradle as `expo prebuild` writes it for this app (SDK 57).
const generated = readFileSync(join(__dirname, "fixtures/app-build.gradle.txt"), "utf8");

function block(gradle: string, name: string, from: number) {
  const start = gradle.indexOf(`${name} {`, from);
  let depth = 0;
  for (let i = gradle.indexOf("{", start); i < gradle.length; i++) {
    if (gradle[i] === "{") depth++;
    if (gradle[i] === "}" && --depth === 0) return gradle.slice(start, i + 1);
  }
  throw new Error(`${name} has no end`);
}

describe("with-release-signing", () => {
  it("signs release builds with VyapaarMate's own key when the build is given one", () => {
    const out = addReleaseSigning(generated);
    const signing = block(out, "signingConfigs", 0);
    expect(block(signing, "release", 0)).toContain('storeFile file(System.getenv("VM_ANDROID_KEYSTORE"))');
    expect(block(signing, "release", 0)).toContain('System.getenv("VM_ANDROID_KEYSTORE_PASSWORD")');
    expect(block(signing, "release", 0)).toContain('System.getenv("VM_ANDROID_KEY_ALIAS")');
    const release = block(out, "release", out.indexOf("buildTypes {"));
    expect(release).toContain('signingConfig System.getenv("VM_ANDROID_KEYSTORE") ? signingConfigs.release : signingConfigs.debug');
    expect(release).not.toMatch(/signingConfig signingConfigs\.debug\s*\n/);
  });

  it("keeps debug builds on the test key", () => {
    const out = addReleaseSigning(generated);
    expect(block(out, "debug", out.indexOf("buildTypes {"))).toContain("signingConfig signingConfigs.debug");
  });

  it("keeps the key and its password out of the file", () => {
    const out = addReleaseSigning(generated);
    expect(out).not.toMatch(/storePassword '(?!android')/);
    expect(out).not.toMatch(/(?<!debug)\.(jks|p12|keystore)['"]/);
  });

  it("adds itself once, however many times prebuild runs", () => {
    const once = addReleaseSigning(generated);
    expect(addReleaseSigning(once)).toBe(once);
  });

  it("refuses a build file it doesn't recognise instead of building with the test key", () => {
    expect(() => addReleaseSigning("android { }")).toThrow(/signingConfigs/);
  });
});
