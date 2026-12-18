"use client";

import "@/screens/join/parts/forms.css";
import Link, { useRouter } from "@/ui/link";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SyncProvider, useClient, useNow, useWorld } from "@/features/sync/react";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { waShare } from "@/features/whatsapp";
import { BUSINESS } from "@/features/sync/business";
import type { Customer } from "@/features/sync/model";
import { Act, ConsoleMain, CountUp, Icon, Sheet, toast } from "@/ui/vm";
import { inr } from "@/screens/join/parts/checks";
import { ChoiceCards, Field, FormProvider, LeaveGuard, SelectField, useLocalForm } from "@/screens/join/parts/form";
import { createStore } from "@/screens/join/parts/store";

/** Meta's price for one marketing message in India, in paise (before GST). */
const PER_MESSAGE = 86;

interface Campaign {
  id: string;
  name: string;
  to: string;
  count: number;
  when: string;
  cost: string;
  status: "scheduled" | "sent" | "back" | "meta";
  back?: number;
  costPaise?: number;
  at?: number;
}

const SEED: Campaign[] = [
  { id: "c1", name: "Saturday breakfast offer", to: "who agreed to offers", count: 142, when: "28 Nov, 7:30 am", cost: "About ₹122 + GST", status: "scheduled" },
  { id: "c2", name: "We miss you", to: "not seen in 3 weeks", count: 12, when: "20 Nov", cost: "₹10.32 + GST", status: "back", back: 4 },
  { id: "c3", name: "Diwali sweets", to: "", count: 138, when: "29 Oct", cost: "₹118.68 + GST", status: "sent" },
  { id: "c4", name: "New evening menu", to: "", count: 0, when: "Draft", cost: "—", status: "meta" }
];
/**
 * A real shop has no scheduler on the server yet: a campaign goes now, to the WhatsApp queue, and
 * its list starts empty. The demo keeps its sample campaigns and scheduling.
 */
const REAL = syncMode() === "remote";
export const campaignStore = createStore<{ list: Campaign[] }>("vm.campaigns.v1", { list: REAL ? [] : SEED });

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

const STATUS: Record<Campaign["status"], { chip: string; text: (c: Campaign) => string }> = {
  scheduled: { chip: "new", text: () => "Scheduled" },
  sent: { chip: "ok", text: () => "Sent" },
  back: { chip: "ok", text: (c) => `Sent, ${c.back} came back` },
  meta: { chip: "wait", text: () => "Waiting for Meta approval" }
};

function CampaignsInner() {
  const world = useWorld();
  const now = useNow(60_000);
  const { list } = campaignStore.use();
  const a = audiences(Object.values(world.customers), now);
  const [hi, setHi] = useState(-1);
  const [open, setOpen] = useState<Campaign | null>(null);
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const monthOf = (t: number) => new Date(t + 330 * 60_000).toISOString().slice(0, 7);
  const month = monthOf(now || 0);
  const spent = list.filter((c) => c.at && monthOf(c.at) === month && c.status !== "scheduled").reduce((s, c) => s + (c.costPaise ?? 0), 0) + (REAL ? 0 : 12_868);
  const onKey = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = Math.max(0, Math.min(list.length - 1, hi + (e.key === "ArrowDown" ? 1 : -1)));
    setHi(next);
    rows.current[next]?.focus();
  };
  const cancel = (c: Campaign) => {
    const before = campaignStore.get().list;
    campaignStore.set({ list: before.filter((x) => x.id !== c.id) });
    setOpen(null);
    toast(`${c.name} cancelled. Nothing was sent.`, { tone: "ok", action: { label: "Undo", onClick: () => campaignStore.set({ list: before }) } });
  };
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
            Spent with Meta this month
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp to={spent / 100} prefix="₹" decimals={2} />
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            {REAL ? "estimated, billed by Meta, not us" : "billed by Meta, not us"}
          </p>
        </div>
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead>
            <tr>
              <th>Campaign</th>
              <th>To</th>
              <th>When</th>
              <th>Cost</th>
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
                onClick={() => setOpen(c)}
                onKeyDown={(e) => e.key === "Enter" && setOpen(c)}
              >
                <td>
                  <b>{c.name}</b>
                </td>
                <td>{c.count ? `${c.count}${c.to ? ` ${c.to}` : ""}` : "—"}</td>
                <td>{c.when}</td>
                <td>{c.cost}</td>
                <td>
                  <span className={`chip ${STATUS[c.status].chip}`}>{STATUS[c.status].text(c)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        Messages go from your own WhatsApp Business number. Meta charges about ₹0.86 for each offer message plus GST. Order updates cost about ₹0.12.
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Campaign"} dialog>
        {open && (
          <>
            <p className="d" style={{ fontSize: "24px" }}>
              {open.name}
            </p>
            <p style={{ marginTop: "6px" }}>
              <span className={`chip ${STATUS[open.status].chip}`}>{STATUS[open.status].text(open)}</span>
            </p>
            <p style={{ marginTop: "10px", fontSize: "15px" }}>
              {open.status === "meta"
                ? "Meta is checking the template. You can send it once it's approved, usually within a day."
                : open.status === "scheduled"
                  ? `Goes to ${open.count} customers ${open.when === "Now" ? "now" : `on ${open.when}`}. ${open.cost}.`
                  : `Went to ${open.count} customers on ${open.when}. ${open.cost}.`}
            </p>
            <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
              {open.status === "scheduled" && (
                <button type="button" className="btn out" style={{ color: "#c21f1f", borderColor: "#c21f1f" }} onClick={() => cancel(open)}>
                  Cancel this campaign
                </button>
              )}
              <button type="button" className="btn ghost" onClick={() => setOpen(null)}>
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

const TEMPLATES = ["Weekend offer, approved by Meta on 22 Nov", "We miss you, approved by Meta on 3 Nov", "New evening menu, waiting for Meta"];
const istNow = () => new Date(Date.now() + 330 * 60_000);
const whenFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const dayLabelFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

function CampaignEditorInner() {
  const world = useWorld();
  const client = useClient();
  const router = useRouter();
  const now = useNow(60_000);
  const a = audiences(Object.values(world.customers), now);
  const initial = useMemo(() => {
    const d = istNow();
    d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
    if (REAL) return { name: "New offer", template: TEMPLATES[0], words: "", audience: "everyone", day: d.toISOString().slice(0, 10), time: "07:30" };
    return { name: "Saturday breakfast offer", template: TEMPLATES[0], words: "Dosa Saturday at Sri Sai Tiffins: 15% off orders over ₹200 before 10 am. Use code SAT15.", audience: "everyone", day: d.toISOString().slice(0, 10), time: "07:30" };
  }, []);
  const { form, vals } = useLocalForm(initial);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const group = vals.audience === "regulars" ? a.regulars : vals.audience === "away" ? a.away : a.everyone;
  const cost = group.length * PER_MESSAGE;
  const changed = Object.keys(initial).filter((k) => (vals as Record<string, unknown>)[k] !== (initial as Record<string, unknown>)[k]).length;
  const whenText = vals.day ? `${whenFmt.format(new Date(`${vals.day}T12:00:00+05:30`)).replace(",", "")}, ${String(vals.time)}` : "";

  const ask = () => {
    if (!form.validateAll()) return false;
    setConfirm(true);
    return false;
  };
  const finish = (sendNow: boolean) => {
    setBusy(true);
    let sent = 0;
    if (sendNow) for (const c of group) if (client.mutate("message.remind", { shopId: BUSINESS, customerId: c.id, text: String(vals.words) }).ok) sent++;
    const t = String(vals.time).split(":").map(Number);
    const label = sendNow ? "Now" : `${dayLabelFmt.format(new Date(`${vals.day}T12:00:00+05:30`))}, ${((t[0] + 11) % 12) + 1}:${String(t[1]).padStart(2, "0")} ${t[0] < 12 ? "am" : "pm"}`;
    const row: Campaign = {
      id: `c${Date.now()}`,
      name: String(vals.name).trim(),
      to: vals.audience === "regulars" ? "regulars, 5+ orders" : vals.audience === "away" ? "not seen in 3 weeks" : "who agreed to offers",
      count: group.length,
      when: label,
      cost: `${sendNow ? "" : "About "}${inr(cost)} + GST`,
      status: sendNow ? "sent" : "scheduled",
      costPaise: cost,
      at: Date.now()
    };
    campaignStore.set((cur) => ({ list: [row, ...cur.list] }));
    setConfirm(false);
    setBusy(false);
    if (REAL) toast(`Queued for ${sent} customers, WhatsApp settings shows any that need sending from your phone`, { tone: "ok", ms: 4500 });
    else toast(sendNow ? `Sent to ${sent} customers. Demo: nothing left this computer.` : `Scheduled for ${whenText}. You can cancel it until then.`, { tone: "ok", ms: 4500 });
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
            <SelectField name="template" label="Message template" defaultValue={TEMPLATES[0]} options={TEMPLATES} labelStyle={{ marginTop: "14px" }} style={{ height: "48px", gap: "8px" }} hint={String(vals.template).includes("waiting") ? <span style={{ color: "#8a5a00" }}>Meta hasn&apos;t approved this one yet; it can&apos;t be sent</span> : undefined} />
            <Field
              name="words"
              label="Your words in the template"
              multiline
              rows={3}
              maxLength={300}
              check={(v) => (v.trim().length < 10 ? "Write the offer in a sentence or two." : String(form.values.get("template")).includes("waiting") ? "Choose an approved template first." : null)}
              labelStyle={{ marginTop: "14px" }}
              style={{ height: "96px", alignItems: "flex-start" }}
              hint={`${String(vals.words).length} of 300 characters`}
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
            <div style={{ display: REAL ? "none" : "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "12px", alignItems: "start" }}>
              <Field name="day" label="Send on" type="date" check={(v) => (!v ? "Choose a day." : v < istNow().toISOString().slice(0, 10) ? "Choose today or a later day." : null)} labelStyle={{ marginTop: "12px" }} style={{ height: "48px", gap: "8px" }} />
              <Field name="time" label="At" type="time" check={(v) => (!v ? "Choose a time." : Number(v.slice(0, 2)) < 7 || Number(v.slice(0, 2)) >= 21 ? "Send between 7 am and 9 pm, so no one is woken up." : null)} labelStyle={{ marginTop: "12px" }} style={{ height: "48px", gap: "8px" }} />
            </div>
          </section>
          <section style={{ flex: "1 1 400px", minWidth: "0" }}>
            <p className="d" style={{ fontSize: "20px" }}>
              Preview
            </p>
            <div style={{ background: "#ece5dd", borderRadius: "18px", padding: "18px", marginTop: "8px" }} aria-live="polite">
              <div style={{ background: "#fff", borderRadius: "4px 14px 14px 14px", padding: "12px 14px", maxWidth: "320px", fontSize: "15px", lineHeight: "1.45", overflowWrap: "anywhere" }}>
                <b>{world.shops[BUSINESS]?.name ?? "Your shop"}</b>
                <br />
                {String(vals.words).trim() || <span className="muted">Your words appear here</span>}
                <br />
                <Act style={{ color: "#0b5cad" }} onClick={() => toast("In WhatsApp this opens your shop page", { tone: "info" })}>
                  Order now
                </Act>
                <p className="muted" style={{ fontSize: "12px", marginTop: "6px" }}>
                  Reply STOP to stop offers from this shop.
                </p>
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
                  <span className="muted">Estimated cost</span>
                  <span style={{ textAlign: "right" }}>{inr(cost)} + GST, billed by Meta</span>
                </p>
                <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
                  <span className="muted">Stop requests so far</span>
                  <span style={{ textAlign: "right" }}>{a.stopped}, never included</span>
                </p>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "14px" }}>
              <button type="button" className="btn signal lg" data-submit onClick={ask} disabled={!group.length} title={group.length ? undefined : "No one in this group has agreed to offers"}>
                {REAL ? "Send campaign" : "Schedule campaign"}
              </button>
              <button
                type="button"
                className="btn out lg"
                onClick={() => {
                  if (!REAL) return toast("Test sent to your WhatsApp, +91 98490 12345 (demo)", { tone: "ok" });
                  const words = String(vals.words).trim();
                  if (!words) return toast("Write your words first", { tone: "info" });
                  window.open(waShare(`${world.shops[BUSINESS]?.name ?? ""}\n${words}\nReply STOP to stop offers from this shop.`), "_blank", "noopener");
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
          <p style={{ marginTop: "8px", fontSize: "15px" }}>
            Only people who agreed to offers get it. About {inr(cost)} + GST, billed to you by Meta.{REAL ? "" : <> Scheduled for <b>{whenText}</b>.</>}
          </p>
          <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
            {REAL ? (
              <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} data-autofocus onClick={() => finish(true)}>
                Send now
              </button>
            ) : (
              <>
                <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} data-autofocus onClick={() => finish(false)}>
                  Schedule for {whenText}
                </button>
                <button type="button" className="btn out" onClick={() => finish(true)}>
                  Send now instead
                </button>
              </>
            )}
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
      <CampaignEditorInner />
    </SyncProvider>
  );
}
