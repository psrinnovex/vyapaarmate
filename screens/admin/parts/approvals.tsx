"use client";

import Link, { useRouter } from "@/ui/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Inp, Pager, Sheet, toast, usePaged, useShortcuts } from "@/ui/vm";
import { usePlatform } from "@/features/platform-live";
import { useClient, useNow, useSnapshot } from "@/features/sync/react";
import { ago } from "@/features/sync/format";
import type { Shop } from "@/features/sync/model";
import { KIND_LABEL } from "./data";
import { PageLink, useCan } from "./can";
import { Chip, ChoiceSheet, Num, Row, Rows, useRowNav, waited } from "./kit";
import { checksFor, missing, outsideCities, useDirectory, useReady } from "./live";
import { useAuditLog } from "./team-live";
import { api } from "@/features/sync/account";
import { documentUrl } from "@/features/media/upload";
import { PinEditor } from "@/screens/console/parts/shop-pin";
import { SeeOnMap } from "@/ui/map";
import { addressLine } from "@/features/geo";

const DOC_NAMES: Record<string, string> = { pan: "PAN card", bank: "Bank proof", fssai: "FSSAI certificate", gst: "GST certificate", clinic: "Clinic registration", renewal: "Renewed certificate" };
/** The uploaded document each check row opens. */
const CHECK_DOC: Record<string, string> = { PAN: "pan", "Bank proof": "bank", GST: "gst", FSSAI: "fssai" };

/** The documents the business uploaded (private), opened through five-minute links. */
function useShopDocuments(shopId: string) {
  const [docs, setDocs] = useState<{ id: string; label: string | null; pdf: boolean }[] | null>(null);
  useEffect(() => {
    let live = true;
    api<{ documents: { id: string; label: string | null; pdf: boolean }[] }>(`/api/v2/shops/${shopId}/documents`)
      .then((data) => live && setDocs(data.documents))
      .catch(() => live && setDocs([]));
    return () => {
      live = false;
    };
  }, [shopId]);
  return docs;
}

/** The other businesses this business's owner runs or has sent, each checked on its own. */
function useSameOwner(shopId: string) {
  const [others, setOthers] = useState<{ id: string; name: string; area: string; city: string; status: string }[]>([]);
  useEffect(() => {
    let live = true;
    api<{ businesses: { id: string; name: string; area: string; city: string; status: string }[] }>(`/api/v2/shops/${shopId}/same-owner`)
      .then((data) => live && setOthers(data.businesses))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [shopId]);
  return others;
}

const STATUS_CHIP: Record<string, { text: string; tone: string }> = { APPROVED: { text: "Approved", tone: "ok" }, PENDING: { text: "Waiting", tone: "new" }, REJECTED: { text: "Sent back", tone: "bad" } };

const SHORT: Record<string, string> = { FSSAI: "FSSAI number", Doctors: "Doctors' registrations", Menu: "Menu items", Owner: "Owner's phone", "UPI ID": "UPI ID", "Shop pin": "Shop pin" };

export function ApprovalsBoard() {
  const router = useRouter();
  const world = useSnapshot().world;
  const week = useAuditLog(7).entries;
  const dir = useDirectory();
  const ready = useReady();
  const now = useNow(30_000);
  const [q, setQ] = useState("");
  const [newest, setNewest] = useState(false);
  const [city, setCity] = useState("all");
  const [kind, setKind] = useState("all");
  const [clinics, setClinics] = useState(false);
  const [pick, setPick] = useState<"city" | "kind" | null>(null);

  const queue = useMemo(() => {
    const items = Object.values(world.items);
    return dir
      .filter((r) => r.shop.status === "PENDING" || r.shop.status === "REJECTED")
      .map((r) => {
        const checks = checksFor(r.shop, items.filter((i) => i.shopId === r.shop.id));
        return { shop: r.shop, missing: missing(checks) };
      });
  }, [dir, world.items]);

  const cities = [...new Set(queue.map((r) => r.shop.city))].sort();
  const kinds = [...new Set(queue.map((r) => r.shop.kind))].sort();
  const needle = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const rows = queue
    .filter((r) => city === "all" || r.shop.city === city)
    .filter((r) => kind === "all" || r.shop.kind === kind)
    .filter((r) => !clinics || r.shop.kind === "clinic")
    .filter((r) => !needle || [r.shop.name, r.shop.owner, r.shop.city, r.shop.area].some((t) => t.toLowerCase().includes(needle)) || (digits.length >= 3 && r.shop.phone.includes(digits)))
    .sort((a, b) => (newest ? b.shop.createdAt - a.shop.createdAt : a.shop.createdAt - b.shop.createdAt));

  const paged = usePaged(rows, 25, `${city}|${kind}|${clinics}|${needle}|${newest}`);
  const view = paged.rows;
  const open = (i: number) => view[i] && router.push(`/admin/approvals/${view[i].shop.id}`, { transitionTypes: ["nav-forward"] });
  const [active, setActive] = useRowNav(view.length, open, !pick);

  const waiting = queue.filter((r) => r.shop.status === "PENDING");
  const oldest = waiting.reduce<Shop | null>((o, r) => (!o || r.shop.createdAt < o.createdAt ? r.shop : o), null);
  // From the server's audit log: each approval a teammate made in the last 7 days, one per business.
  const approvedWeek = week ? new Set(week.filter((a) => a.kind === "approval" && a.did.endsWith("approved and listed")).map((a) => a.shopId ?? a.on)).size : null;

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Approvals
        </h1>
        <Inp
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Shop, owner or phone"
          type="search"
          aria-label="Shop, owner or phone"
          title="Search (/)"
          style={{ width: "280px", maxWidth: "100%", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
          pre={<Icon name="search" size={18} />}
        />
      </div>
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        <div className="panel" style={{ padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>Waiting</p>
          <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={ready ? waiting.length : null} /></p>
        </div>
        <div className="panel" style={{ padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>Oldest</p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>{!ready || !now ? "—" : oldest ? waited(now - oldest.createdAt) : "None"}</p>
        </div>
        <div className="panel" style={{ padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>Sent back, waiting on shop</p>
          <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={ready ? queue.length - waiting.length : null} /></p>
        </div>
        <div className="panel" style={{ padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>Approved this week</p>
          <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={approvedWeek} /></p>
        </div>
      </div>
      <div role="toolbar" aria-label="Sort and filter" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        <Chip on onClick={() => setNewest((v) => !v)} label={newest ? "Newest first. Switch to oldest first" : "Oldest first. Switch to newest first"}>
          {newest ? "Newest first" : "Oldest first"}
        </Chip>
        <Chip on={city !== "all"} onClick={() => setPick("city")}>{city === "all" ? "All cities" : city}</Chip>
        <Chip on={kind !== "all"} onClick={() => setPick("kind")}>{kind === "all" ? "All kinds" : KIND_LABEL[kind as Shop["kind"]]}</Chip>
        <Chip on={clinics} onClick={() => setClinics((v) => !v)}>Clinics need a doctor check</Chip>
      </div>
      {(() => {
        const asked = Object.values(world.shops).filter((x) => x.pendingChange && !x.pendingChange.declined);
        return asked.length ? (
          <section className="panel" aria-label="Detail changes to check" style={{ padding: "12px 16px", marginTop: "14px" }}>
            <p style={{ fontWeight: 600 }}>Approved shops asking to change their details: {asked.length}</p>
            <p style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "6px" }}>
              {asked.map((x) => (
                <Link key={x.id} className="chip wait" href={`/admin/shops/${x.slug}`} transitionTypes={["nav-forward"]}>
                  {x.name}
                </Link>
              ))}
            </p>
          </section>
        ) : null;
      })()}
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead>
            <tr><th>Shop</th><th>Waiting</th><th>What&apos;s missing</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            <Rows ready={ready}>
              {view.map((r, i) => {
                const status = r.shop.status === "REJECTED" ? { text: "Sent back", tone: "bad" } : r.missing.length ? { text: `Missing ${r.missing.length}`, tone: "wait" } : { text: "Ready", tone: "ok" };
                const what = r.shop.status === "REJECTED" ? r.shop.reviewNote || "Changes asked" : r.missing.length ? r.missing.map((m) => SHORT[m.name] ?? m.name).join(", ") : "Nothing";
                return (
                  <Row key={r.shop.id} sig={`${r.shop.status}|${what}`} active={i === active} index={i} onClick={() => setActive(i)}>
                    <td><b>{r.shop.name}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{KIND_LABEL[r.shop.kind]}, {r.shop.area}, {r.shop.city}</span></td>
                    <td>{now ? waited(now - r.shop.createdAt) : ""}</td>
                    <td style={{ maxWidth: 320 }}>{what}</td>
                    <td><span className={`chip ${status.tone}`}>{status.text}</span></td>
                    <td><Link className="btn out sm" href={`/admin/approvals/${r.shop.id}`} transitionTypes={["nav-forward"]}>Review</Link></td>
                  </Row>
                );
              })}
            </Rows>
            {ready && !rows.length && (
              <tr><td colSpan={5} className="muted">{queue.length ? "No shop matches these filters." : "Nobody is waiting. New shops appear here the moment they ask to join."}</td></tr>
            )}
          </tbody>
        </table>
        <Pager paged={paged} label="shops waiting" />
      </div>
      <ChoiceSheet open={pick === "city"} onClose={() => setPick(null)} title="City" value={city} onPick={setCity} options={[{ value: "all", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]} />
      <ChoiceSheet open={pick === "kind"} onClose={() => setPick(null)} title="Kind of shop" value={kind} onPick={setKind} options={[{ value: "all", label: "All kinds" }, ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
    </>
  );
}

function ReviewFor({ shop }: { shop: Shop }) {
  const canPin = useCan()("shop.update");
  const router = useRouter();
  const client = useClient();
  const world = useSnapshot().world;
  const now = useNow(30_000);
  const items = useMemo(() => Object.values(world.items).filter((i) => i.shopId === shop.id), [world.items, shop.id]);
  const checks = checksFor(shop, items);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const realDocs = useShopDocuments(shop.id);
  const sameOwner = useSameOwner(shop.id);
  const [viewer, setViewer] = useState<{ title: string; url: string; pdf: boolean } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [seeing, setSeeing] = useState(false);
  const openReal = async (d: { id: string; pdf: boolean }, title: string) => {
    // A PDF opens in a new tab. The tab is opened now, inside the tap, because phones block a tab
    // opened after waiting for the link; it is pointed at the document once the link arrives.
    const tab = d.pdf ? window.open("", "_blank") : null;
    if (tab) tab.opener = null;
    setOpening(d.id);
    try {
      // The server writes this view in the audit log when it makes the link.
      const link = await documentUrl(d.id);
      if (link.pdf && tab) tab.location.href = link.url;
      else if (link.pdf) window.location.assign(link.url);
      else {
        tab?.close();
        setViewer({ title, url: link.url, pdf: false });
      }
    } catch (error) {
      tab?.close();
      toast((error as Error).message, { tone: "bad" });
    } finally {
      setOpening(null);
    }
  };
  const noteRef = useRef<HTMLTextAreaElement>(null);
  // The server gives Founding 100 places on registering, to shops in the launch regions while places last.
  const founding = shop.founding === true;
  const decided = shop.status === "APPROVED";
  // The page follows the open cities as the team changes them; the server refuses the approval too.
  usePlatform();
  const outside = !decided && outsideCities(shop);

  const decide = (decision: "APPROVED" | "REJECTED") => {
    if (busy || decided || (decision === "APPROVED" && outside)) return;
    if (decision === "REJECTED" && !note.trim()) {
      setError("Write what the shop needs to fix. They see this note.");
      noteRef.current?.focus();
      return;
    }
    const res = client.mutate("shop.review", { shopId: shop.id, decision, note: decision === "REJECTED" ? note.trim() : "" });
    if (!res.ok) {
      toast(res.error, { tone: "bad" });
      return;
    }
    setBusy(true);
    if (decision === "APPROVED") toast(`${shop.name} approved and listed`, { tone: "ok" });
    else toast(`${shop.name} sent back, and the owner sees your note on their joining screen`, { tone: "info" });
    router.push("/admin/approvals", { transitionTypes: ["nav-back"] });
  };

  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });
  useShortcuts(useMemo(() => ({ a: () => decideRef.current("APPROVED") }), []), !viewer && !seeing);
  const chip = shop.status === "PENDING" ? { text: "Waiting for review", tone: "new" } : shop.status === "REJECTED" ? { text: "Sent back", tone: "bad" } : shop.status === "CLOSED" ? { text: "Closed by its owner", tone: "bad" } : { text: "Approved", tone: "ok" };
  const address = addressLine(shop.address, shop.city);
  const openButton = (d: { id: string; pdf: boolean }, title: string) => (
    <button type="button" className="tbtn" aria-busy={opening === d.id} aria-label={`Open ${title}`} onClick={() => void openReal(d, title)}>
      {opening === d.id ? "Opening" : d.pdf ? "Open PDF" : "Open"}
    </button>
  );
  const realDoc = (label: string) => (realDocs ?? []).find((d) => d.label === label);
  // Each check, with what the team does about it: open the document it rests on, or view the pin.
  // Joining asks every business for a bank proof, so its row sits with the owner's payment details.
  const rows = [
    ...checks.slice(0, 2),
    { name: "Bank proof", gave: "Cancelled cheque or a statement page", result: { text: "Open to check", tone: "ok" } },
    ...checks.slice(2)
  ].map((c) => {
    const gave = c.gave;
    let result: { text: string; tone: string } | null = c.result;
    let action: React.ReactNode = null;
    const label = CHECK_DOC[c.name];
    if (label && c.result.text !== "Nothing to check") {
      const d = realDoc(label);
      if (realDocs === null) result = c.result.tone === "ok" ? { text: "Loading", tone: "" } : c.result;
      else if (d) {
        action = openButton(d, DOC_NAMES[label]);
        // An uploaded document is checked by opening it: its row shows the button, not a verdict.
        if (c.result.tone === "ok") result = null;
      } else result = { text: "Not uploaded", tone: "bad" };
    }
    if (c.name === "Shop pin" && shop.geo) {
      action = (
        <button type="button" className="tbtn" onClick={() => setSeeing(true)}>
          View on map
        </button>
      );
      // "Check it on the map" is what the button does, so the button stands in its place.
      if (!shop.geoAnchor && !outside) result = null;
    }
    return { name: c.name, gave, result, action };
  });
  // Documents no row asks for (a renewal, an unlabelled upload) still open from a row of their own.
  const used = new Set(Object.values(CHECK_DOC));
  for (const d of realDocs ?? []) {
    if (d.label && used.has(d.label)) continue;
    const title = DOC_NAMES[d.label ?? ""] ?? "Document";
    rows.push({ name: title, gave: "Uploaded by the shop", result: null, action: openButton(d, title) });
  }
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center" }} href="/admin" transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <div className="board">
          {shop.local && <span className="loc" style={{ fontSize: "16px" }}>{shop.local}</span>}
          <span className="en" style={{ fontSize: "16px" }}>{shop.name}</span>
        </div>
        <p style={{ flex: "1 1 240px", fontSize: "14px" }} className="muted">
          {KIND_LABEL[shop.kind]}, {shop.area}, {shop.city}. Sent {now ? ago(shop.createdAt, now) : "recently"}.{founding ? " Founding 100 applicant." : ""}
        </p>
        <span className={`chip ${chip.tone}`}>{chip.text}</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "18px" }}>
        <section style={{ flex: "999 1 480px", minWidth: "0" }} aria-label="Checks">
          <div className="checks" role="list">
            {rows.map((c) => (
              <div key={c.name} role="listitem">
                <b className="k">{c.name}</b>
                <span className="v">{c.gave}</span>
                <span className="r">
                  {c.result && <span className={`chip ${c.result.tone}`}>{c.result.text}</span>}
                  {c.action}
                </span>
              </div>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 8 }}>
            Documents open in a viewer or a new tab, and every view is written to the audit log
          </p>
        </section>
        <aside style={{ flex: "1 1 300px", display: "grid", gap: "12px", alignContent: "start" }}>
          {canPin && <div className="card" style={{ padding: "14px" }}>
            <p style={{ fontWeight: "600", marginBottom: 8 }}>Shop pin</p>
            <PinEditor
              who="team"
              pin={shop.geo}
              reach={shop.reachKm}
              address={address}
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
            <p className="hint" style={{ marginTop: 8 }}>View it on the map and compare the street with the address before approving</p>
          </div>}
          {sameOwner.length > 0 && (
            <div className="card" style={{ padding: "14px" }}>
              <p style={{ fontWeight: "600" }}>Same owner also runs</p>
              <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 8 }}>
                {sameOwner.map((b) => {
                  const chip = STATUS_CHIP[b.status] ?? STATUS_CHIP.PENDING;
                  return (
                    <li key={b.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px" }}>
                      <Link href={`/admin/shops/${world.shops[b.id]?.slug ?? b.id}`} transitionTypes={["nav-forward"]} style={{ flex: "1 1 160px", minWidth: 0, fontWeight: 600, overflowWrap: "anywhere" }}>
                        {b.name}
                        <span className="muted" style={{ display: "block", fontWeight: 400, fontSize: 13 }}>{[b.area, b.city].filter(Boolean).join(", ")}</span>
                      </Link>
                      <span className={`chip ${chip.tone}`}>{chip.text}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="hint" style={{ marginTop: 8 }}>Each business is checked on its own, with its own documents</p>
            </div>
          )}
          <label className="lbl">
            Note to the shop (needed to send back)
            <Inp
              ref={noteRef as React.Ref<HTMLInputElement>}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (error) setError("");
              }}
              invalid={!!error}
              multiline
              style={{ height: "auto", minHeight: "72px", alignItems: "flex-start", padding: "10px 12px", fontSize: "14px" }}
            />
            {error && <p className="field-error" role="alert">{error}</p>}
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <button type="button" className="btn out" disabled={decided || busy} onClick={() => decide("REJECTED")}>Send back</button>
            <button type="button" className={`btn signal${busy ? " busy" : ""}`} disabled={decided || outside} title="Approve (A)" onClick={() => decide("APPROVED")}>Approve</button>
          </div>
          <p className="hint">
            {decided ? (
              <>Approved and listed. To stop orders, suspend it from <Link href={`/admin/shops/${shop.slug}`} transitionTypes={["nav-forward"]}>the shop&apos;s page</Link>.</>
            ) : outside ? (
              <>VyapaarMate isn&apos;t open where this shop is. <PageLink href="/admin/settings#cities">Open its city in Settings</PageLink> first, or send it back.</>
            ) : founding ? (
              "Approving lists the shop, whose Founding 100 free months began the day it registered"
            ) : (
              "Approving lists the shop on the directory at once"
            )}
          </p>
        </aside>
      </div>
      <SeeOnMap open={seeing} onClose={() => setSeeing(false)} pin={shop.geo} title={`${shop.name} pin`} address={address} />
      <Sheet open={!!viewer} onClose={() => setViewer(null)} label={viewer?.title ?? "Document"} dialog>
        {viewer && (
          <>
            <p className="d" style={{ fontSize: 24 }}>{viewer.title}</p>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>{shop.name}. This link works for five minutes and the view is in the audit log.</p>
            <img src={viewer.url} alt={`${viewer.title} of ${shop.name}`} style={{ display: "block", width: "100%", marginTop: 14, borderRadius: 10, background: "#f2f4f0" }} />
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 16 }} onClick={() => setViewer(null)}>Close</button>
          </>
        )}
      </Sheet>
    </>
  );
}

/** A04: the business named in the address. */
export function ReviewBoard({ id }: { id: string }) {
  const world = useSnapshot().world;
  const ready = useReady();
  const shop = world.shops[id] ?? Object.values(world.shops).find((s) => s.slug === id) ?? null;
  if (!ready) return <p className="muted" style={{ padding: "12px 0" }}>Loading the application…</p>;
  if (!shop)
    return (
      <div style={{ padding: "12px 0" }}>
        <h1 className="d" style={{ fontSize: 32 }}>No such application</h1>
        <p className="muted" style={{ marginTop: 8 }}>It may have been withdrawn, or the link is wrong</p>
        <Link className="btn out sm" style={{ marginTop: 14 }} href="/admin/approvals" transitionTypes={["nav-back"]}>Back to approvals</Link>
      </div>
    );
  return <ReviewFor key={shop.id} shop={shop} />;
}
