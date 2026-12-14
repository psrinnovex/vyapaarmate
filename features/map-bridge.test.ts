import { test } from "node:test";
import assert from "node:assert/strict";
import { locatedScript, mapPageUrl, pickMessage, readMapMessage } from "./map-bridge";

const benz = { lat: 16.4995, lng: 80.6564 };

test("the pin the page sends is the pin the app reads", () => {
  assert.deepEqual(readMapMessage(JSON.stringify(pickMessage(benz))), { type: "vm-map", event: "pick", pin: benz });
});

test("a pin is read at about 1 m, and one outside India is refused", () => {
  const m = readMapMessage(JSON.stringify({ type: "vm-map", event: "pick", pin: { lat: 16.499512345, lng: 80.656387 } }));
  assert.deepEqual(m && m.event === "pick" ? m.pin : null, { lat: 16.49951, lng: 80.65639 });
  assert.equal(readMapMessage(JSON.stringify({ type: "vm-map", event: "pick", pin: { lat: 51.5, lng: -0.12 } })), null);
  assert.equal(readMapMessage(JSON.stringify({ type: "vm-map", event: "pick", pin: { lat: "x", lng: 80 } })), null);
});

test("cancel and locate come through; anything else is ignored", () => {
  assert.deepEqual(readMapMessage('{"type":"vm-map","event":"cancel"}'), { type: "vm-map", event: "cancel" });
  assert.deepEqual(readMapMessage('{"type":"vm-map","event":"locate"}'), { type: "vm-map", event: "locate" });
  assert.equal(readMapMessage('{"type":"other","event":"cancel"}'), null);
  assert.equal(readMapMessage('{"type":"vm-map","event":"delete"}'), null);
  assert.equal(readMapMessage("not json"), null);
});

test("the map opens at the pin, or at the address when there is no pin", () => {
  assert.equal(mapPageUrl("https://vyapaarmate.com/", benz, "Benz Circle"), "https://vyapaarmate.com/map/pick?at=16.4995%2C80.6564");
  assert.equal(mapPageUrl("https://vyapaarmate.com", null, " Shop 4, Benz Circle, 520010 "), "https://vyapaarmate.com/map/pick?q=Shop+4%2C+Benz+Circle%2C+520010");
  assert.equal(mapPageUrl("https://vyapaarmate.com", null), "https://vyapaarmate.com/map/pick");
});

test("the place the app sends back is plain data in the page", () => {
  assert.equal(locatedScript(benz), 'window.vmMapLocated && window.vmMapLocated({"lat":16.4995,"lng":80.6564}); true;');
  assert.equal(locatedScript(null, 'Location is "off"'), 'window.vmMapLocated && window.vmMapLocated(null, "Location is \\"off\\""); true;');
});
