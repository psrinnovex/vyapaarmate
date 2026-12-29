"use client";

import { useEffect, useState, type ReactNode } from "react";
import { langName, isLang } from "@/features/i18n/langs";
import type { PreKind } from "@/features/launch";
import { phone as fmtPhone, time } from "@/features/sync/format";
import { waLink } from "@/features/whatsapp";
import type { PreList, PreRow, WaitingArea } from "@/server/preregister";
import { Icon, Inp, Pager, Sheet, toast } from "@/ui/vm";
import { PageLink, useCan } from "./can";
import { Chip, Confirm, dm, Num, Row, Rows } from "./kit";
import { adminCall, useAdminGet } from "./team-live";

const PATH = "/api/v2/admin/pre-registrations";
/** Where people came from, as the links and the QR codes say (?from=). */
const SOURCES: Record<string, string> = { poster: "Poster", share: "Shared link", site: "Website QR", app: "Phone app", area: "Shop finder", join: "Registering a shop", whatsapp: "WhatsApp picture", instagram: "Instagram picture" };
const from = (row: PreRow) => (row.source ? (SOURCES[row.source] ?? row.source) : "Website");
const hello = (row: PreRow) => `Namaste ${row.name.split(" ")[0]}, this is VyapaarMate. You pre-registered ${row.shopName ?? "with us"} (${row.id}).`;

export function PreRegistrationsBoard() {
  const can = useCan();
  const [kind, setKind] = useState<PreKind | "all">("all");
  const [todo, setTodo] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [find, setFind] = useState("");
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PreRow | null>(null);

  // The search runs on the server, a moment after the typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFind(typed.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const filter = new URLSearchParams({ ...(kind === "all" ? {} : { kind }), ...(todo ? { todo: "1" } : {}), ...(area ? { area } : {}), ...(find ? { find } : {}) });
  const { data, error, reload } = useAdminGet<PreList>(`${PATH}?${new URLSearchParams([...filter, ["page", String(page)]])}`, 20_000);
  const totals = data?.totals;
  const total = data?.total ?? 0;
  const pages = data ? Math.max(1, Math.ceil(total / data.size)) : 1;
  const row = data?.rows.find((r) => r.id === picked) ?? null;
  const choose = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };

  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast(done, { tone: "ok" });
      reload();
      return true;
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
      return false;
    }
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: 32, flex: 1 }}>Pre-registrations</h1>
        <Inp value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name, shop, phone or place" type="search" aria-label="Name, shop, phone or place" title="Search (/)" style={{ width: 280, maxWidth: "100%", gap: 8, background: "#f2f4f0", borderColor: "#f2f4f0" }} pre={<Icon name="search" size={18} />} />
        {can("prereg.export") && (
          <a className="btn out sm" href={`${PATH}?${new URLSearchParams([...filter, ["format", "csv"]])}`} download>
            <Icon name="download" size={18} />
            Download
          </a>
        )}
      </div>
      <div className="adm-tiles" style={{ marginTop: 16 }}>
        <Tile name="Shops" value={totals?.shops} />
        <Tile name="Customers" value={totals?.customers} />
        <Tile name="Today" value={totals?.today} />
        <Tile name="From the poster" value={totals?.poster} />
        <Tile name="Not contacted yet" value={totals?.todo} />
      </div>
      <div role="toolbar" aria-label="Filter pre-registrations" style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
        {(["all", "shop", "customer"] as const).map((k) => (
          <Chip key={k} on={kind === k} onClick={() => choose(setKind)(k)}>
            {{ all: "Everyone", shop: "Shops", customer: "Customers" }[k]}
          </Chip>
        ))}
        <Chip on={todo} onClick={() => choose(setTodo)(!todo)}>Not contacted yet</Chip>
      </div>
      {data && data.areas.length > 0 && <Waiting areas={data.areas} area={area} choose={choose(setArea)} />}
      {error && <p className="field-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div style={{ overflowX: "auto", marginTop: 12 }}>
        <table className="tbl" style={{ minWidth: 880 }}>
          <thead><tr><th>Who</th><th>Mobile</th><th>Place</th><th>Came from</th><th>When</th><th>Status</th></tr></thead>
          <tbody>
            <Rows ready={!!data}>
              {(data?.rows ?? []).map((r, i) => (
                <Row key={r.id} sig={`${r.contactedAt}|${r.letIn}`} index={i} onClick={() => setPicked(r.id)} style={{ cursor: "pointer" }}>
                  <td>
                    <button type="button" className="set-copy" style={{ textAlign: "left" }} onClick={() => setPicked(r.id)}>{r.shopName ?? r.name}</button>
                    <br />
                    <span className="muted" style={{ fontSize: 13 }}>{r.kind === "shop" ? `${r.shopKind}, ${r.name}` : "Customer"}</span>
                  </td>
                  <td className="num">{fmtPhone(r.phone)}</td>
                  <td>{r.town}<br /><span className="muted num" style={{ fontSize: 13 }}>{r.pin}</span>{r.soon && <span className="muted" style={{ fontSize: 13 }}> Not open yet</span>}</td>
                  <td>{from(r)}</td>
                  <td>{dm(r.at)}, {time(r.at)}</td>
                  <td><span className={`chip ${r.letIn ? "new" : r.contactedAt ? "ok" : ""}`}>{r.letIn ? "Let in" : r.contactedAt ? "Contacted" : "Waiting"}</span></td>
                </Row>
              ))}
            </Rows>
            {data && !data.rows.length && <tr><td colSpan={6} className="muted">{find || todo || area || kind !== "all" ? "Nobody matches. Clear the search or a filter." : "Nobody has pre-registered yet"}</td></tr>}
          </tbody>
        </table>
        <Pager paged={{ rows: data?.rows ?? [], page, pages, total, from: total ? page * (data?.size ?? 1) + 1 : 0, to: page * (data?.size ?? 1) + (data?.rows.length ?? 0), setPage }} label="people" />
      </div>

      <Sheet open={!!row} onClose={() => setPicked(null)} label="Pre-registration" dialog>
        {row && <Details row={row} data={data!} run={run} remove={() => setRemoving(row)} />}
      </Sheet>
      <Confirm
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Take them off the list"
        body={`${removing?.shopName ?? removing?.name ?? ""} is erased for good. Do this when the person asks`}
        confirm="Erase"
        onConfirm={() => {
          const id = removing!.id;
          setRemoving(null);
          setPicked(null);
          void run(() => adminCall(`${PATH}/${id}`, "DELETE"), "Erased");
        }}
      />
    </>
  );
}

/** Where people outside the open areas wait, most shops first: where to open next. */
function Waiting({ areas, area, choose }: { areas: WaitingArea[]; area: string | null; choose: (pin: string | null) => void }) {
  const can = useCan();
  return (
    <section style={{ marginTop: 24 }} aria-labelledby="waiting-title">
      <h2 id="waiting-title" className="d" style={{ fontSize: 22 }}>Waiting where we aren&apos;t open</h2>
      <ul className="adm-waiting">
        {areas.map((one) => (
          <li key={one.pin} data-on={area === one.pin || undefined}>
            <button type="button" className="shop-plain" aria-pressed={area === one.pin} onClick={() => choose(area === one.pin ? null : one.pin)}>
              <b>{one.area}</b>
              <span className="muted">{[one.city, one.pin].filter(Boolean).join(" ")}</span>
              <span>
                {one.shops} {one.shops === 1 ? "shop" : "shops"}, {one.customers} {one.customers === 1 ? "customer" : "customers"}
              </span>
            </button>
            {can("platform.launch") && <PageLink href={`/admin/settings?${new URLSearchParams({ "open-area": [one.area, one.city].filter(Boolean).join(", "), pin: one.pin })}`}>Open here</PageLink>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tile({ name, value }: { name: string; value: number | undefined }) {
  return (
    <div className="panel" style={{ padding: "12px 16px" }}>
      <p className="muted" style={{ fontSize: 14 }}>{name}</p>
      <p style={{ fontSize: 28, fontWeight: 600 }}><Num value={value ?? null} /></p>
    </div>
  );
}

function Details({ row, data, run, remove }: { row: PreRow; data: PreList; run: (work: () => Promise<unknown>, done: string) => Promise<boolean>; remove: () => void }) {
  const can = useCan();
  const facts: [string, ReactNode][] = [
    ["Reference", row.id],
    ["Mobile", <a key="tel" href={`tel:+91${row.phone}`}>{fmtPhone(row.phone)}</a>],
    ["Email", row.email ? <a key="mail" href={`mailto:${row.email}`}>{row.email}</a> : "Not given"],
    ...(row.kind === "shop" ? ([["Owner or contact", row.name], ["Kind of business", row.shopKind]] as [string, ReactNode][]) : []),
    ["Place", `${row.town}, ${row.pin}`],
    ["Open there", row.soon ? "Not yet" : "Yes"],
    ["Language", isLang(row.lang) ? langName(row.lang) : row.lang],
    ["Came from", from(row)],
    ["Pre-registered", `${dm(row.at)}, ${time(row.at)}`],
    ["Contacted", row.contactedAt ? `${dm(row.contactedAt)} by ${row.contactedBy}` : "Not yet"]
  ];
  // Whoever signs in by email needs the email on the list too, so both go on it.
  const letIn = async () => {
    for (const who of [row.phone, row.email]) if (who) await adminCall("/api/v2/admin/settings", "POST", { part: "guest", value: { who, name: row.shopName ?? row.name } });
  };
  return (
    <>
      <p className="d" style={{ fontSize: 26 }}>{row.shopName ?? row.name}</p>
      <dl style={{ margin: "12px 0 0", fontSize: 15 }}>
        {facts.map(([k, v]) => (
          <div key={k} className="set-fact">
            <dt className="muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
        <a className="btn signal" href={waLink(row.phone, hello(row)) ?? undefined} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
        {can("prereg.contacted") && (
          <button type="button" className="btn out" onClick={() => void run(() => adminCall(`${PATH}/${row.id}`, "PATCH", { contacted: !row.contactedAt }), row.contactedAt ? "Marked as not contacted" : "Marked as contacted")}>
            {row.contactedAt ? "Mark as not contacted" : "Mark as contacted"}
          </button>
        )}
        {can("platform.launch") && !data.open && !row.letIn && <button type="button" className="btn out" onClick={() => void run(letIn, `${row.shopName ?? row.name} can sign in now`)}>Let them in now</button>}
        {can("prereg.remove") && <button type="button" className="btn ghost" onClick={remove}>Take off the list</button>}
      </div>
      {can("platform.launch") && !data.open && (
        <p className="hint" style={{ marginTop: 12 }}>
          {row.letIn ? "They sign in at vyapaarmate.com/invited or in the apps. " : ""}
          {!data.phoneCodes && !row.email ? "Sign-in codes go by email until WhatsApp is connected, so ask for their email and add it too. " : ""}
          <PageLink href="/admin/settings">Everyone let in is in Settings</PageLink>
        </p>
      )}
    </>
  );
}
