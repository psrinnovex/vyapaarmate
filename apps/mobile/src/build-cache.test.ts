import { execFileSync } from "node:child_process";
import { join } from "node:path";

/**
 * EXPO_PUBLIC_* values are written into the code as it is bundled, and Metro keeps that code for the next build.
 * A build for the store must never pick up the server address of an earlier local build.
 */
const versionFor = (env: Record<string, string>) =>
  execFileSync(process.execPath, ["-p", "require('./metro.config.js').cacheVersion"], {
    cwd: join(__dirname, ".."),
    env: { PATH: process.env.PATH, NODE_ENV: "production", ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8"
  }).trim();

const live = { APP_VARIANT: "customer", EXPO_PUBLIC_API_URL: "https://www.vyapaarmate.com" };

it("keeps nothing from a build with another server address", () => {
  expect(versionFor({ ...live, EXPO_PUBLIC_API_URL: "http://localhost:3100" })).not.toBe(versionFor(live));
}, 60_000);

it("reuses the work of a build with the same settings", () => {
  expect(versionFor({ ...live, SOMETHING_ELSE: "1" })).toBe(versionFor(live));
}, 60_000);
