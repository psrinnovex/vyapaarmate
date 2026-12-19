"use client";

import { useEffect, useState } from "react";
import Link, { useRouter } from "@/ui/link";
import { ShopMark, toast } from "@/ui/vm";
import { listBusinesses, switchBusiness, useAccount } from "@/features/sync/account";
import { adoptBusiness, BUSINESS } from "@/features/sync/business";
import { businessLimit, demoBusinesses, limitLine, placeLine, reviewWords, type MyBusiness } from "@/features/sync/businesses";
import { useSnapshot } from "@/features/sync/react";
import { routeFor } from "@/features/sync/demo-scope";
import { syncMode } from "@/features/sync/runtime";
import { followBusiness, joinStore, startAnotherBusiness } from "@/screens/join/parts/join";
import { OwnerSync } from "./live";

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
        <ul style={{ listStyle: "none", padding: 0, margin: "16px 0 0", display: "grid", gap: "12px" }}>
          {shown.map((b) => {
            const words = reviewWords(b.status);
            const place = placeLine(b);
            return (
              <li key={b.id} className={b.current ? "slip" : "card"} style={{ padding: "12px 14px", display: "grid", gap: "10px", minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 12px", minWidth: 0 }}>
                  <ShopMark shop={b} size={15} monogram style={{ flex: "1 1 200px", minWidth: 0 }} />
                  {b.current && <span className="chip ink">In this browser</span>}
                </div>
                {place && <p style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{place}</p>}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }}>
                  <span className={`chip ${words.tone}`}>{words.text}</span>
                  {!owner && <span className="muted">Staff</span>}
                  <button type="button" className={`btn ${b.current ? "signal" : "out"} sm`} style={{ marginLeft: "auto" }} aria-busy={opening === b.id} aria-label={`Open ${b.name}`} onClick={() => void open(b)}>
                    {opening === b.id ? "Opening" : "Open"}
                  </button>
                </div>
                {b.status === "REJECTED" && b.reviewNote && (
                  <p className="muted" style={{ fontSize: "14px", overflowWrap: "anywhere" }}>
                    {b.reviewNote}
                  </p>
                )}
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
