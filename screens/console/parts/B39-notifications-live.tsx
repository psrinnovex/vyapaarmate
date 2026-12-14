"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Fragment, useState } from "react";
import { Icon, Seg, toast } from "@/ui/vm";
import { time } from "@/features/sync/format";
import { BUSINESS } from "@/features/sync/business";
import { buildNotes, type Note, type NoteCat } from "@/features/notes/notes";
import { setLocal, useLocal } from "./shop-ops-store";
import { OwnerSync, slug, stamp, useRowNav, useShopData, type ShopData } from "./shop-ops";

export function NotificationsLive() {
  return (
    <OwnerSync>
      <Notifications />
    </OwnerSync>
  );
}

type Cat = NoteCat;

const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

/** Where a note leads on the website. */
function hrefOf(n: Note) {
  const l = n.link;
  // By id: tokens start again each day, so a token would open today's order with that number.
  if (l.to === "order") return n.id.startsWith("new:") ? `/console/orders/${l.id}/new` : `/console/orders/${l.id}`;
  if (l.to === "item") return `/console/menu/item/${slug(l.name)}`;
  if (l.to === "customer") return `/console/customers/${slug(l.name)}`;
  if (l.to === "mitra") return "/console/mitra";
  if (l.to === "week") return "/console/mitra/week";
  if (l.to === "plan") return "/console/settings/plan";
  return "/console/money";
}

/** The notes, from the business's own records (features/notes, the same list the phone shows). */
function build(data: ShopData) {
  if (!data.ready || !data.now) return [];
  return buildNotes(data.world, BUSINESS, data.now).map((n) => ({ ...n, href: hrefOf(n) }));
}
type Shown = ReturnType<typeof build>[number];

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

  const open = (n: Shown) => {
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
        <p style={{ fontWeight: "600", marginTop: week ? "16px" : "14px" }}>{label}</p>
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
                        {[n.sub, n.timeless ? "" : week ? shortDay.format(n.at) : time(n.at)].filter(Boolean).join(", ")}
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
      <div data-head>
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
          onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" }}
          offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
          items={[<Fragment key={0}>All</Fragment>, <Fragment key={1}>Orders</Fragment>, <Fragment key={2}>Money</Fragment>, <Fragment key={3}>Account</Fragment>]}
        />
      </div>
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
              Nothing here yet. New orders, payments to check, low stock and Mitra&apos;s plan show here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
