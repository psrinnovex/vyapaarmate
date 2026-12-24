import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cityAt, cityId, cityProblem, cityWords, FIRST_CITIES, openIn, openInPin, pinsOf, type City, type Served } from "./cities";
import { platformFacts, setPlatform } from "./platform";

const at = (lat: number, lng: number) => ({ lat, lng });
const VIJAYAWADA: City = { id: "vijayawada", name: "Vijayawada", also: "Bezawada", lat: 16.5062, lng: 80.648, km: 20, pins: ["520", "521"] };
const everywhere: Served = { everywhere: true, cities: FIRST_CITIES.cities };

afterEach(() => setPlatform(null));

test("until the team says otherwise, VyapaarMate is open in Bengaluru only", () => {
  assert.deepEqual(platformFacts().served, FIRST_CITIES);
  assert.equal(cityWords(platformFacts().served), "Bengaluru");
  for (const [place, p] of Object.entries({ "MG Road": at(12.9756, 77.6068), Whitefield: at(12.9698, 77.75), "Electronic City": at(12.8399, 77.677), Yelahanka: at(13.1007, 77.5963), Kengeri: at(12.9177, 77.4838), Airport: at(13.1986, 77.7066), Anekal: at(12.7105, 77.6911) })) {
    assert.equal(openIn(FIRST_CITIES, p), true, place);
  }
  for (const [place, p] of Object.entries({ Hosur: at(12.7409, 77.8253), Mysuru: at(12.2958, 76.6394), Tumakuru: at(13.3392, 77.1135), Vijayawada: at(16.4995, 80.6564), Hyderabad: at(17.385, 78.4867), Chennai: at(13.0827, 80.2707) })) {
    assert.equal(openIn(FIRST_CITIES, p), false, place);
  }
});

test("a place that isn't known is in no city, unless all of India is open", () => {
  assert.equal(openIn(FIRST_CITIES, null), false);
  assert.equal(openIn(everywhere, null), true);
  assert.equal(openIn(everywhere, at(28.6139, 77.209)), true);
  assert.equal(cityWords(everywhere), "India");
});

test("the city a place is in is the nearest one that covers it", () => {
  const near: City = { ...VIJAYAWADA, id: "guntur", name: "Guntur", lat: 16.3067, lng: 80.4365, km: 35, pins: ["522"] };
  const served: Served = { everywhere: false, cities: [near, VIJAYAWADA] };
  assert.equal(cityAt(served, at(16.4995, 80.6564))?.name, "Vijayawada");
  assert.equal(cityAt(served, at(12.97, 77.59)), null);
});

test("a PIN code says which city someone waiting is in", () => {
  assert.equal(openInPin(FIRST_CITIES, "560041"), true);
  assert.equal(openInPin(FIRST_CITIES, "562 107"), true);
  assert.equal(openInPin(FIRST_CITIES, "520010"), false);
  assert.equal(openInPin(FIRST_CITIES, ""), false);
  assert.equal(openInPin(everywhere, "520010"), true);
});

test("cities read as one line", () => {
  const named = (...names: string[]): Served => ({ everywhere: false, cities: names.map((name) => ({ ...VIJAYAWADA, id: cityId(name), name })) });
  assert.equal(cityWords(named("Bengaluru", "Mysuru")), "Bengaluru and Mysuru");
  assert.equal(cityWords(named("Bengaluru", "Mysuru", "Hubballi")), "Bengaluru, Mysuru and Hubballi");
  assert.equal(cityWords(named("Bengaluru", "Mysuru", "Hubballi", "Vijayawada", "Guntur")), "Bengaluru, Mysuru and 3 more cities");
});

test("a city needs a name, a place in India, a size and PIN codes that are starts of PIN codes", () => {
  assert.equal(cityProblem(VIJAYAWADA, FIRST_CITIES.cities), null);
  assert.match(cityProblem({ ...VIJAYAWADA, name: " " }, []) ?? "", /name/);
  assert.match(cityProblem({ ...VIJAYAWADA, lat: 80.6, lng: 16.5 }, []) ?? "", /place/);
  assert.match(cityProblem({ ...VIJAYAWADA, km: 200 }, []) ?? "", /km/);
  assert.match(cityProblem({ ...VIJAYAWADA, pins: ["52x"] }, []) ?? "", /PIN/);
  assert.match(cityProblem({ ...VIJAYAWADA, name: "bengaluru" }, FIRST_CITIES.cities) ?? "", /already open/);
  assert.match(cityProblem({ ...VIJAYAWADA, name: "Bangalore" }, FIRST_CITIES.cities) ?? "", /already open/, "its other name");
  assert.equal(cityProblem(FIRST_CITIES.cities[0], FIRST_CITIES.cities), null, "a city can be saved over itself");
  assert.deepEqual(pinsOf(" 520, 521 520"), ["520", "521"]);
  assert.deepEqual(pinsOf(""), []);
  assert.equal(cityId("Navi Mumbai"), "navi-mumbai");
});

test("an older server or a kept copy without cities leaves the first city", () => {
  setPlatform({ served: { everywhere: false, cities: [VIJAYAWADA] } });
  assert.equal(cityWords(platformFacts().served), "Vijayawada");
  setPlatform({ paused: { orders: true, signups: false } });
  assert.deepEqual(platformFacts().served, FIRST_CITIES);
});
