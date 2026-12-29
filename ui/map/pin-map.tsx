"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { GeoJSONSource, Map as MapLibre } from "maplibre-gl";
import type { OpenArea } from "@/features/areas";
import { findPlaces, inIndia, mapsLink, placeNear, type LatLng, type Place } from "@/features/geo";
import type { MapPurpose } from "@/features/map-bridge";
import { CORNERS, roundShape, withCorner, type Shape } from "@/features/shape";
import { readPosition } from "@/features/sync/here";
import { Icon, toast } from "@/ui/vm";
import { borderLayers, INDIA_VIEW } from "./borders";
import { around } from "./strip";

/**
 * Real maps for the shop pin (docs/reach.md): OpenStreetMap through OpenFreeMap's free vector tiles
 * (no key, no cost; the attribution sits in the map's corner) drawn by MapLibre (BSD-3). Search and
 * the street under the pin come from this server (GET /api/v2/geo/search and /place).
 */
export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const INDIA: LatLng = { lat: 22.5, lng: 79.5 };
const CLOSE = 17;
/** Below this zoom one finger's width is a street or more, so the owner zooms in before using the spot. */
const EXACT = 15;

let library: Promise<typeof import("maplibre-gl")> | null = null;
/** MapLibre loads only when a map opens; its worker is served from /vendor (same origin, for the CSP). */
function loadLibrary() {
  library ??= import("maplibre-gl").then((m) => {
    m.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${m.getVersion()}`);
    return m;
  });
  return library;
}

const exact = (p: { lat: number; lng: number }): LatLng => ({ lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 });

/** The pin: black, with the logo green at its head. Its tip is the spot. */
function PinShape() {
  return (
    <svg viewBox="0 0 40 52" width="40" height="52" aria-hidden>
      <path d="M20 51C20 51 4 34 4 20a16 16 0 0 1 32 0c0 14-16 31-16 31z" fill="#000" />
      <circle cx="20" cy="20" r="8" fill="#fff" />
      <circle cx="20" cy="20" r="5" fill="#1ec926" />
    </svg>
  );
}

/** Opens a map in `box`, and closes it when the component goes. `onMap` runs once it is made. */
function useMapIn(box: React.RefObject<HTMLDivElement | null>, center: LatLng, zoom: number, onMap: (map: MapLibre, lib: typeof import("maplibre-gl")) => void) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const mapRef = useRef<MapLibre | null>(null);
  const first = useRef({ center, zoom, onMap });
  useEffect(() => {
    let gone = false;
    let map: MapLibre | null = null;
    const slow = window.setTimeout(() => !gone && setState((s) => (s === "loading" ? "failed" : s)), 20_000);
    loadLibrary()
      .then((lib) => {
        if (gone || !box.current) return;
        const { center: c, zoom: z, onMap: ready } = first.current;
        map = new lib.Map({
          container: box.current,
          style: MAP_STYLE,
          center: [c.lng, c.lat],
          zoom: z,
          maxZoom: 19,
          minZoom: 3,
          maxBounds: INDIA_VIEW,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: false
        });
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation();
        mapRef.current = map;
        // No borders on the map (see borders.ts); runs again whenever the style changes.
        const live = map;
        live.on("styledata", () => {
          for (const id of borderLayers(live.getStyle()?.layers as Parameters<typeof borderLayers>[0])) live.setLayoutProperty(id, "visibility", "none");
        });
        map.once("load", () => {
          window.clearTimeout(slow);
          if (!gone) setState("ready");
        });
        ready(map, lib);
      })
      .catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      window.clearTimeout(slow);
      map?.remove();
      mapRef.current = null;
    };
  }, [box]);
  return { state, mapRef };
}

function MapNote({ state }: { state: "loading" | "ready" | "failed" }) {
  if (state === "ready") return null;
  return (
    <div className="pinmap-note" role={state === "failed" ? "alert" : "status"}>
      {state === "loading" ? (
        <span className="muted">Opening the map</span>
      ) : (
        <>
          <b style={{ fontWeight: 600 }}>The map didn&apos;t open</b>
          <span className="muted">Check the internet and open it again, or use the other ways to set the pin</span>
        </>
      )}
    </div>
  );
}

function ZoomTools({ map, extra }: { map: () => MapLibre | null; extra?: React.ReactNode }) {
  return (
    <div className="pinmap-tools">
      {extra}
      <div className="group">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => map()?.zoomIn({ duration: 200 })}>
          <Icon name="plus" size={20} />
        </button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => map()?.zoomOut({ duration: 200 })}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M5 12h14" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/** Where the address typed so far is: the whole of it first, then less of it, then the pincode alone. */
function guesses(hint: string) {
  const parts = hint
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pincode = hint.match(/\b[1-9]\d{5}\b/)?.[0];
  const tries: string[] = [];
  for (let i = 0; i < parts.length && tries.length < 2; i++) {
    const t = parts.slice(i).join(", ");
    if (t.replace(/\b[1-9]\d{5}\b/, "").trim().length >= 3) tries.push(t);
  }
  if (pincode) tries.push(pincode);
  return [...new Set(tries)].slice(0, 3);
}

/** What the map says, by what the pin is for: the shop's door, or where a customer wants shops near. */
const WORDS: Record<MapPurpose, { tip: string; zoomTip: string; zoomButton: string }> = {
  shop: { tip: "Drag the map until the pin is on the shop's door", zoomTip: "Zoom in until you can see the shop's street", zoomButton: "Zoom in to the shop" },
  here: { tip: "Drag the map until the pin is on your street, or search above", zoomTip: "Zoom in until you can see your street", zoomButton: "Zoom in to your street" }
};

export interface PinPickerProps {
  /** The pin as it is now; the map opens there. */
  start: LatLng | null | undefined;
  /** The address typed so far: with no pin yet, the map opens at it. */
  hint?: string;
  /** The pin, with the place under it when the map knows it. */
  onPick: (pin: LatLng, place: Place | null) => void;
  onCancel: () => void;
  /** Reads where the device is. The phone app passes its own, so the phone's location is used. */
  locate?: () => Promise<LatLng>;
  /** What the pin is for; the words follow it. */
  purpose?: MapPurpose;
  /** With no pin and no address yet, go to where the device is as the map opens. */
  locateFirst?: boolean;
}

/**
 * Set the pin on a real map: the map moves under a fixed pin (drag it, tap a spot, or search), and the
 * street under the pin shows below so it can be compared with the address.
 */
export default function PinPicker({ start, hint = "", onPick, onCancel, locate = readPosition, purpose = "shop", locateFirst = false }: PinPickerProps) {
  const words = WORDS[purpose];
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const has = !!start && inIndia(start);
  const [center, setCenter] = useState<LatLng>(has ? exact(start) : INDIA);
  const [zoom, setZoom] = useState(has ? CLOSE : 4);
  const [touched, setTouched] = useState(false);
  const [under, setUnder] = useState<{ spot: string; place: Place | null } | null>(null);
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState(false);
  const [answer, setAnswer] = useState<{ words: string; places: Place[]; note?: string } | null>(null);
  const [active, setActive] = useState(-1);
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  const landed = useRef(0);

  const { state, mapRef } = useMapIn(box, has ? exact(start) : INDIA, has ? CLOSE : 4, (map) => {
    map.on("movestart", (e) => {
      stage.current?.classList.add("moving");
      stage.current?.classList.remove("landed");
      if ((e as { originalEvent?: unknown }).originalEvent) setTouched(true);
    });
    map.on("moveend", () => {
      const el = stage.current;
      el?.classList.remove("moving");
      el?.classList.add("landed");
      window.clearTimeout(landed.current);
      landed.current = window.setTimeout(() => el?.classList.remove("landed"), 650);
      setCenter(exact(map.getCenter()));
      setZoom(map.getZoom());
    });
    map.on("click", (e) => {
      setTouched(true);
      map.easeTo({ center: e.lngLat, duration: 320 });
    });
  });
  const map = () => mapRef.current;

  const findMe = (failed?: () => void) => {
    setLocating(true);
    locate()
      .then((p) => {
        setTouched(true);
        map()?.flyTo({ center: [p.lng, p.lat], zoom: CLOSE, duration: 900, essential: true });
      })
      .catch((error: Error) => {
        toast(error.message, { tone: "bad", ms: 5000 });
        failed?.();
      })
      .finally(() => setLocating(false));
  };

  // With no pin yet, open at the address typed so far (or, if asked, at where the device is).
  useEffect(() => {
    if (has || state !== "ready") return;
    const tries = guesses(hint);
    if (!tries.length) {
      if (locateFirst) findMe(() => input.current?.focus());
      else input.current?.focus();
      return;
    }
    let live = true;
    (async () => {
      for (const t of tries) {
        const places = await findPlaces(t, null).catch(() => []);
        if (!live) return;
        if (places[0]) {
          map()?.jumpTo({ center: [places[0].lng, places[0].lat], zoom: places[0].name === t.match(/\b[1-9]\d{5}\b/)?.[0] ? 14 : 16 });
          return;
        }
      }
      if (live) input.current?.focus();
    })();
    return () => {
      live = false;
    };
    // Runs once, when the map is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // The street under the pin, read a moment after the map stops.
  const spot = `${center.lat},${center.lng}`;
  const lookable = state === "ready" && zoom >= EXACT - 1 && inIndia(center);
  useEffect(() => {
    if (!lookable) return;
    const stop = new AbortController();
    const at = `${center.lat},${center.lng}`;
    const t = window.setTimeout(() => {
      placeNear(center, stop.signal)
        .then((p) => setUnder({ spot: at, place: p }))
        .catch(() => !stop.signal.aborted && setUnder({ spot: at, place: null }));
    }, 450);
    return () => {
      window.clearTimeout(t);
      stop.abort();
    };
  }, [center, lookable]);
  const place = lookable && under?.spot === spot ? under.place : null;
  const looking = lookable && under?.spot !== spot;

  // Places for what is typed, a moment after typing stops.
  const typedWords = q.trim();
  const asking = typed && typedWords.length >= 3;
  useEffect(() => {
    if (!asking) return;
    const stop = new AbortController();
    const t = window.setTimeout(() => {
      findPlaces(typedWords, zoom >= 9 ? center : null, stop.signal)
        .then((places) => {
          setAnswer({ words: typedWords, places });
          setActive(places.length ? 0 : -1);
        })
        .catch((error: Error) => !stop.signal.aborted && setAnswer({ words: typedWords, places: [], note: error.message }));
    }, 320);
    return () => {
      window.clearTimeout(t);
      stop.abort();
    };
    // The map's place only biases the search; moving the map doesn't search again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedWords, asking]);
  const found = asking && answer?.words === typedWords ? answer.places : null;
  const searching = asking && answer?.words !== typedWords;

  const go = (p: Place) => {
    setQ(p.name);
    setTyped(false);
    setTouched(true);
    map()?.flyTo({ center: [p.lng, p.lat], zoom: CLOSE, duration: 900, essential: true });
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!found?.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (e.key === "Enter" && found[active]) {
      e.preventDefault();
      go(found[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setTyped(false);
    }
  };

  const inside = inIndia(center);
  const near = zoom >= EXACT;
  const use = () => {
    if (!inside || picking) return;
    if (!near) {
      map()?.easeTo({ zoom: CLOSE, duration: 600 });
      return;
    }
    const pin = exact(center);
    if (under?.spot === spot) return onPick(pin, under.place);
    // The street under the pin isn't read yet: wait for it a short while, then go with or without it.
    setPicking(true);
    const stop = new AbortController();
    const t = window.setTimeout(() => stop.abort(), 4000);
    placeNear(pin, stop.signal)
      .then((p) => onPick(pin, p))
      .catch(() => onPick(pin, null))
      .finally(() => {
        window.clearTimeout(t);
        setPicking(false);
      });
  };

  return (
    <div className="pinmap">
      <div className="pinmap-find">
        <span className="inp">
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setTyped(true);
            }}
            onKeyDown={onKey}
            placeholder="Search a street, area or landmark"
            aria-label="Search a street, area or landmark"
            role="combobox"
            aria-expanded={!!found}
            aria-controls={listId}
            aria-activedescendant={found && active >= 0 ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            enterKeyHint="search"
            type="search"
          />
          {searching ? (
            <span className="muted" style={{ fontSize: 13, paddingRight: 10 }}>
              Finding
            </span>
          ) : q ? (
            <button
              type="button"
              className="btn ghost sm"
              aria-label="Clear the search"
              style={{ width: 40, padding: 0 }}
              onClick={() => {
                setQ("");
                setTyped(false);
                input.current?.focus();
              }}
            >
              <Icon name="close" size={18} />
            </button>
          ) : null}
        </span>
        {found && (
          <ul className="pinmap-list" id={listId} role="listbox" aria-label="Places">
            {found.length ? (
              found.map((p, i) => (
                <li key={`${p.lat},${p.lng},${i}`} role="presentation">
                  <button type="button" id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(p)}>
                    <span>{p.name}</span>
                    {p.detail && <span className="dt">{p.detail}</span>}
                  </button>
                </li>
              ))
            ) : (
              <li className="none">{answer?.note ?? "No place found. Try the area or a landmark nearby"}</li>
            )}
          </ul>
        )}
      </div>
      <div className="pinmap-stage" ref={stage}>
        <div className="pinmap-canvas" ref={box} />
        <div className="pinmap-pin" aria-hidden>
          <span className="shadow" />
          <span className="ring" />
          <PinShape />
        </div>
        {state === "ready" && (
          <p className="pinmap-tip" data-gone={touched} aria-hidden={touched}>
            {words.tip}
          </p>
        )}
        <ZoomTools
          map={map}
          extra={
            <div className="group">
              <button type="button" aria-label="Go to where I am" title="Go to where I am" aria-busy={locating} onClick={() => findMe()}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
              </button>
            </div>
          }
        />
        <MapNote state={state} />
      </div>
      <div className="pinmap-at" aria-live="polite">
        <Icon name="pin" size={20} />
        <p className="where">
          {!inside ? (
            <b>Move the pin to a place in India</b>
          ) : !near ? (
            <b>{words.zoomTip}</b>
          ) : looking && !place ? (
            <span className="muted">Finding the street</span>
          ) : place ? (
            <>
              <b>Near {place.name}</b>
              {place.detail && (
                <>
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    {place.detail}
                  </span>
                </>
              )}
            </>
          ) : (
            <b>Pin here</b>
          )}
          <br />
          <span className="num">
            {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
          </span>
        </p>
      </div>
      <div className="pinmap-go">
        <button type="button" className="btn out" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn signal" disabled={!inside || state !== "ready" || picking} aria-busy={picking} onClick={use}>
          {near ? "Use this spot" : words.zoomButton}
        </button>
      </div>
    </div>
  );
}

/** A pin shown on a real map, to compare with the address. */
export function PinView({ pin }: { pin: LatLng }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null | undefined>(undefined);
  const { state, mapRef } = useMapIn(box, pin, CLOSE - 1, (map, lib) => {
    const el = document.createElement("div");
    el.className = "pinmap-marker";
    el.innerHTML = '<svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true"><path d="M20 51C20 51 4 34 4 20a16 16 0 0 1 32 0c0 14-16 31-16 31z" fill="#000"/><circle cx="20" cy="20" r="8" fill="#fff"/><circle cx="20" cy="20" r="5" fill="#1ec926"/></svg>';
    new lib.Marker({ element: el, anchor: "bottom" }).setLngLat([pin.lng, pin.lat]).addTo(map);
  });
  useEffect(() => {
    const stop = new AbortController();
    placeNear(pin, stop.signal)
      .then(setPlace)
      .catch(() => !stop.signal.aborted && setPlace(null));
    return () => stop.abort();
  }, [pin]);
  const map = () => mapRef.current;
  return (
    <div className="pinmap">
      <div className="pinmap-stage">
        <div className="pinmap-canvas" ref={box} />
        <ZoomTools
          map={map}
          extra={
            <div className="group">
              <button type="button" aria-label="Back to the pin" title="Back to the pin" onClick={() => map()?.flyTo({ center: [pin.lng, pin.lat], zoom: CLOSE - 1, duration: 600 })}>
                <Icon name="pin" size={20} />
              </button>
            </div>
          }
        />
        <MapNote state={state} />
      </div>
      <div className="pinmap-at">
        <Icon name="pin" size={20} />
        <p className="where">
          {place === undefined ? <span className="muted">Finding the street</span> : place ? <b>Near {place.name}</b> : <b>Pin</b>}
          {place?.detail && (
            <>
              <br />
              <span className="muted" style={{ fontSize: 14 }}>
                {place.detail}
              </span>
            </>
          )}
          <br />
          <span className="num">
            {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
          </span>
        </p>
        <a className="tbtn" href={mapsLink(pin)} target="_blank" rel="noreferrer">
          Google Maps
        </a>
      </div>
    </div>
  );
}

const edgeOf = (area: OpenArea) => area.shape ?? roundShape(area, 72);
/** A line as GeoJSON has it: longitude first, and back to where it began. */
const closed = (shape: Shape) => [...shape, shape[0]].map(([lat, lng]) => [lng, lat]);

type Drawn = { on: boolean; edge: Shape; near: number };
/** The areas themselves, and a lighter band for the streets around each that count as in it. */
function features(drawn: Drawn[]): GeoJSON.Feature[] {
  const feature = (on: boolean, band: boolean, geometry: GeoJSON.Geometry): GeoJSON.Feature => ({ type: "Feature", properties: { on, band }, geometry });
  return drawn.flatMap(({ on, edge, near }) => {
    if (edge.length < 2) return [];
    if (edge.length === 2) return [feature(on, false, { type: "LineString", coordinates: closed(edge) })];
    const area = feature(on, false, { type: "Polygon", coordinates: [closed(edge)] });
    return near ? [area, feature(on, true, { type: "Polygon", coordinates: [...around(edge, near), edge].map(closed) })] : [area];
  });
}

/**
 * Open areas on a real map. The one being set is green: a tap on the map adds a corner to its edge, a drag
 * moves one and a tap on a corner takes it away (the arrow keys and Delete do the same).
 */
export function AreaMap({ areas, setting, onShape }: { areas: OpenArea[]; setting?: OpenArea; onShape?: (shape: Shape) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const libRef = useRef<typeof import("maplibre-gl") | null>(null);
  const tap = useRef<(at: LatLng) => void>(() => undefined);
  const dragged = useRef(0);
  const focus = useRef(-1);
  // A whole city that is still a circle is changed by corners too, few enough to take hold of.
  const corners = setting && (setting.shape ?? roundShape(setting));
  const { state, mapRef } = useMapIn(box, setting ?? areas[0] ?? INDIA, setting ? 12 : 10, (map, lib) => {
    libRef.current = lib;
    // Letting go of a corner can count as a tap on the map below it.
    map.on("click", (e) => Date.now() - dragged.current > 300 && tap.current(exact(e.lngLat)));
    map.once("load", () => {
      map.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const color: ["case", ["get", "on"], string, string] = ["case", ["get", "on"], "#06702a", "#000"];
      map.addLayer({ id: "areas", type: "fill", source: "areas", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": color, "fill-opacity": ["case", ["get", "band"], ["case", ["get", "on"], 0.12, 0.04], ["case", ["get", "on"], 0.28, 0.12]] } });
      map.addLayer({ id: "areas-edge", type: "line", source: "areas", filter: ["!", ["get", "band"]], layout: { "line-join": "round" }, paint: { "line-color": color, "line-width": 2 } });
    });
  });
  useEffect(() => {
    tap.current = (at) => corners && onShape && corners.length < CORNERS.most && onShape(withCorner(corners, at));
  });
  // The numbers, not the objects: a form makes new objects as it draws.
  const others = JSON.stringify(areas.map((area): Drawn => ({ on: false, edge: edgeOf(area), near: area.shape ? (area.near ?? 0) : 0 })));
  const own = JSON.stringify(corners ?? null);
  const near = setting?.shape ? (setting.near ?? 0) : 0;
  const editable = !!onShape;
  const change = useRef(onShape);
  useEffect(() => {
    change.current = onShape;
  }, [onShape]);
  useEffect(() => {
    const [map, lib] = [mapRef.current, libRef.current];
    if (state !== "ready" || !map || !lib) return;
    const rest = JSON.parse(others) as Drawn[];
    const edge = JSON.parse(own) as Shape | null;
    const show = (now: Shape | null) => (map.getSource("areas") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: features([...rest, ...(now ? [{ on: true, edge: now, near }] : [])]) });
    show(edge);
    if (!edge || !editable) return;
    const moved = (i: number, { lng, lat }: { lng: number; lat: number }): Shape => {
      const at = exact({ lat, lng });
      return edge.map((corner, j) => (j === i ? [at.lat, at.lng] : corner));
    };
    const markers = edge.map(([lat, lng], i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "pinmap-corner";
      el.setAttribute("aria-label", `Corner ${i + 1} of ${edge.length}. Arrow keys move it, Enter takes it away`);
      const marker = new lib.Marker({ element: el, draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on("drag", () => show(moved(i, marker.getLngLat())));
      marker.on("dragend", () => {
        dragged.current = Date.now();
        change.current?.(moved(i, marker.getLngLat()));
      });
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (Date.now() - dragged.current > 300) change.current?.(edge.filter((_, j) => j !== i));
      });
      el.addEventListener("keydown", (e) => {
        const [x, y] = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, [number, number]>)[e.key] ?? [0, 0];
        const gone = e.key === "Delete" || e.key === "Backspace";
        if (!x && !y && !gone) return;
        e.preventDefault();
        e.stopPropagation();
        focus.current = gone ? Math.max(0, i - 1) : i;
        const from = map.project([lng, lat]);
        change.current?.(gone ? edge.filter((_, j) => j !== i) : moved(i, map.unproject([from.x + x, from.y + y])));
      });
      return marker;
    });
    // The corners are made again with every change, so the one being moved by keyboard keeps the focus.
    if (focus.current >= 0) markers[focus.current]?.getElement().focus({ preventScroll: true });
    focus.current = -1;
    return () => markers.forEach((marker) => marker.remove());
  }, [state, others, own, near, editable, mapRef]);
  // All of it in view to begin with, and again as the band around it grows; not while its corners move.
  const latest = useRef<Shape[]>([]);
  useEffect(() => {
    latest.current = corners ? [corners] : areas.map(edgeOf);
  });
  const overview = corners ? "" : others;
  useEffect(() => {
    const map = mapRef.current;
    const seen = latest.current.flat();
    if (state !== "ready" || !map || !seen.length) return;
    const [lats, lngs] = [seen.map(([lat]) => lat), seen.map(([, lng]) => lng)];
    const room = near / 111;
    map.fitBounds([[Math.min(...lngs) - room, Math.min(...lats) - room], [Math.max(...lngs) + room, Math.max(...lats) + room]], { padding: 32, duration: 320, maxZoom: 16 });
  }, [state, near, overview, mapRef]);
  return (
    <div className="pinmap-stage">
      <div className="pinmap-canvas" ref={box} />
      <ZoomTools map={() => mapRef.current} />
      <MapNote state={state} />
    </div>
  );
}
