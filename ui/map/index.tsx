"use client";

import dynamic from "next/dynamic";
import type { LatLng } from "@/features/geo";
import { Sheet } from "@/ui/vm";

/**
 * The shop pin map in a sheet. The map library (about 250 KB) loads only when a sheet opens, so the
 * pages that offer it stay as light as before.
 */
const Waiting = () => <div className="pinmap-wait">Opening the map</div>;
const PinPicker = dynamic(() => import("./pin-map"), { ssr: false, loading: Waiting });
/** Open areas by their edges (Settings, Areas). */
export const AreaMap = dynamic(() => import("./pin-map").then((m) => m.AreaMap), { ssr: false, loading: Waiting });
const PinView = dynamic(() => import("./pin-map").then((m) => m.PinView), { ssr: false, loading: Waiting });

/** Set the pin on a real map: drag the map, tap a spot or search. */
export function PickOnMap({ open, onClose, start, hint, onPick, title = "Put the pin on your shop" }: { open: boolean; onClose: () => void; start: LatLng | null | undefined; hint?: string; onPick: (pin: LatLng) => void; title?: string }) {
  return (
    <Sheet open={open} onClose={onClose} label={title} dialog>
      {open && (
        <div className="pinmap-sheet">
          <p className="d" style={{ fontSize: 24 }}>
            {title}
          </p>
          <PinPicker
            start={start}
            hint={hint}
            onCancel={onClose}
            onPick={(pin) => {
              onPick(pin);
              onClose();
            }}
          />
        </div>
      )}
    </Sheet>
  );
}

/** A pin on a real map, with the street under it and a link to Google Maps. */
export function SeeOnMap({ open, onClose, pin, title, address }: { open: boolean; onClose: () => void; pin: LatLng | null | undefined; title: string; address?: string }) {
  return (
    <Sheet open={open && !!pin} onClose={onClose} label={title} dialog>
      {open && pin && (
        <div className="pinmap-sheet">
          <div>
            <p className="d" style={{ fontSize: 24 }}>
              {title}
            </p>
            {address && (
              <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                Address given: {address}
              </p>
            )}
          </div>
          <PinView pin={pin} />
          <button type="button" className="btn out" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </Sheet>
  );
}
