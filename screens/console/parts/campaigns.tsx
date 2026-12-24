"use client";

import "@/screens/join/parts/forms.css";
import Link, { useRouter } from "@/ui/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SyncProvider, useClient, useNow, useWorld } from "@/features/sync/react";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { waShare } from "@/features/whatsapp";
import { festivalPrep, messageStart } from "@/features/festival-prep";
import { platformFacts } from "@/features/platform";
import { BUSINESS } from "@/features/sync/business";
import type { Customer } from "@/features/sync/model";
import { ConsoleMain, CountUp, Icon, Sheet, toast } from "@/ui/vm";
import { ChoiceCards, Field, FormProvider, LeaveGuard, useLocalForm } from "@/screens/join/parts/form";
import { campaignsOf, kolkataTime, latestReplies, OFFER_FOOTER, offerIntro, offersSentThisMonth, quietHours, type CampaignAudience, type CampaignSummary } from "@/features/sync/campaigns";

const isDaytime = (at: number) => !quietHours(at);

const DAY = 86_400_000;
export function audiences(customers: Customer[], now: number) {
  const mine = customers.filter((c) => c.shopId === BUSINESS);
  const ok = mine.filter((c) => c.offers);
  return {
    total: mine.length,
    stopped: mine.length - ok.length,
    everyone: ok,
    regulars: ok.filter((c) => c.orders >= 5),
    away: now ? ok.filter((c) => now - c.lastAt > 21 * DAY) : []
  };
}

const STATUS: Record<CampaignSummary["status"], { chip: string; text: (c: CampaignSummary) => string }> = {
  scheduled: { chip: "new", text: () => "Scheduled" },
  sending: { chip: "wait", text: () => "Sending" },
  sent: { chip: "ok", text: (c) => (c.replies ? `Sent, ${c.replies} replied` : "Sent") },
  cancelled: { chip: "", text: () => "Cancelled" }
};

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
/** "Sat 19 Dec, 7:30 am", Kolkata time. */
const when = (at: number) => `${dayFmt.format(new Date(at)).replace(",", "")}, ${timeFmt.format(new Date(at)).toLowerCase()}`;
/** The words the business wrote, without the "Shop name: " the message starts with. */
const words = (text: string, shopName: string) => (text.startsWith(`${shopName}: `) ? text.slice(shopName.length + 2) : text);

function CampaignsInner() {
  const world = useWorld();
  const client = useClient();
  const now = useNow(60_000);
  const shopName = world.shops[BUSINESS]?.name ?? "";
  const list = campaignsOf(world, BUSINESS, now);
  const replies = latestReplies(world, BUSINESS, 8);
  const a = audiences(Object.values(world.customers), now);
  const [hi, setHi] = useState(-1);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list.find((c) => c.id === openId) ?? null;
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = Math.max(0, Math.min(list.length - 1, hi + (e.key === "ArrowDown" ? 1 : -1)));
    setHi(next);
    rows.current[next]?.focus();
  };
  const cancel = (c: CampaignSummary) => {
    const result = client.mutate("campaign.cancel", { shopId: BUSINESS, campaignId: c.id });
    if (!result.ok) return toast(result.error, { tone: "bad" });
    setOpenId(null);
    toast(`${c.name} cancelled, the messages not sent yet won't go`, { tone: "ok" });
  };
  const numbers = (c: CampaignSummary): [string, number][] => [
    ["Customers", c.count],
    ["Reached WhatsApp", c.sent],
    ["Delivered", c.delivered],
    ["Read", c.read],
    ["Replied", c.replies],
    ["Not sent", c.failed + c.stopped]
  ];
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          WhatsApp campaigns
        </h1>
        <Link className="btn ink sm" href="/console/campaigns/new" transitionTypes={["nav-forward"]}>
          <Icon name="plus" size={18} />
          New campaign
        </Link>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Agreed to offers
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp to={a.everyone.length} />
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            of {a.total} customers
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Stopped offers
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp to={a.stopped} />
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            never messaged again
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Offers sent this month
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp to={now ? offersSentThisMonth(world, BUSINESS, now) : 0} />
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            reached WhatsApp
          </p>
        </div>
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "760px" }}>
          <thead>
            <tr>
              <th>Campaign</th>
              <th>To</th>
              <th>When</th>
              <th>Reached</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKey}>
            {list.map((c, i) => (
              <tr
                key={c.id}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                tabIndex={i === Math.max(0, hi) ? 0 : -1}
                className="arrive"
                style={{ background: i === hi ? "#f2f4f0" : undefined, outline: "none", cursor: "pointer" }}
                onFocus={() => setHi(i)}
                onClick={() => setOpenId(c.id)}
                onKeyDown={(e) => e.key === "Enter" && setOpenId(c.id)}
              >
                <td>
                  <b>{c.name}</b>
                </td>
                <td>{c.count} customers</td>
                <td>{when(c.at)}</td>
                <td>{c.status === "scheduled" || c.status === "cancelled" ? "—" : `${c.delivered} delivered, ${c.read} read`}</td>
                <td>
                  <span className={`chip ${STATUS[c.status].chip}`}>{STATUS[c.status].text(c)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <p className="muted" style={{ marginTop: "12px" }}>
            No campaigns yet, send an offer to the customers who agreed to hear from you
          </p>
        )}
      </div>
      <h2 className="d" style={{ fontSize: "20px", marginTop: "24px" }}>
        Replies on WhatsApp
      </h2>
      {replies.length ? (
        <div className="panel" style={{ padding: "4px 16px", marginTop: "8px" }}>
          {replies.map((r) => (
            <p key={r.id} style={{ display: "flex", gap: "12px", padding: "10px 0", borderBottom: "1px solid #e4e7e1", fontSize: "15px" }}>
              <b style={{ fontWeight: "600", whiteSpace: "nowrap" }}>{r.name}</b>
              <span style={{ flex: "1", minWidth: "0", overflowWrap: "anywhere" }}>{r.text}</span>
              <span className="muted" style={{ fontSize: "13px", whiteSpace: "nowrap" }}>
                {when(r.at)}
              </span>
            </p>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: "8px" }}>
          What customers write back to your offers and updates shows here as it comes in
        </p>
      )}
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        Offers go from VyapaarMate&apos;s WhatsApp number in your shop&apos;s name, only to customers who agreed, never between 9 pm and 7 am, and a STOP reply ends them
      </div>
      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open?.name ?? "Campaign"} dialog>
        {open && (
          <>
            <p className="d" style={{ fontSize: "24px" }}>
              {open.name}
            </p>
            <p style={{ marginTop: "6px" }}>
              <span className={`chip ${STATUS[open.status].chip}`}>{STATUS[open.status].text(open)}</span>
            </p>
            <p style={{ marginTop: "10px", fontSize: "15px" }}>{open.status === "scheduled" ? `Goes on ${when(open.at)}` : `${open.status === "cancelled" ? "Was for" : "Went on"} ${when(open.at)}`}</p>
            <p className="muted" style={{ marginTop: "8px", fontSize: "14px", overflowWrap: "anywhere" }}>
              {words(open.text, shopName)}
            </p>
            <div style={{ marginTop: "12px", fontSize: "15px" }}>
              {numbers(open).map(([k, v]) => (
                <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
                  <span className="muted">{k}</span>
                  <span className="num">{v}</span>
                </p>
              ))}
            </div>
            <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
              {(open.status === "scheduled" || open.status === "sending") && (
                <button type="button" className="btn out" style={{ color: "#c21f1f", borderColor: "#c21f1f" }} onClick={() => cancel(open)}>
                  Cancel this campaign
                </button>
              )}
              <button type="button" className="btn ghost" onClick={() => setOpenId(null)}>
                Close
              </button>
            </div>
          </>
        )}
      </Sheet>
    </ConsoleMain>
  );
}

/** B34: campaigns with consented-audience numbers from the demo customers. */
export function CampaignsScreen() {
  return (
    <SyncProvider device={ownerKey()}>
      <CampaignsInner />
    </SyncProvider>
  );
}

const istNow = () => new Date(Date.now() + 330 * 60_000);
const istToday = () => istNow().toISOString().slice(0, 10);

function CampaignEditorInner() {
  const world = useWorld();
  const client = useClient();
  const router = useRouter();
  const now = useNow(60_000);
  const a = audiences(Object.values(world.customers), now);
  const shopName = world.shops[BUSINESS]?.name ?? "Your shop";
  // From a festival on the counter (parts/festival.tsx): words about it, with the offer made for it.
  const festivalId = useSearchParams().get("festival");
  const [opened] = useState(() => ({ world, at: Date.now() }));
  const initial = useMemo(() => {
    const festival = platformFacts().festivals.find((f) => f.id === festivalId);
    const shop = opened.world.shops[BUSINESS];
    if (festival) return { audience: "everyone", ...messageStart(festival, opened.at, (shop && festivalPrep(opened.world, shop, festival, opened.at).offer) || "") };
    const d = istNow();
    d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
    const sample = syncMode() !== "remote";
    return {
      name: sample ? "Saturday breakfast offer" : "New offer",
      words: sample ? "Dosa Saturday: 15% off orders over ₹200 before 10 am. Use code SAT15." : "",
      audience: "everyone",
      day: d.toISOString().slice(0, 10),
      time: "07:30"
    };
  }, [festivalId, opened]);
  const { form, vals } = useLocalForm(initial);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const audience = String(vals.audience) as CampaignAudience;
  const group = audience === "regulars" ? a.regulars : audience === "away" ? a.away : a.everyone;
  const changed = Object.keys(initial).filter((k) => (vals as Record<string, unknown>)[k] !== (initial as Record<string, unknown>)[k]).length;
  const sendAt = vals.day && vals.time ? kolkataTime(String(vals.day), String(vals.time)) : 0;
  const whenText = sendAt ? when(sendAt) : "";

  const ask = () => {
    if (!form.validateAll()) return false;
    setConfirm(true);
    return false;
  };
  const finish = (sendNow: boolean) => {
    setBusy(true);
    const result = client.mutate("campaign.send", { shopId: BUSINESS, name: String(vals.name).trim(), audience, text: String(vals.words).trim(), sendAt: sendNow ? null : sendAt });
    setBusy(false);
    if (!result.ok) return toast(result.error, { tone: "bad" });
    setConfirm(false);
    toast(sendNow ? `Sending to ${group.length} customers, each one's progress shows on the campaigns page` : `Scheduled for ${whenText}, you can cancel it until then`, { tone: "ok", ms: 4500 });
    router.push("/console/campaigns", { transitionTypes: ["nav-back"] });
  };

  return (
    <FormProvider form={form}>
      <ConsoleMain style={{ padding: "20px 24px 32px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
            New campaign
          </h1>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
          <section style={{ flex: "1 1 400px", minWidth: "0" }} data-form>
            <Field name="name" label="Name (only you see it)" check="name" autoComplete="off" labelStyle={{ marginTop: "6px" }} style={{ height: "48px", gap: "8px" }} />
            <Field
              name="words"
              label="Your offer"
              multiline
              rows={3}
              maxLength={300}
              check={(v) => (v.trim().length < 10 ? "Write the offer in a sentence or two." : null)}
              labelStyle={{ marginTop: "14px" }}
              style={{ height: "96px", alignItems: "flex-start" }}
              hint={`${String(vals.words).length} of 300 characters, sent in VyapaarMate's offer template approved by Meta`}
            />
            <p style={{ fontWeight: "600", marginTop: "16px" }}>Who gets it</p>
            <ChoiceCards
              name="audience"
              label="Who gets it"
              defaultValue="everyone"
              firstMargin="8px"
              options={[
                { value: "everyone", title: <b>Everyone who agreed to offers</b>, sub: `${a.everyone.length} customers` },
                { value: "regulars", title: "Regulars: 5+ orders", sub: `${a.regulars.length} customers` },
                { value: "away", title: "Not seen in 3 weeks", sub: a.away.length ? `${a.away.length} customers` : "No one right now: everyone came in lately" }
              ]}
            />
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "12px", alignItems: "start" }}>
              <Field
                name="day"
                label="Send on"
                type="date"
                check={(v) => (!v ? "Choose a day." : v < istToday() ? "Choose today or a later day." : kolkataTime(v, "00:00") > Date.now() + 30 * DAY ? "Choose a day in the next 30 days." : null)}
                labelStyle={{ marginTop: "12px" }}
                style={{ height: "48px", gap: "8px" }}
              />
              <Field
                name="time"
                label="At"
                type="time"
                check={(v) => (!v ? "Choose a time." : Number(v.slice(0, 2)) < 7 || Number(v.slice(0, 2)) >= 21 ? "Send between 7 am and 9 pm, so no one is woken up." : null)}
                labelStyle={{ marginTop: "12px" }}
                style={{ height: "48px", gap: "8px" }}
              />
            </div>
          </section>
          <section style={{ flex: "1 1 400px", minWidth: "0" }}>
            <p className="d" style={{ fontSize: "20px" }}>
              Preview
            </p>
            <div style={{ background: "#ece5dd", borderRadius: "18px", padding: "18px", marginTop: "8px" }} aria-live="polite">
              <div style={{ background: "#fff", borderRadius: "4px 14px 14px 14px", padding: "12px 14px", maxWidth: "320px", fontSize: "15px", lineHeight: "1.45", overflowWrap: "anywhere" }}>
                {offerIntro(shopName)}
                <br />
                <br />
                {String(vals.words).trim() || <span className="muted">Your offer appears here</span>}
                <br />
                <br />
                {OFFER_FOOTER}
              </div>
            </div>
            <div className="panel" style={{ padding: "14px", marginTop: "12px" }}>
              <div style={{ marginTop: "0px", fontSize: "15px" }}>
                <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
                  <span className="muted">Messages</span>
                  <span key={group.length} className="flash" style={{ textAlign: "right" }}>
                    {group.length}
                  </span>
                </p>
                <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
                  <span className="muted">Stop requests so far</span>
                  <span style={{ textAlign: "right" }}>{a.stopped}, never included</span>
                </p>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "14px" }}>
              <button type="button" className="btn signal lg" data-submit onClick={ask} disabled={!group.length} title={group.length ? undefined : "No one in this group has agreed to offers"}>
                Schedule campaign
              </button>
              <button
                type="button"
                className="btn out lg"
                onClick={() => {
                  const text = String(vals.words).trim();
                  if (!text) return toast("Write your offer first", { tone: "info" });
                  window.open(waShare(`${offerIntro(shopName)}\n\n${text}\n\n${OFFER_FOOTER}`), "_blank", "noopener");
                }}
              >
                Send me a test
              </button>
            </div>
          </section>
        </div>
        <Sheet open={confirm} onClose={() => setConfirm(false)} label="Confirm campaign" dialog>
          <p className="d" style={{ fontSize: "24px" }}>
            Send to {group.length} customers?
          </p>
          <p style={{ marginTop: "8px", fontSize: "15px" }}>Only people who agreed to offers get it, and anyone who replies STOP before it goes is left out</p>
          <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} data-autofocus onClick={() => finish(false)}>
              Schedule for {whenText}
            </button>
            <button type="button" className="btn out" onClick={() => finish(true)} disabled={!now || !isDaytime(now)} title={now && !isDaytime(now) ? "Offers go between 7 am and 9 pm" : undefined}>
              {now && !isDaytime(now) ? "Send now works between 7 am and 9 pm" : "Send now instead"}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>
              Keep editing
            </button>
          </div>
        </Sheet>
        <LeaveGuard dirty={changed > 0 && !confirm} onSave={ask} count={changed} />
      </ConsoleMain>
    </FormProvider>
  );
}

/** B35: the campaign editor with a live WhatsApp preview; counts include consented customers only. */
export function CampaignEditor() {
  return (
    <SyncProvider device={ownerKey()}>
      <Suspense fallback={null}>
        <CampaignEditorInner />
      </Suspense>
    </SyncProvider>
  );
}
