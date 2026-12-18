"use client";

import dynamic from "next/dynamic";
import type { LatLng } from "@/features/geo";
import { pickMessage, type MapMessage, type MapPurpose } from "@/features/map-bridge";

const PinPicker = dynamic(() => import("@/ui/map/pin-map"), { ssr: false, loading: () => <div className="pinmap-wait">Opening the map</div> });

type Bridge = { postMessage: (data: string) => void };
type Located = (pin: LatLng | null, error?: string) => void;
declare global {
  interface Window {
    ReactNativeWebView?: Bridge;
    vmMapLocated?: Located;
  }
}

function send(message: MapMessage) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  else if (message.event !== "locate") window.history.back();
}

/** Where the phone is, asked of the app, which uses the phone's own location (expo-location). */
function locateByApp(): Promise<LatLng> {
  if (!window.ReactNativeWebView) return import("@/features/sync/here").then((m) => m.readPosition());
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error("We couldn't read the location. Turn on location and try again")), 20_000);
    window.vmMapLocated = (pin, error) => {
      window.clearTimeout(t);
      window.vmMapLocated = undefined;
      if (pin) resolve(pin);
      else reject(new Error(error || "We couldn't read the location. Turn on location and try again"));
    };
    send({ type: "vm-map", event: "locate" });
  });
}

const TITLE: Record<MapPurpose, string> = { shop: "Put the pin on your shop", here: "Put the pin on your location" };

/**
 * The pin map, full screen, for the phone apps: they open this page in a web view and get the pin
 * and the place under it back as a message. The same map as the website, so both apps and the site
 * behave alike. The Business app sets its shop's pin; the customer app (for=here) sets where the
 * customer wants shops near, and the map goes to where the phone is when no place is set yet.
 */
export default function MapPick({ start, hint, purpose }: { start: LatLng | null; hint: string; purpose: MapPurpose }) {
  return (
    <main className="vm" style={{ height: "100dvh", padding: "16px 16px calc(16px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 12 }}>
      <h1 className="d" style={{ fontSize: 25 }}>
        {TITLE[purpose]}
      </h1>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <PinPicker
          start={start}
          hint={hint}
          purpose={purpose}
          locateFirst={purpose === "here"}
          locate={locateByApp}
          onPick={(pin, place) => send(pickMessage(pin, place))}
          onCancel={() => send({ type: "vm-map", event: "cancel" })}
        />
      </div>
    </main>
  );
}
