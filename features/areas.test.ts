import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { areaAt, areaId, areaLabel, areaProblem, areaSize, areaTitle, areaWords, FIRST_AREAS, openIn, openInPin, pinsOf, shaped, type OpenArea, type Served } from "./areas";
import { distanceKm } from "./geo";
import { platformFacts, setPlatform } from "./platform";
import { roundShape, type Shape } from "./shape";

const at = (lat: number, lng: number) => ({ lat, lng });
const [BENGALURU] = FIRST_AREAS.cities;
/** HSR Layout as its streets run, longer than it is wide. */
const HSR_EDGE: Shape = [[12.9205, 77.6325], [12.9235, 77.6455], [12.9125, 77.6525], [12.9015, 77.6545], [12.8995, 77.6455], [12.9095, 77.6345]];
const HSR = shaped({ id: "hsr-layout-bengaluru", name: "HSR Layout", city: "Bengaluru", also: null, lat: 0, lng: 0, km: 0, shape: HSR_EDGE, near: 0.5, pins: ["560102"] });
const round = (area: Pick<OpenArea, "id" | "name" | "city" | "pins">, lat: number, lng: number, km: number) => shaped({ ...area, also: null, lat, lng, km, shape: roundShape({ lat, lng, km }), near: 0.5 });
const KORAMANGALA = round({ id: "koramangala-bengaluru", name: "Koramangala", city: "Bengaluru", pins: ["560034", "560095"] }, 12.9352, 77.6245, 1.5);
const BENZ = round({ id: "benz-circle-vijayawada", name: "Benz Circle", city: "Vijayawada", pins: ["520010"] }, 16.4995, 80.6564, 2);
const GUNTUR = round({ id: "guntur-guntur", name: "Guntur", city: "Guntur", pins: ["522001"] }, 16.3067, 80.4365, 8);
const served = (...cities: OpenArea[]): Served => ({ everywhere: false, cities });
const everywhere: Served = { everywhere: true, cities: FIRST_AREAS.cities };

afterEach(() => setPlatform(null));

test("until the team opens areas, all of Bengaluru is open and nothing else", () => {
  assert.deepEqual(platformFacts().served, FIRST_AREAS);
  assert.equal(areaWords(platformFacts().served), "Bengaluru");
  for (const [place, p] of Object.entries({ "MG Road": at(12.9756, 77.6068), Whitefield: at(12.9698, 77.75), "Electronic City": at(12.8399, 77.677), Yelahanka: at(13.1007, 77.5963), Kengeri: at(12.9177, 77.4838), Airport: at(13.1986, 77.7066), Anekal: at(12.7105, 77.6911) })) {
    assert.equal(openIn(FIRST_AREAS, p), true, place);
  }
  for (const [place, p] of Object.entries({ Hosur: at(12.7409, 77.8253), Mysuru: at(12.2958, 76.6394), Tumakuru: at(13.3392, 77.1135), Vijayawada: at(16.4995, 80.6564), Hyderabad: at(17.385, 78.4867), Chennai: at(13.0827, 80.2707) })) {
    assert.equal(openIn(FIRST_AREAS, p), false, place);
  }
});

test("with areas open, the rest of their city is not", () => {
  const two = served(HSR, KORAMANGALA);
  assert.equal(openIn(two, at(12.9121, 77.6446)), true, "HSR Sector 1");
  assert.equal(openIn(two, at(12.9352, 77.6245)), true, "Koramangala");
  assert.equal(openIn(two, at(12.9784, 77.6408)), false, "Indiranagar");
  assert.equal(openIn(two, at(12.9698, 77.75)), false, "Whitefield");
  assert.equal(areaAt(two, at(12.9121, 77.6446))?.name, "HSR Layout");
});

test("the area a place is in is the nearest one that covers it, with room for a rounded place", () => {
  assert.equal(areaAt(served(BENGALURU, HSR), at(12.9121, 77.6446))?.name, "HSR Layout");
  assert.equal(areaAt(served(HSR, BENZ), at(12.97, 77.59)), null);
  const edge = at(12.8995 - 1.2 / 111, 77.6455);
  assert.equal(openIn(served(HSR), edge), false);
  assert.equal(openIn(served(HSR), edge, 0.8), true);
});

test("an area is its own shape and the streets just around it, not a circle", () => {
  const inside = at(12.9205, 77.6345);
  const around = at(12.8995 - 0.4 / 111, 77.6455);
  // As near the middle as the area's far corners, but over a kilometre from its edge.
  const beside = at(12.9015, 77.6305);
  assert.ok(distanceKm(HSR, beside) < HSR.km, "the old circle would have taken it in");
  assert.equal(openIn(served(HSR), inside), true);
  assert.equal(openIn(served(HSR), around), true, "400 m from the edge, with 500 m around it open");
  assert.equal(openIn(served(HSR), beside), false);
  assert.equal(openIn(served(shaped({ ...HSR, near: 0 })), around), false, "with nothing around it open");
  assert.equal(openIn(served(shaped({ ...HSR, near: 0 })), inside), true);
});

test("apps from before shapes get a circle that holds the area and what is around it", () => {
  for (const [lat, lng] of HSR_EDGE) assert.ok(distanceKm(HSR, at(lat, lng)) + 0.5 <= HSR.km + 0.001);
  assert.ok(HSR.km < 3, `${HSR.km} km`);
  assert.equal(shaped(BENGALURU), BENGALURU);
  assert.match(areaSize(HSR), /^4\.1 sq km and 500 m around it$/);
  assert.match(areaSize({ ...HSR, near: 0 }), /^4\.1 sq km$/);
  assert.match(areaSize({ ...GUNTUR, near: 1.5 }), /^\d{3} sq km and 1\.5 km around it$/);
  assert.equal(areaSize(BENGALURU), "35 km around its middle");
});

test("a place that isn't known is in no area, unless all of India is open", () => {
  assert.equal(openIn(FIRST_AREAS, null), false);
  assert.equal(openIn(everywhere, null), true);
  assert.equal(openIn(everywhere, at(28.6139, 77.209)), true);
  assert.equal(areaWords(everywhere), "India");
});

test("a PIN code says which area someone waiting is in", () => {
  assert.equal(openInPin(FIRST_AREAS, "560041"), true);
  assert.equal(openInPin(FIRST_AREAS, "562 107"), true);
  assert.equal(openInPin(FIRST_AREAS, "520010"), false);
  assert.equal(openInPin(FIRST_AREAS, ""), false);
  assert.equal(openInPin(served(HSR), "560102"), true);
  assert.equal(openInPin(served(HSR), "560041"), false);
  assert.equal(openInPin(everywhere, "520010"), true);
});

test("areas read as one line", () => {
  const more = (n: number) => Array.from({ length: n }, (_, i) => ({ ...HSR, id: `a${i}`, name: `Sector ${i + 1}` }));
  const city = (name: string): OpenArea => ({ ...BENGALURU, id: areaId(name), name, lat: 10 + name.length, also: null });
  assert.equal(areaWords(served(HSR)), "HSR Layout, Bengaluru");
  assert.equal(areaWords(served(HSR, KORAMANGALA)), "HSR Layout and Koramangala, Bengaluru");
  assert.equal(areaWords(served(HSR, KORAMANGALA, ...more(1))), "HSR Layout, Koramangala and Sector 1, Bengaluru");
  assert.equal(areaWords(served(HSR, KORAMANGALA, ...more(3))), "HSR Layout, Koramangala and 3 more areas of Bengaluru");
  assert.equal(areaWords(served(HSR, KORAMANGALA, BENZ)), "parts of Bengaluru and Vijayawada");
  assert.equal(areaLabel(served(HSR, KORAMANGALA, BENZ)), "Parts of Bengaluru and Vijayawada");
  assert.equal(areaWords(served(GUNTUR)), "Guntur", "a town opened as one area is the whole town");
  assert.equal(areaWords(served(GUNTUR, HSR)), "Guntur and parts of Bengaluru");
  assert.equal(areaWords(served(BENGALURU, HSR)), "Bengaluru", "an area inside an open city isn't named on its own");
  assert.equal(areaWords(served(city("Bengaluru"), city("Mysuru"))), "Bengaluru and Mysuru");
  assert.equal(areaWords(served(city("Bengaluru"), city("Mysuru"), city("Hubballi"), city("Vijayawada"), city("Guntur"))), "Bengaluru, Mysuru and 3 more cities");
  assert.equal(areaWords(served(HSR, BENZ, { ...HSR, city: "Mysuru" }, { ...HSR, city: "Hubballi" })), "parts of Bengaluru, Vijayawada and 2 more cities");
  assert.equal(areaTitle(HSR), "HSR Layout, Bengaluru");
  assert.equal(areaTitle(BENGALURU), "All of Bengaluru");
  assert.equal(areaTitle(GUNTUR), "Guntur");
});

test("an area needs a name, its city, an edge in India and whole PIN codes", () => {
  const says = (area: Partial<OpenArea>, open: OpenArea[] = []) => areaProblem({ ...HSR, ...area }, open) ?? "";
  assert.equal(areaProblem(HSR, FIRST_AREAS.cities), null);
  assert.match(says({ pins: [] }), /area's PIN codes/);
  assert.match(says({ name: " " }), /area's name/);
  assert.match(says({ city: null }), /city or town/);
  assert.match(says({ lat: 80.6, lng: 16.5 }), /place/);
  assert.match(says({ shape: undefined }), /edge on the map/);
  assert.match(says({ shape: HSR_EDGE.slice(0, 2) }), /three corners/);
  assert.match(says({ shape: [HSR_EDGE[0], HSR_EDGE[3], HSR_EDGE[1], HSR_EDGE[4]] }), /crosses itself/);
  assert.match(says({ shape: roundShape({ ...HSR, km: 0.05 }) }), /larger area/);
  assert.match(says({ shape: roundShape({ ...HSR, km: 20 }) }), /smaller area.*15 km/);
  assert.match(says({ shape: roundShape({ ...HSR, km: 2 }, 60) }), /40 corners/);
  assert.match(says({ shape: [...HSR_EDGE, [51.5, -0.1]] }), /in India/);
  assert.match(says({ near: 0.3 }), /up to 3 km around/);
  assert.match(says({ near: 5 }), /up to 3 km around/);
  assert.match(says({ near: -1 }), /around/);
  assert.match(says({ pins: ["560"] }), /whole PIN codes/);
  assert.match(says({ id: "", name: "hsr layout" }, [HSR]), /HSR Layout, Bengaluru is already open/);
  assert.equal(says({ id: "", city: "Mysuru" }, [HSR]), "", "another city may have an area of the same name");
  assert.equal(areaProblem(HSR, [HSR]), null, "an area can be saved over itself");
  assert.deepEqual(pinsOf(" 560102, 560034 560102"), ["560102", "560034"]);
  assert.deepEqual(pinsOf(""), []);
  assert.equal(areaId("Navi Mumbai"), "navi-mumbai");
});

test("a whole city opened before areas can still be changed, and no new one opened", () => {
  assert.equal(areaProblem(BENGALURU, FIRST_AREAS.cities), null);
  const marked = (km: number) => shaped({ ...BENGALURU, shape: roundShape({ ...BENGALURU, km }), near: 0 });
  assert.equal(areaProblem(marked(30), FIRST_AREAS.cities), null, "with an edge of its own");
  assert.match(areaProblem(marked(200), FIRST_AREAS.cities) ?? "", /60 km|in India/);
  assert.match(areaProblem({ ...BENGALURU, pins: ["56x"] }, FIRST_AREAS.cities) ?? "", /start with/);
  assert.match(areaProblem({ ...BENGALURU, id: "", name: "Mysuru" }, FIRST_AREAS.cities) ?? "", /city or town/);
});

test("an older server or a kept copy without areas leaves the first one", () => {
  setPlatform({ served: served(HSR) });
  assert.equal(areaWords(platformFacts().served), "HSR Layout, Bengaluru");
  setPlatform({ paused: { orders: true, signups: false } });
  assert.deepEqual(platformFacts().served, FIRST_AREAS);
});
