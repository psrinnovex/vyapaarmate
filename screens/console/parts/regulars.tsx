"use client";

import "@/screens/join/parts/forms.css";
import Link from "@/ui/link";
import { useMemo, useState } from "react";
import { Icon, PhoneScreen, Sheet, toast } from "@/ui/vm";
import { awayRegulars, backMessage, bestOffer, MESSAGE_PAISE } from "@/features/mitra/engine";
import { listWords, plural } from "@/features/mitra/words";
import { BUSINESS } from "@/features/sync/business";
import { inr } from "@/features/sync/format";
import { useClient } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { Connecting } from "./live";
import { mitraBoard, useMitraLive } from "./mitra-live";

const SHOWN = 4;

/**
 * AI5 Bring regulars back: customers who agreed to offers and haven't come for a week, from the
 * shop's own customers. The owner ticks who gets a note; each gets their own name and usual order;
 * nothing is sent until Approve, then each goes as a WhatsApp reminder (message.remind, as the
 * campaign screens and the phone send it).
 */
export function RegularsScreen() {
  const { ready, world, scope, now } = useMitraLive();
  const client = useClient();
  const away = useMemo(() => (scope ? awayRegulars(scope) : { agreed: [], others: 0, reminded: 0 }), [scope]);
  const offer = bestOffer(world, BUSINESS, now);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const list = away.agreed.filter((r) => !sent.includes(r.customer.id));
  const chosen = picked ?? list.map((r) => r.customer.id);
  const ticked = list.filter((r) => chosen.includes(r.customer.id));
  const n = ticked.length;
  const first = ticked[0];
  const shown = all ? list : list.slice(0, SHOWN);

  const approve = () => {
    setAsking(false);
    const done: string[] = [];
    for (const r of ticked) if (client.mutate("message.remind", { shopId: BUSINESS, customerId: r.customer.id, text: backMessage(r, offer) }).ok) done.push(r.customer.id);
    if (!done.length) return; // The engine says why.
    setSent((s) => [...s, ...done]);
    setPicked(null);
    toast(`Sent to ${plural(done.length, "regular")}. You'll see who came back in next week's report.${syncMode() === "demo" ? " Demo: nothing left this computer." : ""}`, { tone: "ok", ms: 5000 });
  };

  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        list.length ? (
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <button type="button" className="btn signal lg" style={{ width: "100%" }} disabled={!n} onClick={() => setAsking(true)}>
              {n ? `Send to ${n}, about ${inr(n * MESSAGE_PAISE)} + GST` : "Tick who should get it"}
            </button>
            <p className="muted" style={{ fontSize: "12px", textAlign: "center" }}>
              Billed by Meta. You&apos;ll see who came back in next week&apos;s report.
            </p>
          </div>
        ) : undefined
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/mitra/week" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Bring regulars back
        </p>
        <span className="chip">Pro</span>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Only customers who agreed to offers from your shop.
        {away.others ? ` ${plural(away.others, "other")} haven't, so Mitra doesn't suggest messaging them.` : ""}
        {away.reminded ? ` ${plural(away.reminded, "regular")} got a note from you this week.` : ""}
      </p>
      {!ready ? (
        <Connecting />
      ) : !list.length ? (
        <p style={{ marginTop: "16px", lineHeight: "1.5" }}>
          {sent.length || away.reminded ? "Everyone else who agreed to offers came in during the last week." : "Everyone who agreed to offers came in during the last week. Nobody to bring back right now."}
        </p>
      ) : (
        <>
          <div style={{ marginTop: "8px" }} role="group" aria-label="Regulars to message">
            {shown.map((r, i) => {
              const on = chosen.includes(r.customer.id);
              return (
                <label key={r.customer.id} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < shown.length - 1 ? "1px solid #dfe3dc" : undefined, cursor: "pointer" }}>
                  <span className="tick" style={{ alignItems: "center" }}>
                    <input type="checkbox" className="sr-only" checked={on} onChange={(e) => setPicked(e.target.checked ? [...chosen, r.customer.id] : chosen.filter((id) => id !== r.customer.id))} />
                    <span className={`box${on ? " on" : ""}`} aria-hidden />
                  </span>
                  <span style={{ flex: "1", fontSize: "15px", lineHeight: "1.35" }}>
                    <b>{r.customer.name}</b>
                    <br />
                    <span className="muted" style={{ fontSize: "13px" }}>
                      {r.sub}
                    </span>
                  </span>
                  <span className={`chip ${r.chance === "low" ? "wait" : "new"}`}>{r.chance === "low" ? "Low chance alone" : "May come back"}</span>
                </label>
              );
            })}
          </div>
          {list.length > SHOWN && !all && (
            <button type="button" className="btn ghost sm" style={{ marginTop: "6px" }} onClick={() => setAll(true)}>
              And {list.length - SHOWN} more
            </button>
          )}
          <div style={{ background: "#ece5dd", borderRadius: "14px", padding: "12px", marginTop: "12px" }}>
            <div style={{ background: "#fff", borderRadius: "4px 12px 12px 12px", padding: "8px 12px", fontSize: "14px" }}>
              {backMessage(first ?? list[0], offer)}
              <p className="muted" style={{ fontSize: "11px", marginTop: "4px" }}>
                Reply STOP to stop offers
              </p>
            </div>
          </div>
        </>
      )}
      <Sheet open={asking} onClose={() => setAsking(false)} label="Approve message" dialog>
        <p className="d" style={{ fontSize: "24px" }}>
          Send this to {plural(n, "regular")}?
        </p>
        <p className="muted" style={{ fontSize: "14px", marginTop: "6px" }}>
          Each gets their own name and usual order. Nothing is sent until you approve.
        </p>
        <div className="panel" style={{ padding: "12px 16px", marginTop: "12px", fontSize: "15px", lineHeight: "1.45" }}>
          {backMessage(first, offer)}
        </div>
        <p style={{ fontSize: "14px", marginTop: "12px" }}>To: {listWords(ticked.map((r) => r.customer.name))}</p>
        <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
          <button type="button" className="btn signal lg" data-autofocus onClick={approve}>
            Approve and send
          </button>
          <button type="button" className="btn ghost" onClick={() => setAsking(false)}>
            Not now
          </button>
        </div>
      </Sheet>
    </PhoneScreen>
  );
}

/** The page's board: the screen inside the owner's sync. */
export const RegularsBoard = mitraBoard(RegularsScreen);
