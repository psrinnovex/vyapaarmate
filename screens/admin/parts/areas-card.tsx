"use client";

import { useEffect, useRef, useState } from "react";
import { areaLabel, areaProblem, areaSize, areaTitle, areaWords, kmWords, NEAR_KM, pinsOf, shaped, type OpenArea } from "@/features/areas";
import { findPlaces, type Place } from "@/features/geo";
import { CORNERS, roundShape, type Shape } from "@/features/shape";
import Link from "@/ui/link";
import { AreaMap } from "@/ui/map";
import { Icon, Sheet, Tick, toast } from "@/ui/vm";
import { useCan } from "./can";
import { Confirm } from "./kit";
import { Card, EditButton, Field, Form, type Edit, type FormProps, type Send } from "./settings-kit";

/**
 * Settings, Areas: where VyapaarMate is open (features/areas.ts), one area at a time. Everywhere else
 * customers and new shops see that we will be there soon and can leave their number; who is waiting where is
 * on the pre-registrations page.
 */

type Start = { words: string; pin: string };
type Open = { kind: "area"; area: OpenArea | null; start?: Start } | { kind: "close"; area: OpenArea } | { kind: "map" } | { kind: "everywhere" } | { kind: "only" } | null;

const NEW: OpenArea = { id: "", name: "", city: "", also: null, lat: 0, lng: 0, km: 0, near: NEAR_KM.usual, pins: [] };

/** The area's own edge from the map, or null where the map has none or can't be asked. */
const edgeOnMap = (name: string, city: string, at: Place): Promise<Shape | null> =>
  fetch(`/api/v2/admin/area-edge?${new URLSearchParams({ name, city, at: `${at.lat},${at.lng}` })}`)
    .then(async (answer) => (answer.ok ? ((await answer.json()) as { shape: Shape | null }).shape : null))
    .catch(() => null);

/** Finds the area on the map; choosing one fills in its name, city, edge and PIN code. */
function AreaSearch({ start, onPick }: { start: string; onPick: (place: Place) => void }) {
  const [q, setQ] = useState(start);
  const [found, setFound] = useState<{ q: string; places: Place[]; error?: string } | null>(null);
  const words = q.trim();
  useEffect(() => {
    if (words.length < 3) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      findPlaces(words, null, stop.signal)
        .then((places) => setFound({ q: words, places: places.slice(0, 5) }))
        .catch((e: Error) => stop.signal.aborted || setFound({ q: words, places: [], error: e.message }));
    }, 300);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [words]);
  const here = words.length >= 3 && found?.q === words ? found : null;
  return (
    <div>
      <Field label="Find the area" type="search" value={q} onChange={setQ} placeholder="HSR Layout, Bengaluru" autoComplete="off" />
      <ul className="set-found" aria-live="polite">
        {here?.places.map((place) => (
          <li key={`${place.lat}${place.lng}${place.name}`}>
            <button type="button" className="shop-plain" onClick={() => onPick(place)}>
              <Icon name="pin" size={18} />
              <span>
                {place.name}
                <span className="muted">{place.detail}</span>
              </span>
            </button>
          </li>
        ))}
        {here && !here.places.length && <li className="muted">{here.error ?? "Nothing by that name. Try a nearby area or the PIN code."}</li>}
      </ul>
    </div>
  );
}

function AreaForm({ edit, send, onClose, area, start }: FormProps & { area: OpenArea | null; start?: Start }) {
  const [value, setValue] = useState<OpenArea>(area ?? NEW);
  const [pins, setPins] = useState(area ? area.pins.join(", ") : (start?.pin ?? ""));
  /** Where the edge came from: being asked for, the map's own, or a start to draw from. */
  const [from, setFrom] = useState<"asking" | "map" | "start" | null>(null);
  const [past, setPast] = useState<(Shape | undefined)[]>([]);
  const asked = useRef(0);
  const next = { ...value, pins: pinsOf(pins) };
  // A whole city, opened before areas.
  const all = !!area && !area.city;
  const corners = value.shape?.length ?? 0;
  const drawing = !!value.shape && corners < CORNERS.least;
  const pick = async (place: Place) => {
    const city = place.city || place.name;
    const turn = ++asked.current;
    setValue({ ...value, name: place.name, city, lat: place.lat, lng: place.lng });
    if (place.pincode) setPins(pinsOf(`${pins} ${place.pincode}`).join(", "));
    setFrom("asking");
    const edge = await edgeOnMap(place.name, city, place);
    if (turn !== asked.current) return;
    setValue((now) => shaped({ ...now, shape: edge ?? roundShape({ lat: place.lat, lng: place.lng, km: 1 }, 8) }));
    setFrom(edge ? "map" : "start");
  };
  const reshape = (shape: Shape | undefined) => setValue((now) => shaped({ ...now, shape }));
  const mark = (shape: Shape) => {
    setPast([...past, value.shape]);
    reshape(shape);
    setFrom(null);
  };
  const again = () => {
    asked.current++;
    setValue(NEW);
    setPins("");
    setPast([]);
    setFrom(null);
  };
  return (
    <Form
      title={area ? areaTitle(area) : "Open an area"}
      lead="Customers there can find shops, and shops there can join, as soon as you save"
      save={area ? "Save" : "Open the area"}
      problem={areaProblem(next, edit.cities.cities)}
      onClose={onClose}
      onSave={() => send({ part: "area", value: next }, area ? `${next.name} saved` : `${next.name} is open`)}
    >
      {!value.lat ? (
        <AreaSearch start={start?.words ?? ""} onPick={(place) => void pick(place)} />
      ) : (
        <>
          <div className="set-pair">
            <Field label="Name" value={value.name} onChange={(name) => setValue({ ...value, name })} maxLength={40} hint="As customers and shops see it" />
            {all ? (
              <Field label="Another name" value={value.also ?? ""} onChange={(also) => setValue({ ...value, also: also || null })} maxLength={40} hint="If people use one" />
            ) : (
              <Field label="City or town" value={value.city ?? ""} onChange={(city) => setValue({ ...value, city })} maxLength={40} hint="The same as the name for a whole small town" />
            )}
          </div>
          <div>
            <div className="set-map">
              {from === "asking" ? <div className="pinmap-wait">Finding the area&apos;s edge</div> : <AreaMap areas={edit.cities.cities.filter((one) => one.id !== value.id && one.city)} setting={value} onShape={mark} />}
            </div>
            <p className="set-edge">
              <b className="num" style={{ fontWeight: 600 }} aria-live="polite">
                {drawing ? `${corners} of at least ${CORNERS.least} corners` : from === "asking" ? "" : areaSize({ ...value, near: 0 })}
              </b>
              <button type="button" className="set-copy" disabled={!past.length} onClick={() => (reshape(past.at(-1)), setPast(past.slice(0, -1)))}>
                Undo
              </button>
              <button type="button" className="set-copy" disabled={from === "asking" || corners === 0 && !!value.shape} onClick={() => mark([])}>
                Draw it from the start
              </button>
            </p>
            <p className="hint" style={{ marginTop: 4 }}>
              {drawing
                ? "Tap the map at each corner of the area, one after the other"
                : corners >= CORNERS.most
                  ? `An area has at most ${CORNERS.most} corners. Tap one to take it away, then add another.`
                  : `${from === "map" ? "This is the area's edge on the map. " : from === "start" ? "The map has no edge for this area, so fit this one to its streets. " : ""}Drag a corner to move it, tap the map to add one, tap a corner to take it away.`}
            </p>
          </div>
          {value.shape && (
            <label className="lbl">
              <span style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                Streets around it that count too
                <span className="num">{value.near ? kmWords(value.near) : "None"}</span>
              </span>
              <input type="range" min={0} max={NEAR_KM.most} step={NEAR_KM.step} value={value.near ?? 0} onChange={(e) => setValue(shaped({ ...value, near: Number(e.target.value) }))} style={{ height: 32, accentColor: "#000" }} />
              <span className="hint">People and shops in the lighter band around the area get in too. Everyone past it sees that we will be there soon.</span>
            </label>
          )}
          <Field label={all ? "PIN codes start with" : "PIN codes"} value={pins} onChange={setPins} inputMode="numeric" placeholder={all ? "560, 562" : "560102, 560034"} hint="To sort the waiting list, where people give a PIN code and no place on the map" />
          {!area && (
            <p style={{ fontSize: 15 }}>
              <button type="button" className="set-copy" onClick={again}>
                Find another area
              </button>
            </p>
          )}
        </>
      )}
    </Form>
  );
}

/** Opening all of India at once is one tick away from a wrong tap, so it is asked twice. */
function EverywhereForm({ send, onClose }: { send: Send; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Form title="Open all over India" lead="Customers everywhere can find shops and shops anywhere can join. Nobody sees that we will be there soon" save="Open everywhere" problem={sure ? null : "Tick the box first"} onClose={onClose} onSave={() => send({ part: "everywhere", on: true }, "VyapaarMate is open all over India")}>
      <Tick on={sure} onChange={setSure}>
        Our team can check and help shops from any state
      </Tick>
    </Form>
  );
}

export function AreasCard({ edit, send }: { edit: Edit; send: Send }) {
  const can = useCan();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const { cities: areas, everywhere, shops } = edit.cities;
  const change = can("platform.launch");
  const act = (part: Record<string, unknown>, done: string) => {
    close();
    void send(part, done).catch((e: Error) => toast(e.message, { tone: "bad" }));
  };
  // "Open here" on the waiting list lands with the area's name and PIN code, ready to search.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    const words = asked.get("open-area");
    if (!words || !change) return;
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, from the link
    setOpen({ kind: "area", area: null, start: { words: words.slice(0, 60), pin: (asked.get("pin") ?? "").slice(0, 6) } });
  }, [change]);
  const listed = [...areas].sort((a, b) => (a.city ?? "").localeCompare(b.city ?? "") || a.name.localeCompare(b.name));
  const city = areas.find((one) => !one.city);
  const words = areaWords({ everywhere: false, cities: areas });
  const left = open?.kind === "close" ? areaWords({ everywhere: false, cities: areas.filter((one) => one.id !== open.area.id) }) : "";
  return (
    <Card
      id="areas"
      title="Areas"
      note={everywhere ? "Open all over India: customers and shops anywhere can use VyapaarMate" : "Customers find shops, and new shops join, only in these areas. Everyone else sees that we will be there soon and can leave their number."}
      changed={edit.changed.cities}
      action={change && (everywhere ? <EditButton onClick={() => setOpen({ kind: "only" })}>Only these areas</EditButton> : <EditButton onClick={() => setOpen({ kind: "area", area: null })}>Open an area</EditButton>)}
    >
      <ul className="set-guests" style={{ marginTop: 12, opacity: everywhere ? 0.6 : 1 }}>
        {listed.map((area) => (
          <li key={area.id}>
            <span>
              <b style={{ fontWeight: 600 }}>{areaTitle(area)}</b>
              <span className="muted">
                {areaSize(area)}, {shops.inside[area.id] ?? 0} {shops.inside[area.id] === 1 ? "shop" : "shops"}
              </span>
            </span>
            {change && !everywhere && (
              <span style={{ flex: "none", gap: 0 }}>
                <EditButton label={`Edit ${areaTitle(area)}`} onClick={() => setOpen({ kind: "area", area })} />
                {areas.length > 1 && (
                  <EditButton danger label={`Close ${areaTitle(area)}`} onClick={() => setOpen({ kind: "close", area })}>
                    Close
                  </EditButton>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {change && !everywhere && city && (
        <p className="panel" style={{ marginTop: 12, padding: "12px 16px", fontSize: 15, lineHeight: 1.5 }}>
          {areas.length > 1 ? `To launch area by area, close ${areaTitle(city).replace("All", "all")}. Only the other areas on this list stay open.` : `All of ${city.name} is open. To launch area by area, open the areas you start with, then close all of ${city.name}.`}
        </p>
      )}
      {!everywhere && shops.outside.length > 0 && (
        <details style={{ marginTop: 12, fontSize: 15 }}>
          <summary>
            {shops.outside.length === 1 ? "1 approved shop is" : `${shops.outside.length} approved shops are`} outside these areas
          </summary>
          <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>
            Their own link, QR and orders keep working. Customers nearby don&apos;t find them until you open their area.
          </p>
          <ul className="set-guests" style={{ marginTop: 8 }}>
            {shops.outside.map((shop) => (
              <li key={shop.slug}>
                <span>
                  <Link href={`/admin/shops/${shop.slug}`} transitionTypes={["nav-forward"]} translate="no">
                    {shop.name}
                  </Link>
                  <span className="muted">{[shop.area, shop.city].filter(Boolean).join(", ")}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p style={{ marginTop: 12, fontSize: 15, display: "flex", flexWrap: "wrap", gap: "8px 20px" }}>
        <button type="button" className="set-copy" onClick={() => setOpen({ kind: "map" })}>
          See these areas on a map
        </button>
        {!everywhere && <Link href="/admin/pre-registrations">See who is waiting, by area</Link>}
        {change && !everywhere && (
          <button type="button" className="set-copy" onClick={() => setOpen({ kind: "everywhere" })}>
            Open all over India
          </button>
        )}
      </p>
      <Sheet open={open?.kind === "area" || open?.kind === "everywhere" || open?.kind === "map"} onClose={close} label={open?.kind === "everywhere" ? "Open all over India" : open?.kind === "map" ? "Areas on a map" : "Area"} dialog>
        {open?.kind === "area" && <AreaForm edit={edit} send={send} onClose={close} area={open.area} start={open.start} />}
        {open?.kind === "everywhere" && <EverywhereForm send={send} onClose={close} />}
        {open?.kind === "map" && (
          <div className="pinmap-sheet">
            <p className="d" style={{ fontSize: 24 }}>
              {areaLabel({ everywhere: false, cities: areas })}
            </p>
            <AreaMap areas={areas} />
            <button type="button" className="btn out" onClick={close}>
              Close
            </button>
          </div>
        )}
      </Sheet>
      <Confirm
        open={open?.kind === "close"}
        onClose={close}
        title={`Close ${open?.kind === "close" ? areaTitle(open.area).replace("All", "all") : "the area"}`}
        body={`VyapaarMate stays open in ${left}. Everywhere else customers stop finding shops and no new shop can join. Shops you approved keep their link, QR and orders.`}
        confirm="Close it"
        onConfirm={() => open?.kind === "close" && act({ part: "close-area", id: open.area.id }, `Open in ${left}`)}
      />
      <Confirm
        open={open?.kind === "only"}
        onClose={close}
        title="Only these areas"
        body={`VyapaarMate stays open in ${words}. Everyone else sees that we will be there soon.`}
        confirm="Only these areas"
        tone="ink"
        onConfirm={() => act({ part: "everywhere", on: false }, `Open in ${words}`)}
      />
    </Card>
  );
}
