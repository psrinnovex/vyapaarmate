"use client";

import { useState } from "react";
import { addressLine, DEFAULT_REACH_KM, MAX_REACH_KM, mapLinkOf, parsePin, pinFromLink, REACH_CHOICES, reachOf, type LatLng } from "@/features/geo";
import { readPosition } from "@/features/sync/here";
import { useClient, useSnapshot } from "@/features/sync/react";
import { Icon, Inp, Seg, SEG_STYLE, toast } from "@/ui/vm";
import { PickOnMap, SeeOnMap } from "@/ui/map";
import { COUNTER_SHOP, OwnerSync } from "./live";

/**
 * Where the shop is and how far its customers come from (docs/reach.md). Customers discover a shop
 * only within its reach, at most 15 km; the shop's own link and QR open from anywhere.
 */
export function PinEditor({
  pin,
  reach,
  onPin,
  onReach,
  who = "owner",
  address = ""
}: {
  pin: LatLng | null | undefined;
  reach: number | undefined;
  onPin: (pin: LatLng) => void;
  onReach?: (km: number) => void;
  who?: "owner" | "team" | "join";
  /** The shop's address: the map opens there when there is no pin yet, and shows it beside the pin. */
  address?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [seeing, setSeeing] = useState(false);
  const [paste, setPaste] = useState("");
  const [pasting, setPasting] = useState(false);
  const [finding, setFinding] = useState(false);
  const km = reachOf({ reachKm: reach ?? DEFAULT_REACH_KM });
  const here = () => {
    setBusy(true);
    readPosition()
      .then((p) => onPin({ lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 }))
      .catch((error: Error) => toast(error.message, { tone: "bad", ms: 5000 }))
      .finally(() => setBusy(false));
  };
  const takePin = (p: LatLng) => {
    onPin(p);
    setPaste("");
    setPasting(false);
  };
  const applyPaste = () => {
    if (finding) return;
    const p = parsePin(paste);
    if (p) return takePin(p);
    // A short link (maps.app.goo.gl) holds no numbers: the server opens it and reads the place.
    if (!mapLinkOf(paste)) {
      toast("Paste a Google Maps link to the shop, or numbers like 16.4995, 80.6564", { tone: "bad", ms: 5000 });
      return;
    }
    setFinding(true);
    pinFromLink(paste)
      .then(takePin)
      .catch((error: Error) => toast(error.message, { tone: "bad", ms: 6000 }))
      .finally(() => setFinding(false));
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div className="panel" style={{ padding: "12px 14px", display: "flex", gap: 12, alignItems: "center" }}>
        <Icon name="pin" size={20} />
        <span style={{ flex: 1, fontSize: 14, lineHeight: 1.45, minWidth: 0 }}>
          {pin ? (
            <>
              <b style={{ fontWeight: 600 }}>Pin set</b>
              <br />
              <span className="muted">
                {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
              </span>
            </>
          ) : (
            <>
              <b style={{ fontWeight: 600, color: "#c21f1f" }}>No pin yet</b>
              <br />
              <span className="muted">{who === "team" ? "Customers can't find this shop until it has a pin" : "Customers nearby can't find your shop until you set it"}</span>
            </>
          )}
        </span>
        {pin && (
          <button type="button" className="tbtn" onClick={() => setSeeing(true)}>
            View on map
          </button>
        )}
      </div>
      <button type="button" className="btn ink" onClick={() => setPicking(true)}>
        <Icon name="map" size={18} />
        {pin ? "Move the pin on the map" : "Set the pin on the map"}
      </button>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn out" onClick={here} disabled={busy} aria-busy={busy}>
          <Icon name="pin" size={18} />
          {busy ? "Finding the spot" : who === "team" ? "Use this device's location" : "I'm at the shop now"}
        </button>
        <button type="button" className="btn ghost" onClick={() => setPasting((v) => !v)} aria-expanded={pasting}>
          Paste a map link
        </button>
      </div>
      {pasting && (
        <label className="lbl">
          Google Maps link or numbers
          <Inp
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && applyPaste()}
            placeholder="16.4995, 80.6564"
            aria-label="Google Maps link or numbers"
            post={
              <button type="button" className="btn ghost sm" onClick={applyPaste} disabled={finding} aria-busy={finding} style={{ marginRight: -8 }}>
                {finding ? "Finding" : "Use"}
              </button>
            }
          />
          <span className="hint">In Google Maps, long-press the shop, then share or copy the link</span>
        </label>
      )}
      {onReach && (
        <>
          <p style={{ fontWeight: 600, marginTop: 6 }}>How far customers come from</p>
          <Seg items={REACH_CHOICES.map((k) => `${k} km`)} index={Math.max(0, REACH_CHOICES.findIndex((k) => k === km))} onChange={(i) => onReach(REACH_CHOICES[i])} label="Reach" {...SEG_STYLE} />
          <p className="muted" style={{ fontSize: 13, marginTop: -2, lineHeight: 1.5 }}>
            Customers within {km} km see {who === "team" ? "this shop" : "your shop"} in Find a shop. {MAX_REACH_KM} km is the most on VyapaarMate, so pickups stay close. {who === "team" ? "Its" : "Your"} link and QR work from anywhere
          </p>
        </>
      )}
      <PickOnMap open={picking} onClose={() => setPicking(false)} start={pin} hint={address} onPick={onPin} title={who === "team" ? "Put the pin on the shop" : "Put the pin on your shop"} />
      <SeeOnMap open={seeing} onClose={() => setSeeing(false)} pin={pin} title={who === "team" ? "Shop pin" : "Your shop pin"} address={address} />
    </div>
  );
}

/** Shop profile: the owner sets the pin and the reach, saved at once. */
export function ShopReach() {
  return (
    <OwnerSync>
      <ShopReachLive />
    </OwnerSync>
  );
}

function ShopReachLive() {
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  const client = useClient();
  if (!shop) return null;
  const save = (patch: { geo?: LatLng; reachKm?: number }, done: string) => {
    const r = client.mutate("shop.update", { shopId: shop.id, patch });
    if (r.ok) toast(done, { tone: "ok", ms: 1800 });
    else toast(r.error, { tone: "bad", ms: 5000 });
  };
  return (
    <div id="shop-pin" style={{ marginTop: 16, scrollMarginTop: 80 }}>
      <p style={{ fontWeight: 600, marginBottom: 8 }}>Where customers find you</p>
      <PinEditor pin={shop.geo} reach={shop.reachKm} address={addressLine(shop.address, shop.city)} onPin={(geo) => save({ geo }, "Pin saved")} onReach={(reachKm) => save({ reachKm }, `Reach ${reachKm} km`)} />
    </div>
  );
}
