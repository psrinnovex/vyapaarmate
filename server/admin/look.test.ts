/**
 * The app icon and the festivals the team plans, against a local Postgres and the local storage driver:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/look.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import sharp from "sharp";
import { GET as iconRoute } from "@/app/api/v2/icon/[ref]/[file]/route";
import { GET as platformRoute } from "@/app/api/v2/platform/route";
import { iconFor, iconPath, plannedFrom, READY_FESTIVALS, toPlan, type Festival } from "@/features/festivals";
import { parseRef } from "@/features/media/ref";
import { istStart, setPlatform, type PlatformFacts } from "@/features/platform";
import { pool, query } from "../db";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { HttpError } from "../http";
import { createUpload, finishUpload, type Purpose } from "../media/service";
import { localStorageDriver } from "../media/storage";
import { loadPlatform } from "../platform";
import type { Grant } from "../sync/visibility";
import { lookBoard, planReady, removeFestival, saveFestival, saveIcon } from "./look";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const DAY = 86_400_000;
const dir = mkdtempSync(join(tmpdir(), "vm-look-"));
process.env.VM_MEDIA_DIR = dir;

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya", job: null };
const growth: Grant = { ...admin, job: "Growth manager" };
const viewer: Grant = { ...admin, job: "Viewer" };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-1" };
const says = (status: number, words: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && words.test(e.message);

/** A picture with a green tile and a red middle, `width` by `height`. */
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 20, g: 120, b: 60, alpha: 1 } } })
    .composite([{ input: { create: { width: 200, height: 200, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 1 } } }, gravity: "centre" }])
    .png()
    .toBuffer();

async function upload(grant: Grant, body: Buffer, purpose: Purpose = "app-icon") {
  const slot = await createUpload(grant, { purpose, shopId: null, contentType: "image/png", bytes: body.length });
  await localStorageDriver()!.write("private", new URL(slot.upload.url, "http://x").searchParams.get("key")!, body);
  return finishUpload(grant, slot.id);
}
const get = (path: string) => {
  const [, ref, file] = /^\/api\/v2\/icon\/([^/]+)\/([^/]+)$/.exec(path)!;
  return iconRoute(new Request(`http://x${path}`), { params: Promise.resolve({ ref, file }) });
};
const did = async () => (await query<{ did: string }>("SELECT did FROM vm.audit ORDER BY id DESC LIMIT 1"))[0].did;
const facts = async () => (await (await platformRoute()).json()) as PlatformFacts;

/** Deepavali's plan, moved so its day is `days` from today. */
function plan(days: number, more: Partial<Festival> = {}): Omit<Festival, "id"> {
  const ready = plannedFrom(READY_FESTIVALS.find((f) => f.art === "deepavali")!);
  const by = istStart(Date.now()) + days * DAY - ready.day;
  return { ...ready, day: ready.day + by, from: ready.from + by, until: ready.until + by, ...more };
}

describe("The app icon and festivals", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    globalThis.__vmStorage = undefined;
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  beforeEach(async () => {
    await query("DELETE FROM vm.platform_setting");
    await loadPlatform({ fresh: true });
  });
  after(async () => {
    setPlatform(null);
    await pool().end();
    globalThis.__vmPool = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  test("only someone whose role includes it uploads, chooses or plans; a viewer sees the page", async () => {
    const png = await picture(600, 600);
    await assert.rejects(upload(owner, png), says(403, /team/));
    await assert.rejects(upload(viewer, png), says(403, /role/));
    await assert.rejects(saveIcon(viewer, ["customer"], null), says(403, /role/));
    await assert.rejects(planReady(viewer, ["holi"]), says(403, /role/));
    await assert.rejects(saveFestival(viewer, null, plan(3)), says(403, /role/));
    await assert.rejects(removeFestival(owner, "fs_1"), says(403, /team/));
    await assert.rejects(lookBoard(owner), says(403, /team/));
    assert.deepEqual((await lookBoard(viewer)).icons, { customer: null, business: null });
    const { ref } = await upload(growth, png);
    await saveIcon(growth, ["customer"], ref);
    assert.equal((await lookBoard(growth)).icons.customer, ref);
    await assert.rejects(saveIcon(growth, ["customer"], "holi"), says(400, /Plan the festival/));
  });

  test("an uploaded picture becomes a square icon and is live for that app at once", async () => {
    const done = await upload(admin, await picture(1600, 1200));
    const ref = parseRef(done.ref)!;
    assert.deepEqual([ref.width, ref.height, ref.color], [1024, 1024, "#14783c"], "the middle square, and its tile's colour");
    await saveIcon(admin, ["customer"], done.ref);
    const now = await facts();
    assert.deepEqual(now.icons, { customer: done.ref, business: null });
    assert.equal(iconFor("customer", Date.now(), now), done.ref);
    assert.equal(await did(), "App icon of VyapaarMate: an uploaded picture");
    for (const [size, wide] of [[192, 192], [512, 512], ["mask", 512]] as const) {
      const answer = await get(iconPath("customer", done.ref, size));
      assert.equal(answer.status, 200);
      assert.equal(answer.headers.get("content-type"), "image/png");
      assert.match(answer.headers.get("cache-control")!, /immutable/);
      const image = sharp(Buffer.from(await answer.arrayBuffer()));
      const meta = await image.metadata();
      assert.deepEqual([meta.format, meta.width, meta.height, meta.hasAlpha], ["png", wide, wide, false]);
      const [r, g, b] = await image.extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
      assert.deepEqual([r, g, b], [20, 120, 60], "the tile reaches the corner");
    }
    await assert.rejects(saveIcon(admin, ["customer"], done.ref), says(400, /icon now/));
    await saveIcon(admin, ["customer", "business"], null);
    assert.deepEqual((await facts()).icons, { customer: null, business: null });
    assert.match(await did(), /VyapaarMate and VyapaarMate Business: VyapaarMate's own/);
  });

  test("a small picture is refused, and no other photo can be an icon or open as one", async () => {
    await assert.rejects(upload(admin, await picture(900, 500)), says(400, /512 pixels/));
    const photo = await upload(owner, await picture(800, 800), "avatar");
    await assert.rejects(saveIcon(admin, ["customer"], photo.ref), says(400, /not uploaded/));
    assert.equal((await get(`/api/v2/icon/${photo.ref}/192.png`)).status, 404);
    await assert.rejects(saveIcon(admin, ["customer"], "m_0000000000000000.1024x1024.ffffff"), says(400, /not uploaded/));
    await assert.rejects(saveIcon(admin, ["customer"], "https://example.com/x.png"), says(400, /not uploaded/));
    const icon = await upload(admin, await picture(512, 512));
    assert.equal((await get(`/api/v2/icon/${icon.ref}/77.png`)).status, 404);
    assert.equal((await get(`/api/v2/icon/${icon.ref.replace("512x512", "1024x1024")}/192.png`)).status, 404);
  });

  test("a planned festival reaches the apps when it is near, changes and comes off", async () => {
    await saveFestival(growth, null, plan(3));
    const [saved] = (await lookBoard(growth)).festivals;
    assert.match(saved.id, /^fs_/);
    assert.match(await did(), /^Festival planned: Deepavali on /);
    assert.equal(iconFor("customer", Date.now(), await facts()), "deepavali");
    await assert.rejects(saveFestival(growth, null, plan(3)), says(400, /already planned/));
    await saveFestival(growth, saved.id, plan(3, { icons: { customer: null, business: "gift" }, name: "  Deepavali  week " }));
    const now = await facts();
    assert.deepEqual([now.festivals.length, now.festivals[0].name, iconFor("customer", Date.now(), now), iconFor("business", Date.now(), now)], [1, "Deepavali week", null, "gift"]);
    await saveFestival(growth, null, plan(120, { name: "Far away" }));
    assert.equal((await lookBoard(growth)).festivals.length, 2);
    assert.equal((await facts()).festivals.length, 1, "pages carry only what is near");
    await removeFestival(growth, saved.id);
    await assert.rejects(removeFestival(growth, saved.id), says(404, /no longer/));
    await assert.rejects(saveFestival(growth, saved.id, plan(3)), says(404, /no longer/));
    assert.equal((await facts()).festivals.length, 0);
  });

  test("the ready calendar is planned in one go, once", async () => {
    const ready = toPlan([], Date.now()).map((f) => f.art);
    await planReady(growth, ready);
    const all = (await lookBoard(growth)).festivals;
    assert.equal(all.length, ready.length);
    for (const festival of all) assert.deepEqual(festival.icons, { customer: festival.art, business: festival.art });
    assert.match(await did(), /^Festivals planned from the ready calendar: /);
    await assert.rejects(planReady(growth, ready), says(400, /already planned/));
  });

  test("a festival that can't be right is refused, and two people planning at once both count", async () => {
    await assert.rejects(saveFestival(admin, null, plan(-5)), says(400, /passed/));
    await assert.rejects(saveFestival(admin, null, plan(3, { icons: { customer: "m_0000000000000000.1024x1024.ffffff", business: null } })), says(400, /not uploaded/));
    await Promise.all([saveFestival(admin, null, plan(3, { name: "One" })), saveFestival(growth, null, plan(5, { name: "Two" }))]);
    assert.deepEqual((await lookBoard(admin)).festivals.map((f) => f.name), ["One", "Two"]);
  });
});
