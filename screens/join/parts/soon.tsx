"use client";

import { useEffect } from "react";
import { BrandMark } from "@/features/app-icon";
import { cityWords } from "@/features/cities";
import { LangMenu } from "@/features/i18n/picker";
import { PRE_KIND_OF, townOf } from "@/features/launch";
import { usePlatform } from "@/features/platform-live";
import { keepForPreRegister } from "@/features/pre-fill";
import { syncMode } from "@/features/sync/runtime";
import { InviteCheck } from "@/screens/site/parts/invite-check";
import Link from "@/ui/link";
import { SoonStreet } from "@/ui/soon-street";
import { Icon, PhoneScreen } from "@/ui/vm";
import { cleanMobile } from "./checks";
import { joinStore, KIND_MAP, type JoinData } from "./join";

/** Before launch, in place of the first step: only a shop our team invited may start (features/invited.ts). */
export function InviteFirst() {
  return (
    <PhoneScreen area="join" pad="52px 20px 0">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <BrandMark app="business" size={32} />
        <span className="d" style={{ fontSize: 20, fontStretch: "110%" }}>
          VyapaarMate
        </span>
        <LangMenu className="join-lang" />
      </div>
      <h1 className="d" style={{ fontSize: 36, marginTop: 28 }}>
        Register your shop
      </h1>
      <p style={{ fontSize: 16, marginTop: 8, marginBottom: 20 }}>VyapaarMate isn&apos;t open yet. If our team invited your shop, start with the mobile number or email you gave them.</p>
      <InviteCheck who="shop" />
      <p style={{ fontSize: 16, marginTop: 24 }}>
        Not invited yet?{" "}
        <Link href="/pre-register?for=shop" style={{ fontWeight: 600 }} transitionTypes={["nav-forward"]}>
          Pre-register your shop
        </Link>
      </p>
    </PhoneScreen>
  );
}

/** On the first step: where shops can join now, so nobody fills in a form for a town we aren't in yet. */
export function OpenCitiesLine() {
  const { served } = usePlatform();
  if (served.everywhere || syncMode() !== "remote") return null;
  return (
    <div className="panel" style={{ display: "flex", gap: 12, marginTop: 16, padding: "12px 14px", fontSize: 15, lineHeight: 1.5 }}>
      <Icon name="pin" size={20} style={{ flexShrink: 0, marginTop: 2 }} />
      <span>
        <span className="soon-open">
          <span>Open now</span>
          <b>{cityWords(served)}</b>
        </span>
        <span style={{ display: "block", marginTop: 4 }}>
          Is your shop somewhere else?{" "}
          <Link href="/pre-register?for=shop&from=join" style={{ fontWeight: 600 }} transitionTypes={["nav-forward"]} onClick={() => keepForPreRegister(typed(joinStore.get()))}>
            Put it on the list
          </Link>
        </span>
      </span>
    </div>
  );
}

/** What the owner has typed so far, for the waiting list's form. */
const typed = (d: JoinData) => ({ name: d.owner, phone: cleanMobile(d.phone), email: d.email.trim(), shopName: d.shopName, shopKind: d.shopName.trim() ? PRE_KIND_OF[d.kind] : "", town: townOf(d.address), pin: d.pincode });

/** Instead of the next step, when the shop's pin is outside the open cities: their own shop with its shutter going up, and the waiting list. */
export function ShopSoon({ onBack }: { onBack: () => void }) {
  const data = joinStore.use();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <PhoneScreen area="join" pad="48px 20px 24px">
      <button type="button" className="shop-plain" aria-label="Back" onClick={onBack} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10 }}>
        <Icon name="back" />
      </button>
      <div style={{ marginTop: 8 }}>
        <SoonStreet level="h1" who="shop" place={townOf(data.address)} shop={{ name: data.shopName, kind: KIND_MAP[data.kind] }}>
          <Link className="btn signal lg" href="/pre-register?for=shop&from=join" transitionTypes={["nav-forward"]} onClick={() => keepForPreRegister(typed(data))}>
            Put my shop on the list
          </Link>
          <button type="button" className="btn out lg" onClick={onBack}>
            Change the shop pin
          </button>
        </SoonStreet>
      </div>
    </PhoneScreen>
  );
}
