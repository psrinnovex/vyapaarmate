"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { useMemo, useState } from "react";
import { Icon, Inp, Pager, toast, usePaged } from "@/ui/vm";
import { useClient, useNow, useSnapshot } from "@/features/sync/react";
import { ago, date, phone as fmtPhone } from "@/features/sync/format";
import { isFood, type ShopKind } from "@/features/sync/model";
import { KIND_LABEL, PLAN_LABEL, type PlanKey } from "./data";
import { useAct, useCan, useOpens } from "./can";
import { Arrive, Chip, ChoiceSheet, Confirm, dm, downloadCsv, enterSends, KV, Num, Row, Rows, useRowNav } from "./kit";
import { outsideCities, pinCheck, SHOP_STATE, useDirectory, useReady, type ShopRow, type ShopState } from "./live";
import { PinEditor } from "@/screens/console/parts/shop-pin";
import { addressLine } from "@/features/geo";
import { fssaiError, gstinError, gstinPlaceError } from "@/features/tax-ids";
import { auditExport, useAuditLog } from "./team-live";

type SortKey = "name" | "kind" | "city" | "plan" | "status" | "last";
const STATUS_CHIPS: { key: ShopState | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "trading", label: "Trading" },
  { key: "waiting", label: "Waiting approval" },
  { key: "paused", label: "Paused" },
  { key: "suspended", label: "Suspended" },
  { key: "closed", label: "Closed" }
];

export function ShopsBoard() {
  const router = useRouter();
  const all = useDirectory();
  const ready = useReady();
  const now = useNow(30_000);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ShopState | "all">("all");
  const [city, setCity] = useState("all");
  const [kind, setKind] = useState("all");
  const [plan, setPlan] = useState("all");
  const [pick, setPick] = useState<"city" | "kind" | "plan" | null>(null);
  // When a shop last had an order comes from the orders.
  const orders = useCan()("orders.see");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>(orders ? { key: "last", desc: true } : { key: "name", desc: false });

  const needle = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const rows = useMemo(() => {
    const value = (r: ShopRow): string | number =>
      sort.key === "name" ? r.shop.name : sort.key === "kind" ? KIND_LABEL[r.shop.kind] : sort.key === "city" ? r.shop.city : sort.key === "plan" ? PLAN_LABEL[r.billing.plan] : sort.key === "status" ? SHOP_STATE[r.state].text : (r.lastOrderAt ?? 0);
    return all
      .filter((r) => status === "all" || r.state === status || (status === "waiting" && r.state === "sentback"))
      .filter((r) => city === "all" || r.shop.city === city)
      .filter((r) => kind === "all" || r.shop.kind === kind)
      .filter((r) => plan === "all" || r.billing.plan === plan)
      .filter((r) => !needle || [r.shop.name, r.shop.owner, r.shop.upi, r.shop.city, r.shop.area].some((t) => t.toLowerCase().includes(needle)) || (digits.length >= 3 && r.shop.phone.includes(digits)))
      .sort((a, b) => {
        const x = value(a);
        const y = value(b);
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return sort.desc ? -c : c;
      });
  }, [all, status, city, kind, plan, needle, digits, sort]);

  const paged = usePaged(rows, 25, `${status}|${city}|${kind}|${plan}|${needle}|${sort.key}|${sort.desc}`);
  const view = paged.rows;
  const open = (i: number) => view[i] && router.push(`/admin/shops/${view[i].shop.slug}`, { transitionTypes: ["nav-forward"] });
  const [active, setActive] = useRowNav(view.length, open, !pick);
  const cities = [...new Set(all.map((r) => r.shop.city))].sort();
  const kinds = [...new Set(all.map((r) => r.shop.kind))].sort();

  const th = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="adm-sort" aria-pressed={sort.key === key} onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key === "last" }))}>
        {label}
        {sort.key === key && <span aria-hidden>{sort.desc ? "↓" : "↑"}</span>}
      </button>
    </th>
  );

  const exportCsv = () => {
    downloadCsv("vyapaarmate-shops.csv", [["Shop", "Owner", "Kind", "City", "Plan", "Status", "Last order"], ...rows.map((r) => [r.shop.name, r.shop.owner, KIND_LABEL[r.shop.kind], r.shop.city, PLAN_LABEL[r.billing.plan], SHOP_STATE[r.state].text, r.lastOrderAt ? new Date(r.lastOrderAt).toISOString() : ""])]);
    auditExport(`the shop list, ${rows.length} shops`);
    toast(`Exported ${rows.length} shops, the export is in the audit log`, { tone: "ok" });
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Shops</h1>
        <Inp value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop, owner, phone or UPI ID" type="search" aria-label="Shop, owner, phone or UPI ID" title="Search (/)" style={{ width: "280px", maxWidth: "100%", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }} pre={<Icon name="search" size={18} />} />
        <button className="btn out sm" type="button" onClick={exportCsv}><Icon name="download" size={18} />Export</button>
      </div>
      <div role="toolbar" aria-label="Filter shops" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        {STATUS_CHIPS.map((c) => (
          <Chip key={c.key} on={status === c.key} onClick={() => setStatus(c.key)}>
            {c.key === "all" ? <>All <Num value={ready ? all.length : null} className="" /></> : c.label}
          </Chip>
        ))}
        <Chip on={city !== "all"} onClick={() => setPick("city")}>{city === "all" ? "City" : city}</Chip>
        <Chip on={kind !== "all"} onClick={() => setPick("kind")}>{kind === "all" ? "Kind" : KIND_LABEL[kind as ShopKind]}</Chip>
        <Chip on={plan !== "all"} onClick={() => setPick("plan")}>{plan === "all" ? "Plan" : PLAN_LABEL[plan as PlanKey]}</Chip>
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "960px" }}>
          <thead>
            <tr>{th("name", "Shop")}{th("kind", "Kind")}{th("city", "City")}{th("plan", "Plan")}{th("status", "Status")}{orders && th("last", "Last order")}</tr>
          </thead>
          <tbody>
            <Rows ready={ready}>
              {view.map((r, i) => (
                <Row key={r.shop.id} sig={`${r.state}|${r.lastOrderAt}|${r.billing.plan}`} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><Link style={{ fontWeight: "600" }} href={`/admin/shops/${r.shop.slug}`} transitionTypes={["nav-forward"]}>{r.shop.name}</Link><br /><span className="muted" style={{ fontSize: "13px" }}>{r.shop.owner}</span></td>
                  <td>{KIND_LABEL[r.shop.kind]}</td>
                  <td>{r.shop.city}</td>
                  <td>{PLAN_LABEL[r.billing.plan]}</td>
                  <td><span className={`chip ${SHOP_STATE[r.state].tone}`}>{SHOP_STATE[r.state].text}</span></td>
                  {orders && <td>{r.lastOrderAt && now ? ago(r.lastOrderAt, now) : "—"}</td>}
                </Row>
              ))}
            </Rows>
            {ready && !rows.length && <tr><td colSpan={6} className="muted">No shop matches. Clear the search or a filter.</td></tr>}
          </tbody>
        </table>
        <Pager paged={paged} label="shops" />
      </div>
      <ChoiceSheet open={pick === "city"} onClose={() => setPick(null)} title="City" value={city} onPick={setCity} options={[{ value: "all", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]} />
      <ChoiceSheet open={pick === "kind"} onClose={() => setPick(null)} title="Kind of shop" value={kind} onPick={setKind} options={[{ value: "all", label: "All kinds" }, ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
      <ChoiceSheet open={pick === "plan"} onClose={() => setPick(null)} title="Plan" value={plan} onPick={setPlan} options={[{ value: "all", label: "All plans" }, ...(Object.keys(PLAN_LABEL) as PlanKey[]).map((p) => ({ value: p, label: PLAN_LABEL[p] }))]} />
    </>
  );
}

function ShopFor({ row }: { row: ShopRow }) {
  const client = useClient();
  const act = useAct();
  const can = useCan();
  const opens = useOpens();
  const world = useSnapshot().world;
  const now = useNow(60_000);
  const { shop, billing, suspended } = row;
  const [confirm, setConfirm] = useState<"suspend" | "lift" | null>(null);
  const [note, setNote] = useState("");
  // What the team did about this business (the audit log) and its notes, newest first.
  const { entries } = useAuditLog(366, shop.id);
  const history = useMemo(() => {
    const notes = Object.values(world.notes)
      .filter((n) => n.on === "shop" && n.ref === shop.id)
      .map((n) => ({ id: n.id, text: n.text, by: `Note, ${n.by}`, at: n.at }));
    const done = (entries ?? []).filter((e) => e.kind !== "shop" || !e.did.includes("added a note")).map((e) => ({ id: `a${e.id}`, text: e.did, by: e.who, at: e.at }));
    return [...notes, ...done, { id: "joined", text: "Asked to join VyapaarMate", by: shop.owner, at: shop.createdAt }].sort((a, b) => b.at - a.at);
  }, [world.notes, entries, shop.id, shop.owner, shop.createdAt]);
  const orders30 =
    world.history.filter((h) => h.shopId === shop.id).reduce((s, h) => s + h.orders, 0) + Object.values(world.orders).filter((o) => o.shopId === shop.id && (!now || now - o.createdAt < 30 * 86_400_000)).length;
  // Complaints and listing reports from the public forms that name this business.
  const about = Object.values(world.tickets).filter((t) => t.aboutShop === shop.id);
  const complaints = about.filter((t) => t.type === "complaint");
  const openComplaints = complaints.filter((t) => t.status !== "RESOLVED" && !world.cases[t.id]?.ackAt).length;
  const reports = about.filter((t) => t.type === "listing").length;

  const suspend = (reason: string) => {
    if (!act("shop.suspend", { shopId: shop.id, reason })) return;
    toast(`${shop.name} suspended, the owner is told why`, { tone: "info" });
  };
  const lift = () => {
    if (!act("shop.unsuspend", { shopId: shop.id })) return;
    toast(`${shop.name}'s suspension lifted, the owner opens the shop when ready`, { tone: "ok" });
  };
  const saveNote = () => {
    const text = note.trim();
    if (!text) return;
    if (act("note.add", { on: "shop", ref: shop.id, text })) setNote("");
  };

  const pin = pinCheck(shop);
  const planWord = billing.plan === "founding" ? "Pro" : PLAN_LABEL[billing.plan];
  const planSub = billing.plan === "founding" ? `Free months till ${billing.next}` : billing.plan === "free" ? "No charge" : billing.state.text === "Active" ? (shop.planEnds ? `Paid till ${billing.next}` : "Active") : billing.state.text;

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>{shop.name}</h1>
        {shop.status === "CLOSED" ? (
          <span className="chip bad">Closed: the owner deleted their account</span>
        ) : suspended ? (
          can("shop.unsuspend") && <button type="button" className="btn signal sm" onClick={() => setConfirm("lift")}>Lift suspension</button>
        ) : shop.status === "APPROVED" ? (
          can("shop.suspend") && <button type="button" className="btn danger sm" onClick={() => setConfirm("suspend")}>Suspend shop</button>
        ) : (
          opens("/admin/approvals") && <Link className="btn signal sm" href={`/admin/approvals/${shop.id}`} transitionTypes={["nav-forward"]}>Review application</Link>
        )}
        {opens("/admin/health") && <Link className="btn out sm" href={`/admin/health?shop=${encodeURIComponent(shop.id)}`} transitionTypes={["nav-forward"]}>Problems at this shop</Link>}
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        {KIND_LABEL[shop.kind]}, {shop.area}, {shop.city}. Owner {shop.owner}, {fmtPhone(shop.phone)}. Joined {date(shop.createdAt)}.
      </p>
      <ChangeWaiting shopId={shop.id} />
      <AnimatePresence initial={false}>
        {suspended && (
          <Arrive key="banner" className="panel" style={{ padding: "14px 16px", marginTop: "14px", background: "#fde7e7", color: "#7a1212" }}>
            <b>Suspended {dm(suspended.at)}</b>: {suspended.reason}. Customers can&apos;t order and the owner sees this reason on their counter.
          </Arrive>
        )}
      </AnimatePresence>
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        <div className="panel" style={{ padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>Plan</p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>{planWord}</p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>{planSub}</p>
        </div>
        {can("orders.see") && (
          <div className="panel" style={{ padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>Orders, last 30 days</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={orders30} /></p>
          </div>
        )}
        {can("support.see") && (
          <>
            <div className="panel" style={{ padding: "14px" }}>
              <p className="muted" style={{ fontSize: "13px" }}>Complaints</p>
              <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={complaints.length} /></p>
              <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>{openComplaints} open</p>
            </div>
            <div className="panel" style={{ padding: "14px" }}>
              <p className="muted" style={{ fontSize: "13px" }}>Listing reports</p>
              <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={reports} /></p>
            </div>
          </>
        )}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Details</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Legal name">{shop.legalName}</KV>
            <KV k="GST">
              {shop.gstin ? (
                <>
                  {shop.gstin} <NumberCheck problem={gstinError(shop.gstin) ?? gstinPlaceError(shop.gstin, shop.address)} />
                  <br />
                  <PortalLink value={shop.gstin} href="https://www.gst.gov.in/" label="Look up on the GST portal" hint="GSTIN copied; on the GST portal choose Search Taxpayer and paste it" />
                </>
              ) : (
                "Not registered (declared)"
              )}
            </KV>
            {(isFood(shop.kind) || shop.fssai) && (
            <KV k="FSSAI">
              {shop.fssai ? (
                <>
                  {shop.fssai} <NumberCheck problem={fssaiError(shop.fssai)} />
                  <br />
                  <PortalLink value={shop.fssai} href="https://foscos.fssai.gov.in/" label="Look up on FoSCoS" hint="FSSAI number copied; on FoSCoS choose FBO Search and paste it" />
                </>
              ) : (
                "Missing"
              )}
            </KV>
            )}
            <KV k="UPI ID">{shop.upi}</KV>
            <KV k="Own Cashfree">{shop.autoConfirm ? "Connected, customers can pay online" : "Not connected"}</KV>
            <KV k="Shop pin">
              {pin.gave}. <span className={`chip ${pin.result.tone}`}>{pin.result.text}</span>
              {outsideCities(shop) && shop.status === "APPROVED" && <span className="muted" style={{ display: "block", fontSize: 14 }}>Customers nearby don&apos;t find it until its city opens. Its link, QR and orders work.</span>}
            </KV>
          </div>
          {can("shop.update") && <div className="card" style={{ padding: "14px", marginTop: "14px" }}>
            <p style={{ fontWeight: "600", marginBottom: 8 }}>Pin and reach</p>
            <PinEditor
              who="team"
              pin={shop.geo}
              reach={shop.reachKm}
              address={addressLine(shop.address, shop.city)}
              onPin={(geo) => {
                const r = client.mutate("shop.update", { shopId: shop.id, patch: { geo } });
                if (!r.ok) return toast(r.error, { tone: "bad" });
                toast("Pin saved and marked as checked", { tone: "ok" });
              }}
              onReach={(reachKm) => {
                const r = client.mutate("shop.update", { shopId: shop.id, patch: { reachKm } });
                if (!r.ok) toast(r.error, { tone: "bad" });
              }}
            />
            {shop.geo && shop.geoAnchor && pin.result.tone === "wait" && (
              <button
                type="button"
                className="btn out sm"
                style={{ marginTop: 10 }}
                onClick={() => {
                  const geo = shop.geo!;
                  const r = client.mutate("shop.update", { shopId: shop.id, patch: { geo } });
                  if (!r.ok) return toast(r.error, { tone: "bad" });
                  toast("Pin move checked", { tone: "ok" });
                }}
              >
                The new pin is right
              </button>
            )}
          </div>}
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Notes and history</p>
          <div style={{ marginTop: "6px" }}>
            <AnimatePresence initial={false}>
              {history.map((h, i) => (
                <Arrive key={h.id} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < history.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    {h.text}
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>{h.by}, {dm(h.at)}</span>
                  </span>
                </Arrive>
              ))}
            </AnimatePresence>
          </div>
          {can("note.add") && (
            <>
              <label className="lbl" style={{ marginTop: "14px" }}>
                Add a note
                <Inp value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={enterSends(saveNote)} placeholder="Visible to the team only" multiline style={{ height: "64px", alignItems: "flex-start" }} />
              </label>
              <p className="hint" style={{ marginTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                Enter saves, Shift+Enter starts a new line
                <button type="button" className="btn out sm" disabled={!note.trim()} onClick={saveNote}>Save note</button>
              </p>
            </>
          )}
        </section>
      </div>
      <Confirm
        open={confirm === "suspend"}
        onClose={() => setConfirm(null)}
        title={`Suspend ${shop.name}?`}
        body={<>New orders stop at once and customers can&apos;t order. The owner sees your reason on their counter and gets it by push, WhatsApp and email.</>}
        confirm="Suspend shop"
        reason={{ label: "Reason", placeholder: "For example: FSSAI registration expired" }}
        onConfirm={suspend}
      />
      <Confirm open={confirm === "lift"} onClose={() => setConfirm(null)} title={`Lift the suspension on ${shop.name}?`} body="The owner is told and can open the shop again from their counter." confirm="Lift suspension" tone="signal" onConfirm={lift} />
    </>
  );
}

/** A06: finds the shop by its link name or id. */
export function ShopDetail({ slug }: { slug: string }) {
  const rows = useDirectory();
  const ready = useReady();
  const row = rows.find((r) => r.shop.slug === slug || r.shop.id === slug) ?? null;
  if (!ready) return <p className="muted" style={{ padding: "12px 0" }}>Loading the shop…</p>;
  if (!row)
    return (
      <div style={{ padding: "12px 0" }}>
        <h1 className="d" style={{ fontSize: 32 }}>Shop not found</h1>
        <p className="muted" style={{ marginTop: 8 }}>No shop uses the link &quot;{slug}&quot;. It may have been renamed.</p>
        <Link className="btn out sm" style={{ marginTop: 14 }} href="/admin/shops" transitionTypes={["nav-back"]}>Back to shops</Link>
      </div>
    );
  return <ShopFor key={row.shop.id} row={row} />;
}


const CHANGE_LABEL: Record<string, string> = { name: "Shop name", local: "Name in its language", legalName: "Legal name", address: "Address", area: "Area", city: "City", phone: "Phone", upi: "UPI ID", gstin: "GSTIN", fssai: "FSSAI" };

/**
 * New details an approved shop asked for: the team checks them against the documents and approves or
 * declines. A new name comes with its name in the shop's language, written from it; the team fixes
 * that spelling here before approving, because owners can't type it.
 */
function ChangeWaiting({ shopId }: { shopId: string }) {
  const can = useCan();
  const client = useClient();
  const shop = useSnapshot().world.shops[shopId];
  const [note, setNote] = useState("");
  const [spelling, setSpelling] = useState<{ at: number; text: string } | null>(null);
  const change = shop?.pendingChange;
  if (!shop || !change || change.declined) return null;
  const asked = typeof change.patch.local === "string" ? change.patch.local : null;
  const spelt = spelling?.at === change.at ? spelling.text.trim() : "";
  const decide = (decision: "APPROVED" | "REJECTED") => {
    const fixed = decision === "APPROVED" && asked !== null && spelt && spelt !== asked ? { local: spelt } : {};
    const res = client.mutate("shop.change", { shopId, decision, at: change.at, ...(decision === "REJECTED" ? { note: note.trim() } : {}), ...fixed });
    if (!res.ok) return void toast(res.error, { tone: "bad" });
    toast(decision === "APPROVED" ? `${shop.name}'s new details are live` : `${shop.name} was told why`, { tone: "ok" });
    setNote("");
    setSpelling(null);
  };
  return (
    <section className="panel" aria-label="Change waiting" style={{ padding: "14px 16px", marginTop: "14px", display: "grid", gap: "8px" }}>
      <p style={{ fontWeight: 600 }}>Asked to change {dm(change.at)}</p>
      <table className="tbl">
        <thead>
          <tr><th>Detail</th><th>Now</th><th>Asked for</th></tr>
        </thead>
        <tbody>
          {Object.entries(change.patch).map(([k, v]) => (
            <tr key={k}>
              <td>{CHANGE_LABEL[k] ?? k}</td>
              <td className="muted">{String((shop as unknown as Record<string, unknown>)[k] ?? "")}</td>
              <td><b>{String(v)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      {can("shop.change") ? (
        <>
          {asked !== null && (
            <label className="lbl">
              Name in its language, as it goes live
              <Inp value={spelling?.at === change.at ? spelling.text : asked} onChange={(e) => setSpelling({ at: change.at, text: e.target.value })} aria-label="Name in its language, as it goes live" />
              <span className="hint">Written from the new name; fix the spelling to match the signboard before approving</span>
            </label>
          )}
          <Inp value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it can't go live (needed to decline)" aria-label="Reason for declining" />
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn signal sm" onClick={() => decide("APPROVED")}>Approve the new details</button>
            <button type="button" className="btn out sm" disabled={!note.trim()} onClick={() => decide("REJECTED")}>Decline</button>
          </div>
        </>
      ) : (
        <p className="hint">Someone whose role approves shops checks these</p>
      )}
    </section>
  );
}

/** What VyapaarMate can tell from the number alone; the team still compares it with the government's search. */
function NumberCheck({ problem }: { problem: string | null }) {
  if (!problem) return <span className="chip ok">Number checks out</span>;
  return (
    <>
      <span className="chip bad">Does not check out</span>
      <br />
      <span style={{ fontSize: "13px", color: "#c21f1f" }}>{problem}</span>
    </>
  );
}

/** The government searches need a captcha, so the team pastes the number there by hand. */
function PortalLink({ value, href, label, hint }: { value: string; href: string; label: string; hint: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{ fontSize: "14px", fontWeight: 600 }}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => toast(hint, { tone: "info", ms: 5000 }),
          () => undefined
        );
      }}
    >
      {label}
    </a>
  );
}
