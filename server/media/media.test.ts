/**
 * Uploads against a local Postgres and the local storage driver:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/media/media.test.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import sharp from "sharp";
import { parseRef, widthsFor } from "../../features/media/ref";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool } from "../db";
import { push } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { checkRefs, createUpload, finishUpload, listDocuments, privateUrl } from "./service";
import { localStorageDriver, storage } from "./storage";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const dir = mkdtempSync(join(tmpdir(), "vm-media-"));
process.env.VM_MEDIA_DIR = dir;

const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-test" };
const other: Grant = { accountId: "a_s_glow", role: "owner", shopId: "s_glow", phone: "9000000105", device: "glow-test" };
const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-test" };

/** A 1600x1200 photo saved sideways (EXIF orientation 6) with a camera make and GPS-like comment. */
async function phonePhoto() {
  return sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg({ quality: 80 })
    .withMetadata({ orientation: 6, exif: { IFD0: { Make: "TestPhone", Copyright: "GPS 16.5062N 80.6480E" } } })
    .toBuffer();
}

async function uploadAs(grant: Grant, body: Buffer, purpose: "item" | "document" = "item", contentType = "image/jpeg", label?: string) {
  const slot = await createUpload(grant, { purpose, shopId: purpose === "document" ? null : grant.shopId, contentType, bytes: body.length, label });
  const key = new URL(slot.upload.url, "http://x").searchParams.get("key")!;
  await localStorageDriver()!.write("private", key, body);
  return slot.id;
}

describe("photo uploads", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    globalThis.__vmStorage = undefined;
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  test("a sideways phone photo comes out upright, in sizes, without its metadata", async () => {
    const id = await uploadAs(owner, await phonePhoto());
    const done = await finishUpload(owner, id);
    const ref = parseRef(done.ref)!;
    assert.ok(ref, done.ref);
    assert.equal(ref.width, 1200, "turned upright: portrait");
    assert.equal(ref.height, 1600);
    assert.deepEqual(widthsFor(ref.width), [160, 320, 640, 960, 1200], "its own 1200 px width, not only 960");
    for (const w of widthsFor(ref.width)) {
      const file = await storage().read("public", `i/${id}/${w}.webp`);
      const meta = await sharp(file).metadata();
      assert.equal(meta.format, "webp");
      assert.equal(meta.width, w);
      assert.equal(meta.exif, undefined, "no EXIF left");
      const avif = await storage().read("public", `i/${id}/${w}.avif`);
      const small = await sharp(avif).metadata();
      assert.equal(small.format, "heif", "AVIF beside the WebP");
      assert.equal(small.width, w);
      assert.equal(small.exif, undefined, "no EXIF left");
    }
    assert.equal(await storage().size("private", `o/${id}`), null, "the original is deleted");
    const again = await finishUpload(owner, id);
    assert.equal(again.ref, done.ref, "finishing twice is safe");
  });

  test("files are checked by their bytes, not their name or label", async () => {
    const fake = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>".padEnd(200));
    const id = await uploadAs(owner, fake, "item", "image/png");
    await assert.rejects(finishUpload(owner, id), /not a JPG/);
    await assert.rejects(createUpload(owner, { purpose: "item", shopId: "s_sai", contentType: "image/svg+xml", bytes: 500 }), /JPG, PNG or WebP/);
    await assert.rejects(createUpload(owner, { purpose: "item", shopId: "s_sai", contentType: "image/jpeg", bytes: 40 * 1024 * 1024 }), /15 MB/);
    await assert.rejects(createUpload(owner, { purpose: "item", shopId: "s_sai", contentType: "image/jpeg", bytes: 40 }), /empty or damaged/);
  });

  test("only a business's people add its photos, and only its own photos go on its items", async () => {
    await assert.rejects(createUpload(other, { purpose: "item", shopId: "s_sai", contentType: "image/jpeg", bytes: 5000 }), /Only this business/);
    const id = await uploadAs(owner, await phonePhoto());
    const { ref } = await finishUpload(owner, id);
    assert.equal(await checkRefs(owner, "s_sai", [ref]), null);
    assert.match((await checkRefs(other, "s_glow", [ref])) ?? "", /another business/);
    const [ok] = await push(owner, [{ id: `p${Date.now().toString(36)}photo01`, name: "item.update", args: { itemId: "i_s_sai_0_0", patch: { photo: ref } }, at: Date.now() }]);
    assert.equal(ok.ok, true, ok.error);
    const [bad] = await push(owner, [{ id: `p${Date.now().toString(36)}photo02`, name: "item.update", args: { itemId: "i_s_sai_0_1", patch: { photo: "m_0000000000000000.640x480.ffffff" } }, at: Date.now() }]);
    assert.equal(bad.ok, false);
  });

  test("documents stay private: the business and reviewers only, through short links", async () => {
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF".padEnd(300));
    const id = await uploadAs(owner, pdf, "document", "application/pdf", "pan");
    await finishUpload(owner, id);
    await pool().query("UPDATE vm.media SET shop_id = 's_sai' WHERE id = $1", [id]);
    const forAdmin = await privateUrl(admin, id, null);
    assert.equal(forAdmin.pdf, true);
    assert.match(forAdmin.url, /sig=/);
    const seen = await pool().query("SELECT kind, did FROM vm.audit WHERE account_id = $1 AND shop_id = 's_sai' ORDER BY id DESC LIMIT 1", [admin.accountId]);
    assert.deepEqual(seen.rows[0], { kind: "document", did: "Opened the PAN card" }, "a teammate's look is in the audit log");
    await assert.rejects(privateUrl(other, id, null), /can't open/);
    const docs = await listDocuments(admin, "s_sai");
    assert.ok(docs.some((d) => d.id === id && d.label === "pan"));
    await assert.rejects(listDocuments(other, "s_sai"), /can't see/);
  });
});
