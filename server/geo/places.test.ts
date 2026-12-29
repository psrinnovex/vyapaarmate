import { test } from "node:test";
import assert from "node:assert/strict";
import { edgeFor, nearbyPlace, placesFrom, searchPlaces, type Get } from "./places";

/** A Photon answer (GeoJSON) for the features given. */
function answer(features: { at: [number, number]; props: Record<string, unknown> }[]) {
  return { type: "FeatureCollection", features: features.map((f) => ({ type: "Feature", geometry: { type: "Point", coordinates: f.at }, properties: f.props })) };
}

const benz = { at: [80.6564, 16.4995] as [number, number], props: { name: "Benz Circle", osm_key: "highway", district: "Patamata", city: "Vijayawada", county: "NTR", state: "Andhra Pradesh", postcode: "520010", countrycode: "IN", type: "street" } };

/** A pretend Photon that answers every address with `body` and keeps the addresses asked. */
function photon(body: unknown, status = 200) {
  const asked: string[] = [];
  const get: Get = async (url) => {
    asked.push(url);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { get, asked };
}

test("a place reads as a name and where it is, with the pincode last", () => {
  const [p] = placesFrom(answer([benz]));
  assert.deepEqual(p, { lat: 16.4995, lng: 80.6564, name: "Benz Circle", detail: "Patamata, Vijayawada, Andhra Pradesh 520010", area: "Patamata", city: "Vijayawada", pincode: "520010" });
});

test("a house without a name is named by its number and street", () => {
  const [p] = placesFrom(answer([{ at: [77.68988, 12.97043], props: { housenumber: "14", street: "Varthur Road", locality: "Marathahalli", city: "Bengaluru", state: "Karnataka", countrycode: "IN" } }]));
  assert.equal(p.name, "14 Varthur Road");
  assert.equal(p.detail, "Marathahalli, Bengaluru, Karnataka");
  assert.equal(p.area, "Marathahalli");
  assert.equal(p.city, "Bengaluru");
  assert.equal(p.pincode, undefined);
});

test("places outside India, and repeats, are left out", () => {
  const places = placesFrom(
    answer([
      benz,
      benz,
      { at: [-0.1276, 51.5072], props: { name: "London", countrycode: "GB" } },
      { at: [200, 16], props: { name: "Nowhere", countrycode: "IN" } }
    ])
  );
  assert.equal(places.length, 1);
});

test("an answer that is not a place list gives no places", () => {
  assert.deepEqual(placesFrom(null), []);
  assert.deepEqual(placesFrom({ features: "x" }), []);
  assert.deepEqual(placesFrom({ features: [{ geometry: { coordinates: ["a", "b"] }, properties: {} }] }), []);
});

test("search asks for places in India near the map, in English", async () => {
  const { get, asked } = photon(answer([benz]));
  const places = await searchPlaces("benz circle", { lat: 16.51, lng: 80.64 }, get);
  assert.equal(places[0].name, "Benz Circle");
  const url = new URL(asked[0]);
  assert.equal(url.searchParams.get("q"), "benz circle");
  assert.equal(url.searchParams.get("lang"), "en");
  assert.equal(url.searchParams.get("lat"), "16.51");
  assert.equal(url.searchParams.get("lon"), "80.64");
  assert.equal(url.searchParams.get("bbox"), "68,6,97.5,37.6");
});

test("the same search is answered once and then kept", async () => {
  const { get, asked } = photon(answer([benz]));
  await searchPlaces("Gandhi Nagar Kakinada", null, get);
  await searchPlaces("gandhi nagar kakinada ", null, get);
  assert.equal(asked.length, 1);
});

test("a failed search says so, so the owner moves the map by hand", async () => {
  const { get } = photon({}, 503);
  await assert.rejects(() => searchPlaces("anything at all", null, get), /Search isn't working right now/);
});

test("the place under the pin is looked up at about 11 m, so nearby pins share one answer", async () => {
  const { get, asked } = photon(answer([benz]));
  const p = await nearbyPlace({ lat: 16.499512, lng: 80.656388 }, get);
  assert.equal(p?.name, "Benz Circle");
  await nearbyPlace({ lat: 16.499538, lng: 80.656421 }, get);
  assert.equal(asked.length, 1);
  const url = new URL(asked[0]);
  assert.equal(url.pathname, "/reverse");
  assert.equal(url.searchParams.get("lat"), "16.4995");
  assert.equal(url.searchParams.get("lon"), "80.6564");
});

test("no place under the pin gives null, not an error", async () => {
  const { get } = photon(answer([]));
  assert.equal(await nearbyPlace({ lat: 17.1, lng: 81.1 }, get), null);
});

const HSR = { lat: 12.9116, lng: 77.6474 };
/** A square `half` degrees to each side, as the map gives an edge: longitude first and the first corner again at the end. */
const square = (lat: number, lng: number, half: number) => [[lng - half, lat - half], [lng + half, lat - half], [lng + half, lat + half], [lng - half, lat + half], [lng - half, lat - half]];

test("an area's edge comes from the map, the piece around the place chosen", async () => {
  const { get, asked } = photon([
    { category: "place", geojson: { type: "Point", coordinates: [77.6474, 12.9116] } },
    { category: "amenity", geojson: { type: "Polygon", coordinates: [square(12.9116, 77.6474, 0.001)] } },
    { category: "boundary", geojson: { type: "Polygon", coordinates: [square(13.1, 77.6, 0.01)] } },
    { category: "place", geojson: { type: "MultiPolygon", coordinates: [[square(12.94, 77.6474, 0.002)], [square(12.9116, 77.6474, 0.01)]] } }
  ]);
  const edge = await edgeFor("HSR Layout", "Bengaluru", HSR, get);
  assert.deepEqual(edge, [[12.9016, 77.6374], [12.9016, 77.6574], [12.9216, 77.6574], [12.9216, 77.6374]]);
  const url = new URL(asked[0]);
  assert.equal(url.host, "nominatim.openstreetmap.org");
  assert.equal(url.searchParams.get("q"), "HSR Layout, Bengaluru");
  assert.equal(url.searchParams.get("polygon_geojson"), "1");
  assert.equal(url.searchParams.get("countrycodes"), "in");
  await edgeFor("hsr layout", "bengaluru", HSR, get);
  assert.equal(asked.length, 1, "asked once a day at most");
});

test("where the map has no edge for an area, or one far away or far too large, there is none", async () => {
  const only = (geojson: unknown, category = "place") => photon([{ category, geojson }]).get;
  assert.equal(await edgeFor("Benz Circle", "Vijayawada", HSR, only({ type: "Point", coordinates: [80.65, 16.49] })), null);
  assert.equal(await edgeFor("Far Away", "Bengaluru", HSR, only({ type: "Polygon", coordinates: [square(13.1, 77.6, 0.01)] })), null);
  assert.equal(await edgeFor("All Of It", "Bengaluru", HSR, only({ type: "Polygon", coordinates: [square(12.9116, 77.6474, 0.3)] })), null);
  assert.equal(await edgeFor("Odd One", "Bengaluru", HSR, only({ type: "Polygon", coordinates: "x" })), null);
  assert.equal(await edgeFor("Nothing", "Bengaluru", HSR, photon(null).get), null);
  await assert.rejects(edgeFor("Busy Day", "Bengaluru", HSR, photon({}, 503).get), /isn't working/);
});
