"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openIn } from "@/features/areas";
import { areasOf, distanceKm, findPlaces, matchAreas, MAX_REACH_KM, roundNear, withinReach, type Area, type Place } from "@/features/geo";
import { usePlatform } from "@/features/platform-live";
import { locationAllowed, readPosition, saveHere, type Here } from "@/features/sync/here";
import { useHere } from "@/features/sync/use-here";
import { syncMode } from "@/features/sync/runtime";
import type { Shop, World } from "@/features/sync/model";
import { Icon, Inp, Sheet, toast } from "@/ui/vm";

/**
 * Where the customer is, for finding shops (docs/reach.md). Customers see only the businesses whose
 * reach (up to 15 km, chosen by the business) covers them. The place stays on this browser; the
 * server gets it rounded to about 1 km.
 */

/**
 * The approved shops in the open areas whose reach covers this customer, nearest first, with how far
 * each is. Where VyapaarMate isn't open (features/areas.ts) it is `soon` and there are none, even when a
 * shop of an open area could reach them. The sample shops of the demo stand in several towns and always show.
 */
export function useNearShops(world: World) {
  const here = useHere();
  const demo = syncMode() !== "remote";
  const { served } = usePlatform();
  return useMemo(() => {
    const approved = Object.values(world.shops).filter((s) => s.status === "APPROVED");
    if (!here) return { here, soon: false, shops: demo ? approved.map((shop) => ({ shop, km: null as number | null })) : [] };
    if (!demo && !openIn(served, here)) return { here, soon: true, shops: [] };
    const shops = approved
      .filter((s) => withinReach(s, here) && (demo || openIn(served, s.geo)))
      .map((shop) => ({ shop, km: shop.geo ? distanceKm(shop.geo, here) : null }))
      .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));
    return { here, soon: false, shops };
  }, [world.shops, here, demo, served]);
}

/** A GPS place older than this is read again when the browser already allows it. */
const STALE_MS = 30 * 60_000;

/** "Near Benz Circle, Vijayawada · Change", or the first-time ask. The screen holds `open`, so its search can open the areas too. */
export function PlaceBar({ world, open, setOpen }: { world: World; open: boolean; setOpen: (open: boolean) => void }) {
  const here = useHere();
  const checked = useRef(false);

  // A customer who allowed location before gets a fresh place quietly (they may have moved).
  useEffect(() => {
    if (checked.current || !here || here.how !== "gps" || Date.now() - here.at < STALE_MS) return;
    checked.current = true;
    void locationAllowed().then((ok) => {
      if (!ok) return;
      void readPosition()
        .then((p) => saveHere({ ...p, label: "Your location", at: Date.now(), how: "gps" }))
        .catch(() => undefined);
    });
  }, [here]);

  return (
    <>
      {here ? (
        <p style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 15 }}>
          <Icon name="pin" size={18} />
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            Near <b style={{ fontWeight: 600 }}>{here.label}</b>
          </span>
          <button type="button" className="btn ghost sm" onClick={() => setOpen(true)}>
            Change
          </button>
        </p>
      ) : (
        <div className="panel" style={{ marginTop: 12, padding: "14px 16px" }}>
          <p style={{ fontWeight: 600 }}>See the shops near you</p>
          <p className="muted" style={{ fontSize: 14, marginTop: 4, lineHeight: 1.5 }}>
            Each shop serves customers within {MAX_REACH_KM} km or less. Your location stays on this phone
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <UseLocation onDone={() => undefined} />
            <button type="button" className="btn out" onClick={() => setOpen(true)}>
              Choose your area
            </button>
          </div>
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} label="Where are you">
        <PlacePicker world={world} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

function UseLocation({ onDone, big = false }: { onDone: () => void; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={`btn signal${big ? " lg" : ""}`}
      style={big ? { width: "100%" } : undefined}
      aria-busy={busy}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        readPosition()
          .then((p) => {
            saveHere({ ...p, label: "Your location", at: Date.now(), how: "gps" });
            toast("Showing shops near you", { tone: "ok", ms: 1600 });
            onDone();
          })
          .catch((error: Error) => toast(error.message, { tone: "bad", ms: 5000 }))
          .finally(() => setBusy(false));
      }}
    >
      <Icon name="pin" size={18} />
      {busy ? "Finding you" : "Use my location"}
    </button>
  );
}

/** The place a customer picked from the list of areas, as of now. */
function hereFrom(a: Area): Here {
  return { lat: a.lat, lng: a.lng, label: a.label, at: Date.now(), how: "area" };
}

/** A place on the map as an area to pick: "Benz Circle, Vijayawada", and in the list also its state. */
const areaOf = (p: Place): Area & { more: string } => ({
  ...roundNear(p),
  label: p.city && !p.name.includes(p.city) ? `${p.name}, ${p.city}` : p.name,
  more: p.detail.replace(/\s*\d{6}$/, "").split(", ").at(-1) ?? "",
  shops: 0
});

/**
 * Use my location, or pick an area: the areas of shops on VyapaarMate, and when none has that name, places
 * from the map, so someone where we aren't open yet learns it and can leave their number.
 */
function PlacePicker({ world, onDone }: { world: World; onDone: () => void }) {
  const [q, setQ] = useState("");
  // The server's answer and the words it answers; the last answer stays on screen while the next loads.
  const [found, setFound] = useState<{ q: string; areas: Area[] } | null>(null);
  const remote = syncMode() === "remote";
  const local = useMemo(() => (remote ? [] : areasOf(Object.values(world.shops))), [remote, world.shops]);
  const areas = useMemo(() => (remote ? (found?.areas ?? []) : matchAreas(local, q)), [remote, found, local, q]);
  const [places, setPlaces] = useState<{ q: string; found: Place[] } | null>(null);
  const seekPlaces = remote && found?.q === q && !found.areas.length && q.trim().length >= 3;
  const loading = (remote && found?.q !== q) || (seekPlaces && places?.q !== q);

  useEffect(() => {
    if (!remote) return;
    let live = true;
    const t = window.setTimeout(() => {
      fetch(`/api/v2/areas?q=${encodeURIComponent(q.trim())}`)
        .then((r) => (r.ok ? (r.json() as Promise<{ areas: Area[] }>) : { areas: [] }))
        .then((r) => live && setFound({ q, areas: r.areas }))
        .catch(() => live && setFound({ q, areas: [] }));
    }, 220);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q, remote]);

  useEffect(() => {
    if (!seekPlaces) return;
    const stop = new AbortController();
    findPlaces(q.trim(), null, stop.signal)
      .then((all) => setPlaces({ q, found: all }))
      .catch(() => stop.signal.aborted || setPlaces({ q, found: [] }));
    return () => stop.abort();
  }, [q, seekPlaces]);

  const { served } = usePlatform();
  const pick = (a: Area) => {
    const here = hereFrom(a);
    saveHere(here);
    if (!remote || a.shops || openIn(served, a)) toast(`Showing shops near ${a.label}`, { tone: "ok", ms: 1600 });
    onDone();
  };
  const choices: (Area & { more?: string })[] = areas.length ? areas : seekPlaces && places?.q === q ? places.found.map(areaOf) : [];

  return (
    <div data-form>
      <p className="d" style={{ fontSize: 26 }}>
        Where are you
      </p>
      <p className="muted" style={{ fontSize: 14, marginTop: 4, lineHeight: 1.5 }}>
        Shops show up for customers within their reach. Your exact location never leaves this phone
      </p>
      <div style={{ marginTop: 14 }}>
        <UseLocation onDone={onDone} big />
      </div>
      <label className="lbl" style={{ marginTop: 16 }}>
        Or choose your area
        <Inp value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Indiranagar, Bengaluru" aria-label="Your area" pre={<Icon name="search" size={18} />} />
      </label>
      <div style={{ display: "grid", marginTop: 8 }} aria-live="polite">
        {choices.map((a) => (
          <button
            key={`${a.label}${a.lat}`}
            type="button"
            className="shop-plain"
            onClick={() => pick(a)}
            style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 4px", borderBottom: "1px solid #dfe3dc", textAlign: "left", width: "100%" }}
          >
            <Icon name="pin" size={18} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 15 }}>
              {a.label}
              {a.more && !a.label.includes(a.more) && <span className="muted" style={{ display: "block", fontSize: 13 }}>{a.more}</span>}
            </span>
            {(a.shops > 0 || !openIn(served, a)) && (
              <span className="muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                {a.shops ? `${a.shops} ${a.shops === 1 ? "shop" : "shops"}` : "Not open yet"}
              </span>
            )}
          </button>
        ))}
        {!choices.length && !loading && (
          <p className="muted" style={{ fontSize: 14, padding: "12px 4px" }}>
            {q.trim() ? "No area by that name. Try the nearest town, or use your location" : "Type your area or town"}
          </p>
        )}
      </div>
    </div>
  );
}

/** "2.4 km away" for a shop card (features/shop-card). */
export { awayText } from "@/features/shop-card";

export type NearShop = { shop: Shop; km: number | null };
