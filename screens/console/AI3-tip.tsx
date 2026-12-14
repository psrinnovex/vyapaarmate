"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { priceTip } from "@/features/mitra/engine";
import { lower, share } from "@/features/mitra/words";
import { count, inr } from "@/features/sync/format";
import { Connecting } from "./parts/live";
import { TipActions, testStore } from "./parts/mitra";
import { useMitraLive } from "./parts/mitra-live";
import { settingsStore } from "./parts/settings-store";

const Back = () => (
  <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/mitra" transitionTypes={["nav-back"]}>
    <Icon name="back" size={22} />
  </Link>
);

/**
 * AI3 A tip with its reasons: a two-week price test for a low-priced item most orders have, with
 * the money it may add or lose worked out from the shop's own orders, as on the phone. Starting it
 * changes nothing by itself: the owner changes the price on the menu and Mitra compares the weeks.
 */
export default function ScreenAi3Tip() {
  const { ready, now, scope, days } = useMitraLive();
  const { running, skipped } = testStore.use();
  const settings = settingsStore.use();
  const on = settings.AI7?.pricesAndCombos !== false;
  const tip = useMemo(() => (scope ? priceTip(scope, days) : null), [scope, days]);
  const shown = tip && on && !((skipped[tip.id] ?? 0) > now) ? tip : null;

  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <div data-console-dock style={{ display: "grid", gap: "8px" }}>
          {shown ? (
            <TipActions tip={shown} running={running.some((t) => t.itemId === shown.itemId)} />
          ) : (
            <Link className="btn out lg" style={{ width: "100%" }} href="/console/mitra" transitionTypes={["nav-back"]}>
              Back to today&apos;s plan
            </Link>
          )}
        </div>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Back />
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Tip
        </p>
        {shown && <span className="chip wait">Estimate</span>}
      </div>
      {!ready ? (
        <Connecting />
      ) : !shown ? (
        <p style={{ marginTop: "12px", lineHeight: "1.5" }}>
          {!on
            ? "Price and combo tips are off in Mitra settings"
            : tip
              ? "You skipped this tip. Mitra suggests it again two weeks after you skipped it."
              : "No price tip right now. Mitra looks for a low-priced item that most orders have, and needs about 15 orders and 3 earlier days first."}
        </p>
      ) : (
        <>
          <span className="chip">Price tests: Pro</span>
          <h1 className="d" style={{ fontSize: "30px", marginTop: "10px" }}>
            Try {lower(shown.name)} at {inr(shown.to)} for two weeks
          </h1>
          <p style={{ fontWeight: "600", marginTop: "16px" }}>Why</p>
          <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "15px", display: "grid", gap: "6px" }}>
            <li>
              {share(shown.part)} orders have {lower(shown.name)}, at {inr(shown.from)}
            </li>
            <li>You sell about {count(Math.round(shown.perDay))} a day, going by your last 7 days</li>
            <li>
              {inr(shown.to - shown.from)} more is small next to your average bill of {inr(Math.round(shown.ticket / 100) * 100)}
            </li>
          </ul>
          <div className="card" style={{ padding: "14px", marginTop: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>
              If fewer than 1 in 10 people skip {lower(shown.name)}
            </p>
            <p style={{ marginTop: "2px" }}>
              <b className="num" style={{ fontSize: "20px" }}>
                {inr(shown.gainLow)} to {inr(shown.gainHigh)}
              </b>{" "}
              more a week
            </p>
            <p className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>
              {shown.lossMax ? `If 1 in 4 skip it, you could lose about ${inr(shown.lossMax)} a week. The test tells you which.` : "The test tells you which."}
            </p>
          </div>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
            How the test works: you change the price on your menu, Mitra compares the next two weeks with the two before, then tells you to keep it or go back.
          </div>
        </>
      )}
    </PhoneScreen>
  );
}

export const title = "A tip, with its reasons";
