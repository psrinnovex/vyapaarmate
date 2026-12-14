"use client";

import Link from "@/ui/link";
import { Icon, ConsoleMain } from "@/ui/vm";
import { testProgress } from "@/features/mitra/engine";
import { plural, shortDate } from "@/features/mitra/words";
import { BUSINESS } from "@/features/sync/business";
import { istDay } from "@/features/sync/model";
import { offerState, offerWords } from "@/features/sync/offers";
import { Connecting } from "./parts/live";
import { testStore } from "./parts/mitra";
import { useMitraLive } from "./parts/mitra-live";

const VERDICT: Record<string, { cls: string; text: string }> = {
  early: { cls: "chip wait", text: "Too early to call" },
  keep: { cls: "chip ok", text: "Keep it" },
  back: { cls: "chip bad", text: "Go back" },
  unclear: { cls: "chip", text: "No clear effect" }
};

/**
 * AI9 Tests and results (console): each test started from a tip, the item's sales a day since it
 * started against the two weeks before and a verdict after 14 days, then the shop's offers with
 * how often each was used. All from the shop's own orders, as on the phone.
 */
const STATE = { on: { cls: "chip new", text: "Running" }, off: { cls: "chip", text: "Paused" }, later: { cls: "chip wait", text: "Not started" }, ended: { cls: "chip", text: "Ended" } } as const;

export default function ScreenAi9Experiments() {
  const { ready, world, now } = useMitraLive();
  const { running } = testStore.use();
  const rows = now ? running.map((t) => ({ t, p: testProgress(t, world, BUSINESS, now) })) : [];
  const offers = Object.values(world.offers)
    .filter((o) => o.shopId === BUSINESS)
    .sort((a, b) => Number(offerState(b, istDay(now)) === "on") - Number(offerState(a, istDay(now)) === "on") || b.uses - a.uses);
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Tests and results
        </h1>
        <Link className="btn ink sm" href="/console/mitra/tip" transitionTypes={["nav-forward"]}>
          <Icon name="plus" size={18} />
          New test
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Pro. Every tip you try is measured: the days after it started compared with the two weeks before.
      </p>
      {!ready ? (
        <Connecting />
      ) : (
        <>
          <div style={{ overflowX: "auto", marginTop: "14px" }}>
            <table className="tbl" style={{ minWidth: "720px" }}>
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Started</th>
                  <th>So far</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ t, p }) => (
                  <tr key={t.id}>
                    <td>
                      <b>{t.name}</b>
                    </td>
                    <td>
                      {shortDate(istDay(t.at))}, {p.done ? "done" : `day ${p.day} of 14`}
                    </td>
                    <td>{p.words}</td>
                    <td>
                      <span className={VERDICT[p.verdict].cls}>{VERDICT[p.verdict].text}</span>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No tests yet. Start one from a tip and Mitra measures it here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {offers.length > 0 && (
            <>
              <p style={{ fontWeight: "600", marginTop: "20px" }}>Offers</p>
              <div style={{ overflowX: "auto", marginTop: "8px" }}>
                <table className="tbl" style={{ minWidth: "720px" }}>
                  <thead>
                    <tr>
                      <th>Offer</th>
                      <th>What it gives</th>
                      <th>Used</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offers.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <b>{o.code}</b>
                        </td>
                        <td>{offerWords(o, istDay(now))}</td>
                        <td>{plural(o.uses, "time")}</td>
                        <td>
                          <span className={STATE[offerState(o, istDay(now))].cls}>{STATE[offerState(o, istDay(now))].text}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        A verdict needs at least 2 weeks and enough orders. If the result could be luck, it says so.
      </div>
    </ConsoleMain>
  );
}

export const title = "Tests and results (console)";
