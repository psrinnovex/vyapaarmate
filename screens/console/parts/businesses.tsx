"use client";

import { useEffect, useState } from "react";
import Link, { useRouter } from "@/ui/link";
import { Photo, toast } from "@/ui/vm";
import { PhotoStrip, ShopFace } from "@/screens/shop/parts/shop-card";
import { listBusinesses, switchBusiness, useAccount } from "@/features/sync/account";
import { adoptBusiness, BUSINESS } from "@/features/sync/business";
import { businessLimit, demoBusinesses, limitLine, placeLine, reviewWords, type MyBusiness } from "@/features/sync/businesses";
import { useSnapshot } from "@/features/sync/react";
import { routeFor } from "@/features/sync/demo-scope";
import { syncMode } from "@/features/sync/runtime";
import { followBusiness, joinStore, startAnotherBusiness } from "@/screens/join/parts/join";
import { OwnerSync } from "./live";

/** The review state's colour on a card: green taking orders, amber waiting, red sent back. */
const TONE = { ok: "#06702a", wait: "#8a5a00", bad: "#c21f1f" } as const;

/** The demo's owner (Sri Sai Tiffins), who adds the demo's next business. */
const DEMO_OWNER = { name: "Venkata Ramana", phone: "9000000101", email: null };

/**
 * B66 Your businesses: every business the signed-in person works on, with where each stands with the
 * VyapaarMate team. Open switches this browser to it: the console for an approved business, the
 * waiting screen while the team checks one. An owner adds another business here.
 */
export function BusinessesLive() {
  return (
    <OwnerSync>
      <Businesses />
    </OwnerSync>
  );
}

function Businesses() {
  const router = useRouter();
  const remote = syncMode() === "remote";
  const { account } = useAccount();
  const { world } = useSnapshot();
  const join = joinStore.use();
  const [list, setList] = useState<MyBusiness[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const accountKey = account ? `${account.id}:${account.shopId}` : "";
  useEffect(() => {
    if (!remote || !accountKey) return;
    let live = true;
    listBusinesses()
      .then((found) => {
        if (!live) return;
        setList(found);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [remote, accountKey]);

  const shown = remote ? list : demoBusinesses(world.shops, [BUSINESS, ...(join.shopId ? [join.shopId] : [])], BUSINESS);
  const owner = remote ? account?.role === "owner" : true;
  const count = shown?.length ?? 0;
  // How many businesses this owner may run, by the best plan among them (the server checks the same).
  const limit = owner && shown ? businessLimit(shown.map((b) => b.plan)) : null;

  const open = async (business: MyBusiness) => {
    if (opening) return;
    setOpening(business.id);
    try {
      if (remote) {
        if (!business.current) await switchBusiness(business.id);
        if (business.status !== "APPROVED") followBusiness(business, account ?? DEMO_OWNER);
        // A fresh page, so every board reads the business this browser now works on.
        window.location.assign(business.status === "APPROVED" ? "/console" : "/join/waiting");
        return;
      }
      if (business.status !== "APPROVED") {
        followBusiness(business, DEMO_OWNER);
        router.push("/join/waiting", { transitionTypes: ["nav-forward"] });
      } else {
        adoptBusiness(business.id);
        router.push("/console", { transitionTypes: ["nav-forward"] });
      }
      setOpening(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't open, try again", { tone: "bad" });
      setOpening(null);
    }
  };
  const add = () => {
    // On the site's demo pages registration only shows a note, so the demo's own form is left as it is.
    // The open business's mobile, for an account without one (codes by email).
    const shopPhone = (shown?.find((b) => b.current) ?? shown?.[0])?.phone || (account?.shopId ? world.shops[account.shopId]?.phone : null);
    if (!routeFor("/join/shop").note) startAnotherBusiness(remote && account ? account : DEMO_OWNER, shopPhone);
    router.push("/join/shop", { transitionTypes: ["nav-forward"] });
  };

  return (
    <>
      <h1 className="d" style={{ fontSize: "32px" }}>
        Your businesses
      </h1>
      <p className="muted" style={{ fontSize: "16px", marginTop: "6px" }}>
        {!owner ? "You work at 1 place" : count > 1 ? "Choose the one to open in this browser" : "Open it, or add another business"}
      </p>
      {!shown ? (
        failed ? (
          <p role="alert" style={{ marginTop: "16px" }}>
            Your businesses didn&apos;t load. Check the connection and open this page again
          </p>
        ) : (
          <div aria-busy="true" style={{ display: "grid", gap: "12px", marginTop: "16px" }}>
            <div className="panel" style={{ height: "112px" }} />
            <div className="panel" style={{ height: "112px" }} />
          </div>
        )
      ) : (
        // Home's cards (Find a shop): the photos or logo on top, then the name, the place and the review state.
        <ul className="shop-grid" style={{ listStyle: "none", padding: 0, margin: "16px 0 0" }}>
          {shown.map((b, i) => {
            const words = reviewWords(b.status);
            const place = placeLine(b);
            const photos = b.photos ?? [];
            return (
              <li key={b.id} className="shop-card-cell">
                <article className="card shop-card" style={{ overflow: "hidden", ...(b.current ? { border: "2px solid #000" } : {}) }}>
                  <div style={{ position: "relative" }}>
                    {photos.length ? (
                      <PhotoStrip photos={photos} ratio="4 / 3" sizes="(max-width: 359px) 100vw, (max-width: 560px) 50vw, 180px" name={b.name} alt={(n) => `${b.name}, photo ${n + 1} of ${photos.length}`} priority={i === 0}>
                        {b.logo ? (
                          <span aria-hidden style={{ position: "absolute", left: 8, bottom: 8, padding: 2, borderRadius: 8, background: "#fff", pointerEvents: "none" }}>
                            <Photo value={b.logo} alt="" ratio="1 / 1" sizes="28px" style={{ width: 28, borderRadius: 6 }} />
                          </span>
                        ) : null}
                      </PhotoStrip>
                    ) : (
                      <div aria-hidden style={{ display: "grid", placeItems: "center", aspectRatio: "4 / 3", background: "#f2f4f0" }}>
                        <ShopFace shop={{ name: b.name, logo: b.logo }} size={56} />
                      </div>
                    )}
                    {b.current && (
                      <span className="chip ink" style={{ position: "absolute", top: 8, right: 8 }}>
                        In this browser
                      </span>
                    )}
                  </div>
                  <div className="shop-card-body">
                    <b style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: "#000", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</b>
                    {b.local ? (
                      <span className="shop-card-local" lang={b.script}>
                        {b.local}
                      </span>
                    ) : null}
                    {place ? <span className="muted">{place}</span> : null}
                    <span className="shop-card-status" style={{ color: TONE[words.tone] }}>
                      {words.text}
                    </span>
                    {!owner && <span className="muted">Staff</span>}
                    {b.status === "REJECTED" && b.reviewNote ? (
                      <span className="muted" style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
                        {b.reviewNote}
                      </span>
                    ) : null}
                    <button type="button" className={`btn ${b.current ? "signal" : "out"} sm`} style={{ marginTop: "auto", alignSelf: "flex-start" }} aria-busy={opening === b.id} aria-label={`Open ${b.name}`} onClick={() => void open(b)}>
                      {opening === b.id ? "Opening" : "Open"}
                    </button>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
      {limit && (
        <div style={{ marginTop: "16px", display: "grid", gap: "4px" }} data-testid="business-limit">
          <p style={{ fontWeight: 600 }}>{limitLine(limit)}</p>
          {limit.note && <p className="muted" style={{ fontSize: "14px" }}>{limit.note}</p>}
        </div>
      )}
      {owner &&
        (limit?.note ? (
          <Link className="btn out" style={{ width: "100%", marginTop: "12px" }} href="/console/settings/plan" transitionTypes={["nav-forward"]} data-testid="see-plans">
            See plans
          </Link>
        ) : (
          <button type="button" className="btn out" style={{ width: "100%", marginTop: limit ? "12px" : "16px" }} onClick={add} data-testid="add-business">
            Add another business
          </button>
        ))}
      <p className="muted" style={{ fontSize: "14px", marginTop: "14px" }}>
        {owner ? "Each business keeps its own orders, money and customers, and a new one takes orders once our team approves it" : "Each shop's orders, money and customers stay separate"}
      </p>
    </>
  );
}
