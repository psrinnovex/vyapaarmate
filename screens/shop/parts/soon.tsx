"use client";

import { useEffect, useState } from "react";
import { placeNear, roundNear, type Place } from "@/features/geo";
import { keepForPreRegister } from "@/features/pre-fill";
import type { Here } from "@/features/sync/here";
import Link from "@/ui/link";
import { QuietStreet, SoonStreet } from "@/ui/soon-street";
import { useShopState } from "./store";

/** In place of the shops where VyapaarMate isn't open yet: their town, and leaving their number for when it is. */
export function SoonHere({ here, onChange }: { here: Here; onChange: () => void }) {
  const { profile } = useShopState();
  const [near, setNear] = useState<Place | null>(null);
  // The town and pincode of the same ~1 km square the shop search uses, never the exact place.
  useEffect(() => {
    const stop = new AbortController();
    placeNear(roundNear(here), stop.signal)
      .then(setNear)
      .catch(() => undefined);
    return () => stop.abort();
  }, [here]);
  const town = here.how === "area" ? here.label : [near?.area, near?.city].filter(Boolean).join(", ");
  return (
    <div style={{ marginTop: 16 }}>
      <SoonStreet who="customer" place={town} note="A shop's own link or QR opens from anywhere">
        <Link
          className="btn signal lg"
          href="/pre-register?for=customer&from=area"
          transitionTypes={["nav-forward"]}
          onClick={() => keepForPreRegister({ name: profile.name, phone: profile.phone, email: profile.email, town: town.split(", ").slice(0, 2).join(", "), pin: near?.pincode ?? "" })}
        >
          Tell me when you open here
        </Link>
        <button type="button" className="btn out lg" onClick={onChange}>
          Choose another area
        </button>
      </SoonStreet>
    </div>
  );
}

/** In place of the shops where we are open and none reaches the customer yet. */
export function NoShops({ here, onChange }: { here: Here; onChange: () => void }) {
  return (
    <div style={{ marginTop: 16 }}>
      <QuietStreet place={here.how === "area" ? here.label : ""}>
        <button type="button" className="btn signal lg" onClick={onChange}>
          Choose another area
        </button>
      </QuietStreet>
    </div>
  );
}
