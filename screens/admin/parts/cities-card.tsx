"use client";

import { useEffect, useState } from "react";
import { CITY_KM, cityProblem, cityWords, pinsOf, type City } from "@/features/cities";
import { findPlaces, type Place } from "@/features/geo";
import Link from "@/ui/link";
import { Icon, Sheet, Tick, toast } from "@/ui/vm";
import { useCan } from "./can";
import { Confirm } from "./kit";
import { Card, EditButton, Field, Form, type Edit, type FormProps, type Send } from "./settings-kit";

/**
 * Settings, Cities: where VyapaarMate is open (features/cities.ts). Everywhere else customers and new shops
 * see that we will be there soon and can leave their number; who is waiting where is on the
 * pre-registrations page.
 */

type Open = { kind: "city"; city: City | null; start?: string } | { kind: "close"; city: City } | { kind: "everywhere" } | { kind: "only" } | null;

const NEW: City = { id: "", name: "", also: null, lat: 0, lng: 0, km: 20, pins: [] };
/** What to call a found place: its town when it is part of one. */
const townName = (place: Place) => place.city || place.name;

/** Finds the city on the map; choosing one fills in its middle and the start of its PIN codes. */
function CitySearch({ start, onPick }: { start: string; onPick: (place: Place) => void }) {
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
      <Field label="Find the city" type="search" value={q} onChange={setQ} placeholder="Mysuru" autoComplete="off" />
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
        {here && !here.places.length && <li className="muted">{here.error ?? "Nothing by that name. Try the district or a nearby town."}</li>}
      </ul>
    </div>
  );
}

function CityForm({ edit, send, onClose, city, start = "" }: FormProps & { city: City | null; start?: string }) {
  const [value, setValue] = useState<City>(city ?? NEW);
  const [pins, setPins] = useState((city ?? NEW).pins.join(", "));
  const next = { ...value, pins: pinsOf(pins) };
  const pick = (place: Place) => {
    setValue({ ...value, name: townName(place), lat: place.lat, lng: place.lng });
    if (place.pincode) setPins(place.pincode.slice(0, 3));
  };
  return (
    <Form
      title={city ? city.name : "Open a city"}
      lead="Customers there can find shops, and shops there can join, as soon as you save"
      save={city ? "Save" : "Open the city"}
      problem={cityProblem(next, edit.cities.cities)}
      onClose={onClose}
      onSave={() => send({ part: "city", value: next }, city ? `${next.name} saved` : `${next.name} is open`)}
    >
      {!value.name && !city ? (
        <CitySearch start={start} onPick={pick} />
      ) : (
        <>
          <div className="set-pair">
            <Field label="Name" value={value.name} onChange={(name) => setValue({ ...value, name })} maxLength={40} hint="As customers and shops see it" />
            <Field label="Another name" value={value.also ?? ""} onChange={(also) => setValue({ ...value, also: also || null })} maxLength={40} placeholder="Mysore" hint="If people use one" />
          </div>
          <label className="lbl">
            <span style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              How far from the centre
              <span className="num">{value.km} km</span>
            </span>
            <input type="range" min={CITY_KM.least} max={CITY_KM.most} value={value.km} onChange={(e) => setValue({ ...value, km: Number(e.target.value) })} style={{ height: 32, accentColor: "#000" }} />
            <span className="hint">A shop or a customer outside this circle sees that we will be there soon</span>
          </label>
          <Field label="PIN codes start with" value={pins} onChange={setPins} inputMode="numeric" placeholder="570, 571" hint="Only to sort the waiting list, where people give a PIN code and no place on the map" />
          <p style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 15 }}>
            <a href={`https://www.openstreetmap.org/?mlat=${value.lat}&mlon=${value.lng}#map=10/${value.lat}/${value.lng}`} target="_blank" rel="noopener noreferrer">
              See the centre on a map
            </a>
            {!city && (
              <button type="button" className="set-copy" onClick={() => setValue(NEW)}>
                Find another city
              </button>
            )}
          </p>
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

export function CitiesCard({ edit, send }: { edit: Edit; send: Send }) {
  const can = useCan();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const { cities, everywhere, shops } = edit.cities;
  const change = can("platform.launch");
  const act = (part: Record<string, unknown>, done: string) => {
    close();
    void send(part, done).catch((e: Error) => toast(e.message, { tone: "bad" }));
  };
  // "Open here" on the waiting list lands with the town's name, ready to search.
  useEffect(() => {
    const town = new URLSearchParams(window.location.search).get("open-city");
    if (!town || !change) return;
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, from the link
    setOpen({ kind: "city", city: null, start: town.slice(0, 40) });
  }, [change]);
  return (
    <Card
      id="cities"
      title="Cities"
      note={everywhere ? "Open all over India: customers and shops anywhere can use VyapaarMate" : "Customers find shops, and new shops join, only in these cities. Everyone else sees that we will be there soon and can leave their number."}
      changed={edit.changed.cities}
      action={change && (everywhere ? <EditButton onClick={() => setOpen({ kind: "only" })}>Only these cities</EditButton> : <EditButton onClick={() => setOpen({ kind: "city", city: null })}>Open a city</EditButton>)}
    >
      <ul className="set-guests" style={{ marginTop: 12, opacity: everywhere ? 0.6 : 1 }}>
        {cities.map((city) => (
          <li key={city.id}>
            <span>
              <b style={{ fontWeight: 600 }}>{city.name}</b>
              <span className="muted">
                {city.km} km around, {shops.inside[city.id] ?? 0} {shops.inside[city.id] === 1 ? "shop" : "shops"}
              </span>
            </span>
            {change && !everywhere && (
              <span style={{ flex: "none", gap: 0 }}>
                <EditButton label={`Edit ${city.name}`} onClick={() => setOpen({ kind: "city", city })} />
                {cities.length > 1 && (
                  <EditButton danger label={`Close ${city.name}`} onClick={() => setOpen({ kind: "close", city })}>
                    Close
                  </EditButton>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {!everywhere && shops.outside.length > 0 && (
        <details style={{ marginTop: 12, fontSize: 15 }}>
          <summary>
            {shops.outside.length === 1 ? "1 approved shop is" : `${shops.outside.length} approved shops are`} outside these cities
          </summary>
          <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>
            Their own link, QR and orders keep working. Customers nearby don&apos;t find them until you open their city.
          </p>
          <ul className="set-guests" style={{ marginTop: 8 }}>
            {shops.outside.map((shop) => (
              <li key={shop.slug}>
                <span>
                  <Link href={`/admin/shops/${shop.slug}`} transitionTypes={["nav-forward"]} translate="no">
                    {shop.name}
                  </Link>
                  <span className="muted">{shop.city}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p style={{ marginTop: 12, fontSize: 15, display: "flex", flexWrap: "wrap", gap: "8px 20px" }}>
        {!everywhere && <Link href="/admin/pre-registrations">See who is waiting, by area</Link>}
        {change && !everywhere && (
          <button type="button" className="set-copy" onClick={() => setOpen({ kind: "everywhere" })}>
            Open all over India
          </button>
        )}
      </p>
      <Sheet open={open?.kind === "city" || open?.kind === "everywhere"} onClose={close} label={open?.kind === "everywhere" ? "Open all over India" : "City"} dialog>
        {open?.kind === "city" && <CityForm edit={edit} send={send} onClose={close} city={open.city} start={open.start} />}
        {open?.kind === "everywhere" && <EverywhereForm send={send} onClose={close} />}
      </Sheet>
      <Confirm
        open={open?.kind === "close"}
        onClose={close}
        title={`Close ${open?.kind === "close" ? open.city.name : "the city"}`}
        body="Customers there stop finding shops and no new shop can join. Shops you approved keep their link, QR and orders."
        confirm="Close the city"
        onConfirm={() => open?.kind === "close" && act({ part: "uncity", id: open.city.id }, `${open.city.name} is closed`)}
      />
      <Confirm
        open={open?.kind === "only"}
        onClose={close}
        title="Only these cities"
        body={`VyapaarMate stays open in ${cityWords({ everywhere: false, cities })}. Everyone else sees that we will be there soon.`}
        confirm="Only these cities"
        tone="ink"
        onConfirm={() => act({ part: "everywhere", on: false }, `Open in ${cityWords({ everywhere: false, cities })}`)}
      />
    </Card>
  );
}
