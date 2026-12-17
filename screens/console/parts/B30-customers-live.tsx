"use client";

import Link from "@/ui/link";
import { useMemo, useRef, useState } from "react";
import { Icon, Inp, Pager, toast, usePaged } from "@/ui/vm";
import { date, inr, phone } from "@/features/sync/format";
import { istDay, istHour, type Customer, type World } from "@/features/sync/model";
import { Count, OwnerSync, downloadCsv, firstName, intoList, ordersOf, slug, useMutate, useRowNav, useShopData, useSlash } from "./shop-ops";

export function CustomersLive() {
  return (
    <OwnerSync>
      <Customers />
    </OwnerSync>
  );
}

const DAY = 86_400_000;
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

export function lastVisit(at: number, now: number) {
  if (istDay(at) === istDay(now)) return "Today";
  if (istDay(at) === istDay(now - DAY)) return "Yesterday";
  return shortDay.format(at);
}

export function consentWords(c: Customer) {
  return c.updates && c.offers ? "Updates, offers" : c.updates ? "Updates only" : c.offers ? "Offers only" : "None";
}

export function habits(world: World, c: Customer) {
  const orders = ordersOf(world, c.id).filter((o) => o.status !== "CANCELLED");
  const counts = new Map<string, number>();
  for (const o of orders) for (const l of o.lines) counts.set(l.name, (counts.get(l.name) ?? 0) + l.qty);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const hours = orders.map((o) => istHour(o.createdAt));
  const hour = hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length) : null;
  const h12 = (h: number) => `${h % 12 || 12}${h < 12 ? " am" : " pm"}`;
  return { orders, top, usual: hour === null ? null : `${h12(hour).replace(/ (am|pm)/, "")} to ${h12(hour + 1)}` };
}

export const DEFAULT_REMINDER = "fresh pesarattu this Sunday morning. Use TIFFIN10 for 10% off.";

function Customers() {
  const data = useShopData();
  const nav = useRowNav();
  const mutate = useMutate();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState(DEFAULT_REMINDER);
  const search = useRef<HTMLInputElement>(null);
  const table = useRef<HTMLTableSectionElement>(null);
  useSlash(search);

  const sorted = useMemo(() => [...data.customers].sort((a, b) => b.lastAt - a.lastAt), [data.customers]);
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = sorted.filter((c) => !q || c.name.toLowerCase().includes(q) || (digits.length >= 2 && c.phone.includes(digits)));
  const paged = usePaged(shown, 20, q);
  const listTop = useRef<HTMLDivElement>(null);
  const chosen = paged.rows.find((c) => c.id === picked) ?? paged.rows[0];
  const now = data.now;
  const stats = {
    all: data.customers.length,
    regular: data.customers.filter((c) => c.orders >= 4 && now - c.lastAt < 30 * DAY).length,
    gone: data.customers.filter((c) => now - c.lastAt > 42 * DAY).length,
    offers: data.customers.filter((c) => c.offers).length
  };
  const h = chosen ? habits(data.world, chosen) : null;

  const exportList = () => {
    downloadCsv("customers.csv", [
      ["Name", "Phone", "Orders", "Spent (₹)", "Last visit", "Order updates", "Offers"],
      ...sorted.map((c) => [c.name, phone(c.phone), c.orders, (c.spent / 100).toFixed(2), date(c.lastAt), c.updates ? "Yes" : "No", c.offers ? "Yes" : "No"])
    ]);
    toast(`Downloaded ${sorted.length} customers. Keep this file private.`, { tone: "ok" });
  };

  const send = () => {
    if (!chosen) return;
    if (mutate("message.remind", { shopId: data.shop.id, customerId: chosen.id, text })) toast(`Reminder queued for ${chosen.name}, WhatsApp settings shows it if it needs sending from your phone`, { tone: "ok" });
  };

  return (
    <div className="ops">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Customers
        </h1>
        <Inp
          ref={search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => intoList(e, table)}
          placeholder="Name or phone"
          type="search"
          autoComplete="off"
          aria-label="Name or phone"
          title="Search (/)"
          style={{ width: "min(280px, 100%)", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
          pre={<Icon name="search" size={18} />}
        />
        <button className="btn ink sm" type="button" onClick={exportList} disabled={!data.ready}>
          Export list
        </button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {(
          [
            ["All customers", stats.all],
            ["Regulars (4+ orders in 30 days)", stats.regular],
            ["Not seen in 6 weeks", stats.gone],
            ["Agreed to offers", stats.offers]
          ] as const
        ).map(([label, n]) => (
          <div key={label} className="panel" style={{ flex: "1 1 180px", padding: "12px 14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>
              {label}
            </p>
            <Count value={data.ready ? n : undefined} from={0} format={(v) => Math.round(v).toLocaleString("en-IN")} className="num" style={{ display: "block", fontSize: "30px", minHeight: 45 }} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "16px" }}>
        <div ref={listTop} style={{ flex: "999 1 520px", minWidth: "0", overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: "560px" }}>
            <thead>
              <tr>
                <th>Customer</th>
                <th style={{ textAlign: "right" }}>Orders</th>
                <th style={{ textAlign: "right" }}>Spent</th>
                <th>Last visit</th>
                <th>WhatsApp</th>
              </tr>
            </thead>
            <tbody ref={table} onKeyDown={nav}>
              {paged.rows.map((c, i) => (
                <tr
                  key={c.id}
                  data-row=""
                  data-href={`/console/customers/${slug(c.name)}`}
                  tabIndex={i === 0 ? 0 : -1}
                  aria-selected={chosen?.id === c.id}
                  onClick={() => setPicked(c.id)}
                  onFocus={() => setPicked(c.id)}
                  aria-label={`${c.name}, ${c.orders} orders, ${inr(c.spent)}. Enter to open.`}
                >
                  <td>
                    <Link className="ops-plain" href={`/console/customers/${slug(c.name)}`} transitionTypes={["nav-forward"]} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
                      <b>{c.name}</b>
                    </Link>
                    <br />
                    <span className="muted" style={{ fontSize: "13px" }}>
                      {phone(c.phone)}
                    </span>
                  </td>
                  <td className="num" style={{ textAlign: "right", fontSize: "17px" }}>
                    {c.orders}
                  </td>
                  <td className="num" style={{ textAlign: "right", fontSize: "17px" }}>
                    {inr(c.spent)}
                  </td>
                  <td>{lastVisit(c.lastAt, now)}</td>
                  <td>
                    <span className={`chip${c.offers ? " ok" : ""}`}>{consentWords(c)}</span>
                  </td>
                </tr>
              ))}
              {data.ready && !shown.length && (
                <tr>
                  <td colSpan={5} className="muted">
                    No customer matches “{query.trim()}”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Pager paged={paged} label="customers" top={listTop} />
        </div>
        {chosen && h && (
          <aside className="card only-wide" style={{ flex: "1 1 300px", padding: "16px", alignSelf: "flex-start" }} aria-label={`About ${chosen.name}`}>
            <p className="d" style={{ fontSize: "24px" }}>
              <Link className="ops-plain" href={`/console/customers/${slug(chosen.name)}`} transitionTypes={["nav-forward"]}>
                {chosen.name}
              </Link>
            </p>
            <p className="muted" style={{ fontSize: "14px" }}>
              Customer since {shortDay.format(chosen.firstAt)}.{h.usual ? ` Usually orders ${h.usual}.` : ""}
            </p>
            <p style={{ fontSize: "14px", marginTop: "10px" }}>
              {h.top[0] ? (
                <>
                  Favourite: <b>{h.top[0]}</b>.{" "}
                </>
              ) : null}
              Average bill{" "}
              <b className="num" style={{ fontSize: "16px" }}>
                {inr(Math.round(chosen.spent / Math.max(1, chosen.orders) / 100) * 100)}
              </b>
              .
            </p>
            <hr className="rule" style={{ margin: "12px 0" }} />
            <p style={{ fontWeight: "600" }}>Send a reminder on WhatsApp</p>
            {chosen.offers ? (
              <>
                <Inp multiline value={text} onChange={(e) => setText(e.target.value)} aria-label={`Message to ${chosen.name}`} rows={3} style={{ height: "auto", padding: "0 12px", marginTop: "8px", fontSize: "14px", lineHeight: "1.4" }} />
                <p className="hint" style={{ marginTop: "6px" }}>
                  {firstName(chosen.name)} agreed to offers on {shortDay.format(chosen.firstAt)}. Meta&apos;s charge for this message is about ₹1, billed to you.
                </p>
                <button className="btn signal sm" style={{ marginTop: "10px" }} type="button" onClick={send}>
                  Send reminder
                </button>
              </>
            ) : (
              <p className="hint" style={{ marginTop: "6px" }}>
                {firstName(chosen.name)} hasn&apos;t agreed to offers, so reminders can&apos;t be sent.
              </p>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
