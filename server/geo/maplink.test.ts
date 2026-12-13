import { test } from "node:test";
import assert from "node:assert/strict";
import { pinInPage, resolveMapLink, type Get } from "./maplink";

const benz = { lat: 16.4995, lng: 80.6564 };

/** A pretend web: each address answers with a redirect or a page, and every address asked is kept. */
function web(pages: Record<string, { to?: string; html?: string; status?: number }>) {
  const asked: string[] = [];
  const get: Get = async (url) => {
    asked.push(url);
    const page = pages[url];
    if (!page) return new Response("not found", { status: 404 });
    if (page.to) return new Response(null, { status: page.status ?? 302, headers: { location: page.to } });
    return new Response(page.html ?? "", { status: page.status ?? 200, headers: { "content-type": "text/html" } });
  };
  return { get, asked };
}

test("a short link is followed to the place it opens", async () => {
  const { get, asked } = web({
    "https://maps.app.goo.gl/AKr1XE5PbZq8uYxN7": { to: "https://www.google.com/maps/place/Benz+Circle/@16.4995,80.6564,17z/data=!3m1" }
  });
  assert.deepEqual(await resolveMapLink("https://maps.app.goo.gl/AKr1XE5PbZq8uYxN7", get), benz);
  assert.equal(asked.length, 1, "the place's numbers are in the address, so its page is not fetched");
});

test("what the Maps app shares: name, address and the link", async () => {
  const { get } = web({ "https://maps.app.goo.gl/x1?g_st=ac": { to: "https://maps.google.com/?q=16.4995,80.6564&entry=gps" } });
  assert.deepEqual(await resolveMapLink("Sri Sai Tiffins\nBenz Circle, Vijayawada\nhttps://maps.app.goo.gl/x1?g_st=ac", get), benz);
});

test("a dropped pin opens a search for its numbers", async () => {
  const { get } = web({ "https://maps.app.goo.gl/pin": { to: "https://www.google.com/maps/search/16.4995,+80.6564?entry=tts" } });
  assert.deepEqual(await resolveMapLink("https://maps.app.goo.gl/pin", get), benz);
});

test("a place named only by its name is read from its page", async () => {
  const page = `<meta content="https://maps.google.com/maps/api/staticmap?center=16.4995%2C80.6564&amp;zoom=15&amp;size=900x900" property="og:image">`;
  const { get, asked } = web({
    "https://maps.app.goo.gl/named": { to: "https://maps.google.com/maps?q=Benz+Circle&ftid=0x3a35:0x93" },
    // A redirect may name only a path on the same host.
    "https://maps.google.com/maps?q=Benz+Circle&ftid=0x3a35:0x93": { to: "/maps/place/Benz+Circle/data=!4m2", status: 301 },
    "https://maps.google.com/maps/place/Benz+Circle/data=!4m2": { html: page }
  });
  assert.deepEqual(await resolveMapLink("https://maps.app.goo.gl/named", get), benz);
  assert.equal(asked.length, 3);
});

test("links are followed only through Google's own addresses", async () => {
  const { get, asked } = web({ "https://maps.app.goo.gl/away": { to: "http://169.254.169.254/latest/meta-data" } });
  assert.equal(await resolveMapLink("https://maps.app.goo.gl/away", get), null);
  assert.deepEqual(asked, ["https://maps.app.goo.gl/away"], "the outside address is never asked");
  const none = web({});
  assert.equal(await resolveMapLink("https://example.com/maps/x", none.get), null);
  assert.equal(none.asked.length, 0, "a link that is not Google Maps is never fetched");
});

test("a consent page hands over the place it was going to", async () => {
  const target = encodeURIComponent("https://www.google.com/maps/place/x/@16.4995,80.6564,17z");
  const { get } = web({ "https://maps.app.goo.gl/eu": { to: `https://consent.google.com/m?continue=${target}&gl=IN` } });
  assert.deepEqual(await resolveMapLink("https://maps.app.goo.gl/eu", get), benz);
});

test("a loop of redirects or a missing page gives no pin", async () => {
  const loop = web({ "https://maps.app.goo.gl/a": { to: "https://maps.app.goo.gl/b" }, "https://maps.app.goo.gl/b": { to: "https://maps.app.goo.gl/a" } });
  assert.equal(await resolveMapLink("https://maps.app.goo.gl/a", loop.get), null);
  assert.ok(loop.asked.length <= 6, "stops after a few hops");
  const gone = web({});
  assert.equal(await resolveMapLink("https://maps.app.goo.gl/gone", gone.get), null);
  const broken: Get = async () => {
    throw new Error("network down");
  };
  assert.equal(await resolveMapLink("https://maps.app.goo.gl/x", broken), null);
});

test("a place page: the exact place first, then the map's middle", () => {
  assert.deepEqual(pinInPage('…"0x3a35:0x93",null,null,"!3d16.4995!4d80.6564"…'), benz);
  assert.deepEqual(pinInPage('<meta content="https://maps.google.com/maps/api/staticmap?center=16.4995%2C80.6564&amp;zoom=15" property="og:image">'), benz);
  assert.deepEqual(pinInPage("window.APP_INITIALIZATION_STATE=[[[2047.6,80.6564,16.4995],[0,0,0],[1024,768],13.1]]"), benz);
  assert.equal(pinInPage("window.APP_INITIALIZATION_STATE=[[[2047.6,-0.1276,51.5072]]]"), null, "a place outside India");
  assert.equal(pinInPage("<html>No place here</html>"), null);
});
