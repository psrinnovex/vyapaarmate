"use client";

import { useMemo } from "react";
import { Qr, ShopLogo, qrSvg } from "@/ui/vm";
import { useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { COUNTER_SHOP, Connecting } from "./live";
import { CopyLink, PrintStandee, StatusImage, useShopLink, type ShareShop } from "./staff-qr";
import { useLogoOf } from "./settings-store";

/** B47: the standee, poster, status image and link, all for the signed-in shop. */
export function QrKit() {
  const { world, ready } = useSnapshot();
  const shop = useLogoOf(world.shops[COUNTER_SHOP], syncMode() === "remote");
  const { href, text } = useShopLink(shop?.slug ?? "");
  const share: ShareShop | null = useMemo(() => {
    if (!shop) return null;
    const specials = Object.values(world.items)
      .filter((i) => i.shopId === shop.id && i.available)
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 3)
      .map((i) => i.name.toLowerCase());
    return { name: shop.name, local: shop.local, slug: shop.slug, specials };
  }, [shop, world.items]);
  const qr = useMemo(() => (shop?.slug ? qrSvg(href) : ""), [href, shop?.slug]);
  if (!ready && !shop) return <Connecting />;
  if (!shop || !share) return null;
  const remote = syncMode() === "remote";
  const script = shop.script === "kn" ? "Kannada" : shop.script === "hi" ? "Hindi" : "Telugu";
  return (
    <>
      <h1 className="d" style={{ fontSize: "32px" }}>
        QR and share kit
      </h1>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px", overflowWrap: "anywhere" }}>
        Everything that points customers to {text}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "28px", marginTop: "22px", alignItems: "flex-start" }}>
        <figure
          className="print-only"
          style={{
            flex: "0 1 248px",
            width: "100%",
            maxWidth: "248px",
            margin: "0 auto",
            background: "#fff",
            border: "3px solid #000",
            borderRadius: "64px 64px 18px 18px",
            padding: "28px 24px 20px",
            textAlign: "center"
          }}
        >
          {shop.logo && <ShopLogo shop={shop} size={56} style={{ margin: "0 auto 10px" }} />}
          <p className="muted d" style={{ fontSize: "15px", fontWeight: "600", fontStretch: "100%" }}>
            Scan to order from
          </p>
          {shop.local && (
            <p className="sign" lang={shop.script} style={{ fontSize: "20px", color: "#06702a", marginTop: "6px", overflowWrap: "anywhere" }}>
              {shop.local}
            </p>
          )}
          <p className="d" style={{ fontSize: "24px", marginTop: "2px", overflowWrap: "anywhere" }}>
            {shop.name}
          </p>
          <div style={{ width: "176px", maxWidth: "100%", aspectRatio: "1 / 1", margin: "14px auto 0" }}>
            <Qr kind="shop" value={href} />
          </div>
          <figcaption className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
            Order ahead. Pay by any UPI app.
          </figcaption>
        </figure>
        <div style={{ flex: "1 1 300px", minWidth: 0, display: "grid", gap: "12px" }}>
          <div className="card qr-row">
            <div style={{ flex: "1 1 150px", minWidth: 0 }}>
              <p style={{ fontWeight: "600" }}>Counter standee</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                A5 PDF to print and fold, or order a printed acrylic standee at cost
              </p>
            </div>
            <PrintStandee className="btn ink sm" what="Counter standee">
              Download PDF
            </PrintStandee>
          </div>
          <div className="card qr-row">
            <div style={{ flex: "1 1 150px", minWidth: 0 }}>
              <p style={{ fontWeight: "600" }}>Wall poster</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                A4, with your signboard in English{shop.local ? ` and ${script}` : ""}
              </p>
            </div>
            <PrintStandee className="btn out sm" what="Wall poster">
              Download PDF
            </PrintStandee>
          </div>
          <div className="card qr-row">
            <div style={{ flex: "1 1 150px", minWidth: 0 }}>
              <p style={{ fontWeight: "600" }}>WhatsApp status image</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                Today&apos;s specials with your link, sized for status
              </p>
            </div>
            <StatusImage shop={share} link={text} qr={qr} />
          </div>
          <div className="panel" style={{ padding: "14px 16px" }}>
            <p style={{ fontWeight: "600" }}>Your link</p>
            <p style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "8px" }}>
              <CopyLink link={text} href={href} />
            </p>
            <p className="hint" style={{ marginTop: "8px" }}>
              {remote ? "Put it in your WhatsApp status, Google Maps listing and Instagram bio" : "Opened 1,204 times this month, mostly from WhatsApp (sample)"}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
