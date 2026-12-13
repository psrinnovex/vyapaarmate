"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { areasOf, distanceKm, matchAreas, MAX_REACH_KM, withinReach, type Area } from "@/features/geo";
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

/** The approved shops whose reach covers this customer, nearest first, with how far each is. */
export function useNearShops(world: World) {
  const here = useHere();
  const demo = syncMode() !== "remote";
  return useMemo(() => {
    const approved = Object.values(world.shops).filter((s) => s.status === "APPROVED");
    if (!here) return { here, shops: demo ? approved.map((shop) => ({ shop, km: null as number | null })) : [] };
    const shops = approved
      .filter((s) => withinReach(s, here))
      .map((shop) => ({ shop, km: shop.geo ? distanceKm(shop.geo, here) : null }))
      .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));
    return { here, shops };
  }, [world.shops, here, demo]);
}

/** A GPS place older than this is read again when the browser already allows it. */
const STALE_MS = 30 * 60_000;

/** "Near Benz Circle, Vijayawada · Change", or the first-time ask. */
export function PlaceBar({ world }: { world: World }) {
  const here = useHere();
  const [open, setOpen] = useState(false);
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

/** Use my location, or pick an area (the areas of shops on VyapaarMate). */
function PlacePicker({ world, onDone }: { world: World; onDone: () => void }) {
  const [q, setQ] = useState("");
  // The server's answer and the words it answers; the last answer stays on screen while the next loads.
  const [found, setFound] = useState<{ q: string; areas: Area[] } | null>(null);
  const remote = syncMode() === "remote";
  const local = useMemo(() => (remote ? [] : areasOf(Object.values(world.shops))), [remote, world.shops]);
  const areas = useMemo(() => (remote ? (found?.areas ?? []) : matchAreas(local, q)), [remote, found, local, q]);
  const loading = remote && found?.q !== q;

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

  const pick = (a: Area) => {
    const here = hereFrom(a);
    saveHere(here);
    toast(`Showing shops near ${a.label}`, { tone: "ok", ms: 1600 });
    onDone();
  };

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
        <Inp value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Benz Circle, Vijayawada" aria-label="Your area" pre={<Icon name="search" size={18} />} />
      </label>
      <div style={{ display: "grid", marginTop: 8 }} aria-live="polite">
        {areas.map((a) => (
          <button
            key={a.label}
            type="button"
            className="shop-plain"
            onClick={() => pick(a)}
            style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 4px", borderBottom: "1px solid #dfe3dc", textAlign: "left", width: "100%" }}
          >
            <Icon name="pin" size={18} />
            <span style={{ flex: 1, fontSize: 15 }}>{a.label}</span>
            <span className="muted" style={{ fontSize: 13 }}>
              {a.shops} {a.shops === 1 ? "shop" : "shops"}
            </span>
          </button>
        ))}
        {!areas.length && !loading && (
          <p className="muted" style={{ fontSize: 14, padding: "12px 4px" }}>
            {q.trim() ? "No shops in an area by that name yet. Try the nearest town, or use your location" : "Type your area or town"}
          </p>
        )}
      </div>
    </div>
  );
}

/** "2.4 km away" for a shop card; nothing when the shop has no pin or the place is unknown. */
export function awayText(km: number | null) {
  if (km === null) return "";
  return km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

export type NearShop = { shop: Shop; km: number | null };
