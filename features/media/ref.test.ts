import { test } from "node:test";
import assert from "node:assert/strict";
import { oldWidthsFor, photoUrl, uploadEdge, WIDTHS, widthsFor } from "./ref";

test("a photo gets a size for each common screen, and its own width when it falls between them", () => {
  assert.deepEqual(widthsFor(2048), [160, 320, 640, 960, 1280]);
  assert.deepEqual(widthsFor(1280), [160, 320, 640, 960, 1280]);
  // a portrait photo forwarded on WhatsApp (1200 wide) keeps its full clarity
  assert.deepEqual(widthsFor(1200), [160, 320, 640, 960, 1200]);
  assert.deepEqual(widthsFor(1080), [160, 320, 640, 960, 1080]);
  // close to a standard size, no near-copy
  assert.deepEqual(widthsFor(1000), [160, 320, 640, 960]);
  assert.deepEqual(widthsFor(700), [160, 320, 640]);
  assert.deepEqual(widthsFor(130), [130]);
});

test("photos stored before the new sizes still find theirs", () => {
  assert.deepEqual(oldWidthsFor(1536), [160, 320, 640, 1280]);
  assert.deepEqual(oldWidthsFor(1200), [160, 320, 640]);
  assert.deepEqual(oldWidthsFor(130), [130]);
});

test("each size comes as AVIF and WebP", () => {
  const ref = { id: "m_0123456789abcdef", width: 1280, height: 960, color: "#aabbcc" };
  assert.equal(photoUrl(ref, 960, "/m"), "/m/i/m_0123456789abcdef/960.webp");
  assert.equal(photoUrl(ref, 960, "/m", "avif"), "/m/i/m_0123456789abcdef/960.avif");
});

test("item photos go up smaller, still above the largest size kept", () => {
  assert.equal(uploadEdge("item"), 1600);
  assert.equal(uploadEdge("shop-cover"), 2048);
  assert.ok(uploadEdge("item") > WIDTHS[WIDTHS.length - 1]);
});
