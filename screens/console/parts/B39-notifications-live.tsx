"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Fragment, useState } from "react";
import { Icon, Seg, toast } from "@/ui/vm";
import { inr, time } from "@/features/sync/format";
import { setLocal, useLocal } from "./shop-ops-store";
import { OwnerSync, firstName, slug, stamp, useRowNav, useShopData, type ShopData } from "./shop-ops";

export function NotificationsLive() {
  return (
    <OwnerSync>
      <Notifications />
    </OwnerSync>
  );
}

type Cat = "orders" | "money" | "account";
interface Note {
  id: string;
  cat: Cat;
  week: boolean;
  at: number;
  title: string;
  rest?: string;
  sub: string;
  href: string;
  chip?: [string, string];
}

const DAY = 86_400_000;
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

function build(data: ShopData): Note[] {
  if (!data.ready) return [];
  const now = data.now;
  const notes: Note[] = [];
  const dayStart = now - ((now + 330 * 60_000) % DAY);
  notes.push({ id: "mitra-plan", cat: "account", week: false, at: dayStart + (5 * 60 + 45) * 60_000, title: "Mitra: today's plan is ready", sub: "95 to 115 orders expected", href: "/console/mitra", chip: ["ok", "Plan"] });
  for (const o of data.todays) {
    if (o.status === "NEW") notes.push({ id: `new:${o.id}`, cat: "orders", week: false, at: o.createdAt, title: `New order #${o.token}`, rest: `, ${firstName(o.customer)}, ${inr(o.total)}`, sub: "", href: `/console/orders/${o.token}/new`, chip: ["new", "New"] });
    if (o.pay === "PENDING" && o.method === "UPI" && o.status !== "CANCELLED")
      notes.push({ id: `pay:${o.id}`, cat: "money", week: false, at: o.createdAt + 30_000, title: `${firstName(o.customer)} is paying ${inr(o.total)} by UPI`, sub: "Check your bank app, then tap Received", href: "/console/money", chip: ["wait", "Check"] });
  }
  for (const i of data.items) {
    if (i.stock !== null && i.stock <= 5)
      notes.push({ id: `stock:${i.id}:${i.stock}`, cat: "orders", week: false, at: now - 60_000, title: i.stock === 0 ? `${i.name}: sold out` : `${i.name}: ${i.stock} left`, sub: i.stock === 0 ? "Customers can't order it now" : "Running low", href: `/console/menu/item/${slug(i.name)}`, chip: [i.stock === 0 ? "bad" : "wait", "Stock"] });
  }
  notes.push({ id: "weekly", cat: "account", week: true, at: now - 2 * DAY, title: "Your weekly report", sub: "Sales up ₹4,100; 12 regulars to bring back", href: "/console/mitra/week", chip: ["ok", "Report"] });
  notes.push({ id: "fssai", cat: "account", week: true, at: now - 4 * DAY, title: "FSSAI expires in 30 days", sub: "Renew and upload the new certificate", href: "/console/settings", chip: ["bad", "Due"] });
  notes.push({ id: "pro", cat: "account", week: true, at: now - 5 * DAY, title: "Pro free period: 182 days left", sub: "We remind you again at 30 days", href: "/console/settings/plan" });
  return notes.sort((a, b) => b.at - a.at);
}

const CATS: (Cat | null)[] = [null, "orders", "money", "account"];

function Notifications() {
  const data = useShopData();
  const local = useLocal();
  const router = useRouter();
  const nav = useRowNav();
  const reduce = useReducedMotion();
  const [tab, setTab] = useState(0);
  const notes = build(data).filter((n) => !CATS[tab] || n.cat === CATS[tab]);
  const unread = notes.filter((n) => !local.read[n.id]);

  const open = (n: Note) => {
    setLocal((s) => ({ read: { ...s.read, [n.id]: stamp() } }));
    router.push(n.href, { transitionTypes: ["nav-forward"] });
  };
  const readAll = () => {
    if (!unread.length) return;
    const ids = unread.map((n) => n.id);
    setLocal((s) => ({ read: { ...s.read, ...Object.fromEntries(ids.map((id) => [id, stamp()])) } }));
    toast(`${ids.length} marked read`, {
      tone: "ok",
      action: {
        label: "Undo",
        onClick: () =>
          setLocal((s) => {
            const read = { ...s.read };
            ids.forEach((id) => delete read[id]);
            return { read };
          })
      }
    });
  };

  const group = (week: boolean, label: string) => {
    const list = notes.filter((n) => n.week === week);
    if (!list.length) return null;
    return (
      <>
        <p style={{ fontWeight: "700", marginTop: week ? "16px" : "14px" }}>{label}</p>
        <div style={{ marginTop: "6px" }}>
          <AnimatePresence initial={false}>
            {list.map((n, i) => {
              const isUnread = !local.read[n.id];
              return (
                <motion.div key={n.id} layout={!reduce} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
                  <Link
                    data-row=""
                    tabIndex={!week && i === 0 ? 0 : -1}
                    className="ops-plain"
                    style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i === list.length - 1 ? 0 : "1px solid #dfe3dc" }}
                    href={n.href}
                    transitionTypes={["nav-forward"]}
                    onClick={(e) => {
                      e.preventDefault();
                      open(n);
                    }}
                  >
                    <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35", minWidth: 0 }}>
                      {isUnread ? <b>{n.title}</b> : n.title}
                      {n.rest}
                      {isUnread && <span className="sr-only">, unread</span>}
                      <br />
                      <span className="muted" style={{ fontSize: "14px" }}>
                        {[n.sub, week ? shortDay.format(n.at) : time(n.at)].filter(Boolean).join(", ")}
                      </span>
                    </span>
                    {n.chip && <span className={`chip ${n.chip[0]}`}>{n.chip[1]}</span>}
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </>
    );
  };

  return (
    <div className="ops">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          Notifications
        </h1>
        <button type="button" className="ops-act" onClick={readAll} disabled={!unread.length} style={{ minHeight: 44, opacity: unread.length ? 1 : 0.45 }}>
          Mark all read
        </button>
      </div>
      <Seg
        index={tab}
        onChange={setTab}
        label="Show"
        style={{ display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "8px", fontSize: "15px" }}
        onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "700", background: "#fff" }}
        offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
        items={[<Fragment key={0}>All</Fragment>, <Fragment key={1}>Orders</Fragment>, <Fragment key={2}>Money</Fragment>, <Fragment key={3}>Account</Fragment>]}
      />
      {!data.ready ? (
        <p className="muted" role="status" style={{ marginTop: 14 }}>
          Getting your notifications…
        </p>
      ) : (
        <div onKeyDown={nav}>
          {group(false, "Today")}
          {group(true, "This week")}
          {!notes.length && (
            <p className="muted" style={{ marginTop: 14 }}>
              Nothing here yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
