"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useState } from "react";
import { Flash, useClient, useNow, useSnapshot } from "@/features/sync/react";
import { date, inr, phone as fmtPhone, time } from "@/features/sync/format";
import { isService, type Order, type Shop, type World } from "@/features/sync/model";
import { Act, Icon, Inp, Sheet, Switch, toast } from "@/ui/vm";
import { aheadOf, dayMonth, isActive, kindShort, linesText, openLine, orderKey, queueOf, shortDate, statusChip } from "./data";
import { useMine } from "./hooks";
import { Arrive, Choices, FieldError, Skeleton } from "./kit";
import { DockPortal } from "./checkout";
import { ShopBoard } from "./shop-page";
import { sendCode, setProfile, startCart, useShopState } from "./store";
import { signOut, useFollow } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";

const rowStyle = { display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" } as const;

function Loading() {
  return (
    <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
      <Skeleton h={70} />
      <Skeleton h={70} />
      <Skeleton h={70} />
    </div>
  );
}

function SignInNudge({ text }: { text: string }) {
  return (
    <div className="panel" style={{ marginTop: 16, padding: "14px 16px", fontSize: 15 }}>
      <p>{text}</p>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <Link className="btn signal sm" href="/signin" transitionTypes={["nav-forward"]}>
          Sign in
        </Link>
        <Link className="btn out sm" href="/shops" transitionTypes={["nav-forward"]}>
          Find a shop
        </Link>
      </div>
    </div>
  );
}

/** Fills the cart with what an earlier order had (what is still on the menu). */
function reorder(world: World, order: Order) {
  const lines = order.lines.filter((l) => world.items[l.itemId]?.available).map((l) => ({ itemId: l.itemId, qty: l.qty }));
  startCart(order.shopId, lines, isService(world.shops[order.shopId]?.kind ?? "tiffin") ? { type: "SERVICE_AT_LOCATION" } : {});
  return lines.length;
}

// ---------- C21 My orders ----------

export function MyOrders() {
  const router = useRouter();
  const { ready, world, orders } = useMine();
  const { profile } = useShopState();
  if (!ready) return <Loading />;
  const now = orders.filter(isActive);
  const earlier = orders.filter((o) => !isActive(o)).slice(0, 20);
  const link = (o: Order, shop: Shop) => (isService(shop.kind) ? `/booking/${orderKey(o)}` : `/o/${orderKey(o)}`);
  return (
    <>
      <h1 className="d" style={{ fontSize: 32 }}>
        Your orders
      </h1>
      {!orders.length && (profile.signedIn ? <SignInNudge text="No orders yet. Your orders and bookings show here as soon as you place one." /> : <SignInNudge text="Sign in with your phone to see orders from every shop, or place one on this phone." />)}
      {now.length > 0 && (
        <p className="muted" style={{ fontSize: 14, fontWeight: 600, marginTop: 16 }}>
          Now
        </p>
      )}
      <AnimatePresence initial={false}>
        {now.map((o, i) => {
          const shop = world.shops[o.shopId];
          if (!shop) return null;
          const chip = statusChip(shop, o);
          const service = isService(shop.kind);
          return (
            <Arrive key={o.id} id={o.id}>
              <Link className={i === 0 ? "slip" : "card"} style={{ display: "block", padding: 14, marginTop: i ? 10 : 8, textDecoration: "none" }} href={link(o, shop)} transitionTypes={["nav-forward"]}>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <b>{shop.name}</b>
                  <Flash id={o.id}>
                    <span className={`chip ${service && o.slot && o.status !== "NEW" ? "new" : chip.tone}`}>{service && o.slot && o.status !== "NEW" ? `${shortDate(o.slot)}, ${time(o.slot)}` : chip.text}</span>
                  </Flash>
                </span>
                <span style={{ display: "block", fontSize: 14, marginTop: 4 }} className="muted">
                  Token {o.token}, {linesText(o.lines)}
                </span>
              </Link>
            </Arrive>
          );
        })}
      </AnimatePresence>
      {earlier.length > 0 && (
        <p className="muted" style={{ fontSize: 14, fontWeight: 600, marginTop: 24 }}>
          Earlier
        </p>
      )}
      <div style={{ marginTop: 4 }}>
        {earlier.map((o, i) => {
          const shop = world.shops[o.shopId];
          if (!shop) return null;
          const service = isService(shop.kind);
          return (
            <div key={o.id} style={{ ...rowStyle, borderBottom: i === earlier.length - 1 ? 0 : rowStyle.borderBottom }}>
              <Link href={link(o, shop)} transitionTypes={["nav-forward"]} style={{ flex: 1, textDecoration: "none", color: "inherit" }}>
                <p style={{ fontWeight: 600 }}>{shop.name}</p>
                <p className="muted" style={{ fontSize: 14 }}>
                  {dayMonth(o.createdAt)}, {linesText(o.lines, 2)}
                  {o.status === "CANCELLED" ? ", cancelled" : ""}
                </p>
                <p className="num" style={{ fontSize: 17 }}>
                  {inr(o.total)}
                </p>
              </Link>
              <button
                type="button"
                className="btn out sm"
                onClick={() => {
                  if (!reorder(world, o)) {
                    toast("Those items aren't available right now", { tone: "info" });
                    return;
                  }
                  router.push(service ? `/s/${shop.slug}/book` : "/cart", { transitionTypes: ["nav-forward"] });
                }}
              >
                {service ? "Book again" : "Reorder"}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------- C22 My bookings ----------

export function MyBookings() {
  const router = useRouter();
  const { ready, world, orders } = useMine();
  const now = useNow(30_000);
  if (!ready) return <Loading />;
  const bookings = orders.filter((o) => world.shops[o.shopId] && isService(world.shops[o.shopId].kind));
  const upcoming = bookings.filter(isActive).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  const past = bookings.filter((o) => !isActive(o)).slice(0, 20);
  return (
    <>
      {!bookings.length && <SignInNudge text="No bookings yet. Book a salon or join a clinic queue and it shows here." />}
      {upcoming.length > 0 && <p style={{ fontWeight: 600, marginTop: 16 }}>Upcoming</p>}
      <AnimatePresence initial={false}>
        {upcoming.map((o) => {
          const shop = world.shops[o.shopId];
          const key = orderKey(o);
          if (!o.slot) {
            const ahead = aheadOf(world, o, now);
            return (
              <Arrive key={o.id} id={o.id}>
                <div className="slip" style={{ padding: 14, marginTop: 8, position: "relative" }}>
                  <img src="/clay/ticket.png" alt="" width={52} height={52} style={{ display: "block", width: 52, height: 52, position: "absolute", right: 12, bottom: 12, transform: "rotate(-10deg)" }} />
                  <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b>{shop.name}</b>
                    <span className="chip ok">
                      <span className="live" style={{ width: 8, height: 8 }} />
                      Queue live
                    </span>
                  </p>
                  <p style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 8 }}>
                    <span className="num" style={{ fontSize: 36 }}>
                      Token {o.token}
                    </span>
                    <Flash id={o.id}>
                      <span className="muted" style={{ fontSize: 14 }}>
                        {o.status === "PREPARING" ? "It's your turn" : ahead === 0 ? "You're next" : `${ahead} ahead of you`}
                      </span>
                    </Flash>
                  </p>
                  <Link className="btn signal sm" style={{ marginTop: 10 }} href={`/s/${shop.slug}/queue`} transitionTypes={["nav-forward"]}>
                    See my place
                  </Link>
                </div>
              </Arrive>
            );
          }
          const chip = o.status === "NEW" ? { tone: "wait", text: "Waiting to confirm" } : { tone: "ok", text: "Confirmed" };
          return (
            <Arrive key={o.id} id={o.id}>
              <Link className="card" style={{ display: "block", padding: 14, marginTop: 10, textDecoration: "none" }} href={`/booking/${key}`} transitionTypes={["nav-forward"]}>
                <p style={{ display: "flex", justifyContent: "space-between" }}>
                  <b>{shop.name}</b>
                  <Flash id={o.id}>
                    <span className={`chip ${chip.tone}`}>{chip.text}</span>
                  </Flash>
                </p>
                <p style={{ marginTop: 4 }}>
                  {shortDate(o.slot)}, {time(o.slot)}, {o.lines.map((l) => l.name.toLowerCase()).join(", ")}
                </p>
                <p className="muted" style={{ fontSize: 14 }}>
                  {inr(o.total)} {o.pay === "COMPLETED" ? "paid by UPI" : `at the ${shop.kind === "clinic" ? "clinic" : "salon"}`}
                </p>
              </Link>
            </Arrive>
          );
        })}
      </AnimatePresence>
      {past.length > 0 && <p style={{ fontWeight: 600, marginTop: 18 }}>Past</p>}
      <div style={{ marginTop: 6 }}>
        {past.map((o, i) => {
          const shop = world.shops[o.shopId];
          return (
            <div key={o.id} style={{ ...rowStyle, borderBottom: i === past.length - 1 ? 0 : rowStyle.borderBottom }}>
              <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                {shop.name}
                <br />
                <span className="muted" style={{ fontSize: 14 }}>
                  {dayMonth(o.slot ?? o.createdAt)}, {o.lines.map((l) => l.name.toLowerCase()).join(", ")}, {o.status === "CANCELLED" ? "cancelled" : "done"}
                </span>
              </span>
              {o.status === "DELIVERED" && (
                <Link style={{ fontWeight: 600 }} href={`/booking/${orderKey(o)}/receipt`} transitionTypes={["nav-forward"]}>
                  Receipt
                </Link>
              )}
              <Act
                style={{ fontWeight: 600 }}
                onClick={() => {
                  reorder(world, o);
                  router.push(`/s/${shop.slug}/book`, { transitionTypes: ["nav-forward"] });
                }}
              >
                Book again
              </Act>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------- C23 Saved shops ----------

function shopLine(world: World, shop: Shop, now: number) {
  const open = openLine(shop, now);
  if (!open.open) return open.text;
  if (shop.kind === "clinic") {
    const q = queueOf(world, shop.id, now);
    return `Queue open, ${q.waiting.length} waiting`;
  }
  if (shop.kind === "salon") return "Taking bookings";
  return `Open, ${shop.kind === "kirana" ? "packs" : "ready"} in ${shop.prepMinutes} min`;
}

export function SavedShops() {
  const snap = useSnapshot();
  useFollow({ directory: true });
  const { profile, loaded } = useShopState();
  const now = useNow(60_000);
  if (!snap.ready || !loaded) return <Loading />;
  const shops = profile.saved.map((id) => snap.world.shops[id]).filter(Boolean);
  return (
    <>
      {!shops.length && (
        <div className="panel" style={{ marginTop: 14, padding: "14px 16px", fontSize: 15 }}>
          Nothing saved yet.{" "}
          <Link href="/shops" transitionTypes={["nav-forward"]} style={{ fontWeight: 600 }}>
            Find a shop
          </Link>{" "}
          and tap the heart.
        </div>
      )}
      <AnimatePresence initial={false}>
        {shops.map((shop) => {
          const action = shop.kind === "salon" ? { href: `/s/${shop.slug}`, label: "Book" } : shop.kind === "clinic" ? { href: `/s/${shop.slug}/consult`, label: "Join" } : { href: `/s/${shop.slug}`, label: "Order" };
          return (
            <Arrive key={shop.id} id={shop.id}>
              <div className="card" style={{ padding: 12, marginTop: 10, display: "flex", gap: 12, alignItems: "center" }}>
                <ShopBoard shop={shop} size={13} />
                <span style={{ flex: 1, fontSize: 14, lineHeight: 1.35, minWidth: 0 }}>
                  <b>{kindShort[shop.kind]}</b>
                  <br />
                  <Flash id={shop.id}>
                    <span className="muted">{shopLine(snap.world, shop, now)}</span>
                  </Flash>
                </span>
                <button
                  type="button"
                  className="shop-plain"
                  aria-label={`Remove ${shop.name} from saved shops`}
                  onClick={() => {
                    setProfile((p) => ({ saved: p.saved.filter((s) => s !== shop.id) }));
                    toast(`${shop.name} removed`, { tone: "ok", action: { label: "Undo", onClick: () => setProfile((p) => ({ saved: [...p.saved, shop.id] })) } });
                  }}
                  style={{ padding: 6 }}
                >
                  <Icon name="heart" size={20} style={{ fill: "#c21f1f", color: "#c21f1f" }} />
                </button>
                <Link className="btn out sm" href={action.href} transitionTypes={["nav-forward"]}>
                  {action.label}
                </Link>
              </div>
            </Arrive>
          );
        })}
      </AnimatePresence>
    </>
  );
}

// ---------- C24 Account ----------

export function AccountHead() {
  const { profile, loaded } = useShopState();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return <Skeleton h={60} />;
  if (!profile.signedIn) {
    return (
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span className="d" style={{ width: 60, height: 60, borderRadius: "50%", background: "#f2f4f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }} aria-hidden>
          <Icon name="user" size={26} />
        </span>
        <span style={{ flex: 1 }}>
          <b className="d" style={{ fontSize: 24 }}>
            You&apos;re not signed in
          </b>
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            Sign in to keep orders from every shop in one place.
          </span>
        </span>
        <Link className="btn signal sm" href="/signin" transitionTypes={["nav-forward"]}>
          Sign in
        </Link>
      </div>
    );
  }
  const save = () => {
    if (name.trim().length < 2) return setError("Add your name.");
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError("That doesn't look like an email address.");
    setProfile({ name: name.trim(), email: email.trim().toLowerCase() });
    setEditing(false);
    toast("Profile saved", { tone: "ok" });
  };
  return (
    <>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span className="d" aria-hidden style={{ width: 60, height: 60, borderRadius: "50%", background: "#000", color: "#1ec926", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>
          {(profile.name || profile.email || "?")[0].toUpperCase()}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b className="d" style={{ fontSize: 24 }}>
            {profile.name || "Add your name"}
          </b>
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            {[profile.phone && fmtPhone(profile.phone), profile.email].filter(Boolean).join(", ") || "No phone yet"}
            {!profile.phone && (
              <>
                {" "}
                <Link href="/signin?add=phone" transitionTypes={["nav-forward"]} style={{ fontWeight: 600, color: "#000" }}>
                  Add phone
                </Link>
              </>
            )}
          </span>
        </span>
        <Act
          aria-label="Edit profile"
          onClick={() => {
            setName(profile.name);
            setEmail(profile.email);
            setError(null);
            setEditing(true);
          }}
        >
          <Icon name="edit" size={22} />
        </Act>
      </div>
      <Sheet open={editing} onClose={() => setEditing(false)} label="Edit profile">
        <div data-form>
          <p className="d" style={{ fontSize: 26 }}>
            Your profile
          </p>
          <label className="lbl" style={{ marginTop: 14 }}>
            Your name
            <Inp value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" data-autofocus />
          </label>
          <label className="lbl" style={{ marginTop: 12 }}>
            Email (optional)
            <Inp value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" />
          </label>
          <FieldError id="err-profile">{error}</FieldError>
          <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>
            To change your phone number, sign in with the new number.
          </p>
          <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
            <button type="button" className="btn signal lg" data-submit onClick={save}>
              Save
            </button>
            <button type="button" className="btn out lg" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

export function SignOutRow() {
  const router = useRouter();
  const { profile, loaded } = useShopState();
  if (!loaded || !profile.signedIn) return null;
  return (
    <button
      type="button"
      className="shop-plain"
      style={{ ...rowStyle, width: "100%" }}
      onClick={() => {
        setProfile({ signedIn: false });
        if (syncMode() === "remote") void signOut();
        toast("Signed out on this phone", { tone: "ok" });
        router.push("/signin", { transitionTypes: ["nav-forward"] });
      }}
    >
      <span style={{ width: 30, display: "flex", justifyContent: "center" }}>
        <Icon name="logout" size={22} />
      </span>
      <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>Sign out</span>
    </button>
  );
}

// ---------- C26 Privacy and consent ----------

export function Privacy() {
  const { ready, world, orders } = useMine();
  const { profile } = useShopState();
  const [history, setHistory] = useState(false);
  const seen = new Map<string, Order>();
  for (const o of [...orders].reverse()) if (!seen.has(o.shopId)) seen.set(o.shopId, o);
  const shops = [...seen.values()].map((o) => ({ shop: world.shops[o.shopId], first: o })).filter((s) => s.shop);
  if (!ready) return <Loading />;
  const record = (shop: Shop, phone: string) => Object.values(world.customers).find((c) => c.shopId === shop.id && c.phone === phone);
  const flip = (shop: Shop, what: "updates" | "offers", on: boolean) => {
    setProfile((p) => ({
      consent: { ...p.consent, [shop.id]: { ...p.consent[shop.id], [what]: on } },
      consentLog: [{ shop: shop.name, what: what === "updates" ? "Updates on WhatsApp" : "Offers", on, at: Date.now() }, ...p.consentLog].slice(0, 50)
    }));
    toast(on ? `${shop.name} may send ${what === "updates" ? "updates" : "offers"} from now on` : `${shop.name} stops ${what === "updates" ? "updates" : "offers"} from the next message`, { tone: "ok" });
  };
  return (
    <>
      {!shops.length && <SignInNudge text="Shops you order from show here, each with its own switches." />}
      {shops.map(({ shop, first }, i) => {
        const c = record(shop, first.phone);
        const updates = profile.consent[shop.id]?.updates ?? c?.updates ?? false;
        const offers = profile.consent[shop.id]?.offers ?? c?.offers ?? false;
        const since = `Since ${date(c?.firstAt ?? first.createdAt)}`;
        const updatesLabel = shop.kind === "clinic" ? "Queue and booking updates" : shop.kind === "salon" ? "Booking updates on WhatsApp" : "Order updates on WhatsApp";
        return (
          <div key={shop.id}>
            <p style={{ fontWeight: 600, marginTop: i ? 14 : 16 }}>{shop.name}</p>
            <div style={{ ...rowStyle, borderBottom: shop.kind === "clinic" ? 0 : rowStyle.borderBottom }}>
              <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                <b style={{ fontWeight: 600 }}>{updatesLabel}</b>
                <br />
                <span className="muted" style={{ fontSize: 14 }}>
                  {updates ? since : "Off"}
                </span>
              </span>
              <Switch on={updates} onChange={(on) => flip(shop, "updates", on)} label={`${updatesLabel}, ${shop.name}`} />
            </div>
            {shop.kind !== "clinic" && (
              <div style={{ ...rowStyle, borderBottom: 0 }}>
                <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                  <b style={{ fontWeight: 600 }}>Offers</b>
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    {offers ? since : "Never agreed"}
                  </span>
                </span>
                <Switch on={offers} onChange={(on) => flip(shop, "offers", on)} label={`Offers, ${shop.name}`} />
              </div>
            )}
          </div>
        );
      })}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 15 }}>
        <Act style={{ fontWeight: 600 }} onClick={() => setHistory(true)}>
          Consent history
        </Act>
        <Link style={{ fontWeight: 600 }} href="/privacy" transitionTypes={["nav-forward"]}>
          Privacy notice
        </Link>
      </div>
      <Sheet open={history} onClose={() => setHistory(false)} label="Consent history">
        <p className="d" style={{ fontSize: 26 }}>
          Consent history
        </p>
        {!profile.consentLog.length && <p className="muted" style={{ marginTop: 10 }}>No changes yet. The choices you made at checkout still hold.</p>}
        <div style={{ marginTop: 8 }}>
          {profile.consentLog.map((e, i) => (
            <p key={i} style={{ ...rowStyle, display: "block", fontSize: 15 }}>
              <b>{e.shop}</b>: {e.what} turned {e.on ? "on" : "off"}
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                {date(e.at)}, {time(e.at)}
              </span>
            </p>
          ))}
        </div>
        <button type="button" className="btn out" style={{ width: "100%", marginTop: 14 }} onClick={() => setHistory(false)}>
          Close
        </button>
      </Sheet>
    </>
  );
}

// ---------- C27 Download my data ----------

export function MyData() {
  const { profile, loaded } = useShopState();
  const { world, orders } = useMine();
  if (!loaded) return <Loading />;
  const request = () => {
    const at = Date.now();
    const data = {
      exportedAt: new Date(at).toISOString(),
      profile: { name: profile.name, phone: profile.phone, email: profile.email },
      consent: profile.consent,
      consentHistory: profile.consentLog,
      savedShops: profile.saved.map((id) => world.shops[id]?.name).filter(Boolean),
      orders: orders.map((o) => ({ shop: world.shops[o.shopId]?.name, token: o.token, status: o.status, lines: o.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price / 100 })), total: o.total / 100, paid: o.pay, placedAt: new Date(o.createdAt).toISOString() })),
      tickets: profile.tickets
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `vyapaarmate-my-data-${new Date(at).toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setProfile((p) => ({ requests: [{ at }, ...p.requests].slice(0, 10) }));
    toast("Your data file is ready and downloading", { tone: "ok" });
  };
  return (
    <>
      <img src="/clay/package.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, marginTop: 8 }} />
      <p style={{ fontSize: 16, marginTop: 10 }}>Get a copy of what VyapaarMate keeps about you:</p>
      <ul style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 4, fontSize: 15 }}>
        <li>Your profile and sign-in history</li>
        <li>Orders, bookings and receipts from every shop</li>
        <li>Your consent choices and when you made them</li>
        <li>Support tickets</li>
      </ul>
      <div className="panel" style={{ padding: "14px 16px", marginTop: 16, fontSize: 14, lineHeight: 1.5 }}>
        {profile.email ? `We email a download link to ${profile.email}, usually within a day. The link works for 7 days.` : "We prepare a file you can download, usually within a day. The link works for 7 days."}{" "}
        <span className="muted">Demo: the file is made on this phone right away</span>
      </div>
      {profile.requests.length > 0 && (
        <>
          <p style={{ fontWeight: 600, marginTop: 18 }}>Requests</p>
          <div style={{ marginTop: 6 }}>
            {profile.requests.map((r) => (
              <div key={r.at} style={{ ...rowStyle, borderBottom: 0 }}>
                <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
                  Requested {date(r.at)}
                  <br />
                  <span className="muted" style={{ fontSize: 14 }}>
                    Downloaded {dayMonth(r.at)}, {time(r.at)}
                  </span>
                </span>
                <span className="chip ok">Done</span>
              </div>
            ))}
          </div>
        </>
      )}
      <DockPortal>
        <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={request}>
          Request my data
        </button>
      </DockPortal>
    </>
  );
}

// ---------- C28 Delete my account ----------

const leaving = ["I don't use it anymore", "Too many messages", "Something else"] as const;

export function DeleteAccount() {
  const router = useRouter();
  const { profile, loaded } = useShopState();
  const [why, setWhy] = useState<string>(leaving[0]);
  if (!loaded) return <Loading />;
  const phone = profile.verified || profile.phone;
  return (
    <>
      <p style={{ fontWeight: 600, marginTop: 12 }}>What happens</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: 20, display: "grid", gap: 4, fontSize: 15 }}>
        <li>Your profile, saved shops and consent choices are deleted</li>
        <li>Shops keep bills for your past orders as long as tax law requires, without your login</li>
        <li>You can&apos;t undo this, but you can make a new account later</li>
      </ul>
      <p style={{ fontWeight: 600, marginTop: 16 }}>Why are you leaving? (optional)</p>
      <Choices label="Why are you leaving?" options={leaving.map((r) => ({ value: r, title: r }))} value={why} onChange={setWhy} style={{ marginTop: 8 }} />
      <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 14, lineHeight: 1.5 }}>
        {phone ? `We send a code to ${fmtPhone(phone)} to make sure it's you.` : "Sign in with your phone first, so we can send a code to make sure it's you."}
      </div>
      <DockPortal>
        <button
          type="button"
          className="btn danger lg"
          style={{ width: "100%" }}
          onClick={() => {
            if (!phone || !profile.signedIn) {
              toast("Sign in first, then delete your account", { tone: "info" });
              router.push("/signin", { transitionTypes: ["nav-forward"] });
              return;
            }
            sendCode(phone, "delete");
            router.push("/checkout/verify", { transitionTypes: ["nav-forward"] });
          }}
        >
          Send code and delete
        </button>
        <Link className="btn ghost sm" style={{ width: "100%" }} href="/me" transitionTypes={["nav-back"]}>
          Keep my account
        </Link>
      </DockPortal>
    </>
  );
}

// ---------- C29 Settings ----------

const languages = ["English", "తెలుగు", "ಕನ್ನಡ", "हिन्दी"] as const;

function browserName() {
  if (typeof navigator === "undefined") return "This browser";
  const ua = navigator.userAgent;
  const b = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return `${b}${os ? ` on ${os}` : ""}`;
}

export function Settings() {
  const router = useRouter();
  const { profile, loaded } = useShopState();
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<string>("English");
  if (!loaded) return <Loading />;
  const s = profile.settings;
  const set = (patch: Partial<typeof s>) => setProfile((p) => ({ settings: { ...p.settings, ...patch } }));
  const row = (label: string, sub: string, key: "updates" | "queue" | "reminders", last = false) => (
    <div style={{ ...rowStyle, borderBottom: last ? 0 : rowStyle.borderBottom }}>
      <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
        <b style={{ fontWeight: 600 }}>{label}</b>
        <br />
        <span className="muted" style={{ fontSize: 14 }}>
          {sub}
        </span>
      </span>
      <Switch on={s[key]} label={label} onChange={(on) => (set({ [key]: on }), toast(`${label} ${on ? "on" : "off"}`, { tone: "ok", ms: 1600 }))} />
    </div>
  );
  return (
    <>
      <p style={{ fontWeight: 600, marginTop: 12 }}>Language</p>
      <div style={{ ...rowStyle, borderBottom: 0 }}>
        <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
          {s.language}
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            Buttons, messages and receipts
          </span>
        </span>
        <Act
          style={{ fontWeight: 600 }}
          onClick={() => {
            setChoice(s.language);
            setPicking(true);
          }}
        >
          Change
        </Act>
      </div>
      <p style={{ fontWeight: 600, marginTop: 16 }}>Notifications on this phone</p>
      {row("Order and booking updates", "Ready, cancelled, refunded", "updates")}
      {row("Clinic queue", "When 2 people are ahead of you", "queue")}
      {row("Booking reminders", "The evening before", "reminders", true)}
      <div className="panel" style={{ padding: "14px 16px", marginTop: 12, fontSize: 14, lineHeight: 1.5 }}>
        Offers are set per shop in{" "}
        <Link style={{ fontWeight: 600 }} href="/me/privacy" transitionTypes={["nav-forward"]}>
          Privacy and consent
        </Link>
        .
      </div>
      <p style={{ fontWeight: 600, marginTop: 16 }}>Signed in on</p>
      <div style={{ marginTop: 6 }}>
        <div style={{ ...rowStyle, borderBottom: 0 }}>
          <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
            This device
            <br />
            <span className="muted" style={{ fontSize: 14 }} suppressHydrationWarning>
              {browserName()}
            </span>
          </span>
          {profile.signedIn ? (
            <>
              <span className="chip ok">Now</span>
              <Act
                style={{ fontWeight: 600, color: "#c21f1f" }}
                onClick={() => {
                  setProfile({ signedIn: false });
                  if (syncMode() === "remote") void signOut();
                  toast("Signed out on this phone", { tone: "ok" });
                  router.push("/signin", { transitionTypes: ["nav-forward"] });
                }}
              >
                Sign out
              </Act>
            </>
          ) : (
            <Link href="/signin" transitionTypes={["nav-forward"]} style={{ fontWeight: 600 }}>
              Sign in
            </Link>
          )}
        </div>
      </div>
      <Sheet open={picking} onClose={() => setPicking(false)} label="Language">
        <p className="d" style={{ fontSize: 26 }}>
          Language
        </p>
        <Choices label="Language" options={languages.map((l) => ({ value: l, title: l }))} value={choice} onChange={setChoice} style={{ marginTop: 14 }} />
        <button
          type="button"
          className="btn signal lg"
          style={{ width: "100%", marginTop: 16 }}
          onClick={() => {
            set({ language: choice });
            setPicking(false);
            toast(choice === "English" ? "Language saved" : `Saved. Screens in ${choice} arrive in a later release; receipts and messages use it first.`, { tone: "ok", ms: 4500 });
          }}
        >
          Save
        </button>
      </Sheet>
    </>
  );
}

// ---------- C30 Help ----------

const faqs = [
  { q: "My payment went but the order shows waiting", a: "", href: "/help/accept-an-order" },
  { q: "How refunds work", a: "If a shop cancels or can't take your order, it sends UPI money back to the same account. Banks usually show it within a day; at most it takes 5 working days." },
  { q: "I didn't get the code", a: "Wait 30 seconds and tap Send a new code. Check the number is right and that SMS from businesses isn't blocked on your phone." },
  { q: "Change or cancel a booking", a: "Open the booking from Your orders. You can change or cancel it free until two hours before. After that, call the shop." },
  { q: "Cancel an order", a: "You can cancel from the order's page until the shop accepts it. After that, call the shop." },
  { q: "Stop WhatsApp messages from a shop", a: "Go to Account, then Privacy and consent, and turn off updates or offers for that shop." }
];

const TICKET_CHIP: Record<string, { text: string; cls: string }> = {
  OPEN: { text: "With support", cls: "wait" },
  WAITING: { text: "Replied", cls: "new" },
  RESOLVED: { text: "Closed", cls: "" }
};

/** Real reports (signed in): their status and the team's replies arrive live; the customer can answer. */
function SyncedTickets() {
  const { world } = useSnapshot();
  const client = useClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const tickets = Object.values(world.tickets)
    .filter((t) => t.phone)
    .sort((a, b) => (b.thread?.at(-1)?.at ?? b.at) - (a.thread?.at(-1)?.at ?? a.at));
  const ticket = openId ? (world.tickets[openId] ?? null) : null;
  const send = () => {
    if (!ticket || !reply.trim()) return;
    if (client.mutate("ticket.reply", { ticketId: ticket.id, text: reply.trim() }).ok) setReply("");
  };
  return (
    <>
      {!tickets.length && <p className="muted" style={{ padding: "8px 0", fontSize: 15 }}>No tickets. Report a problem from any order and it shows here.</p>}
      {tickets.map((t) => {
        const last = t.thread?.at(-1);
        const chip = TICKET_CHIP[t.status] ?? TICKET_CHIP.OPEN;
        return (
          <button key={t.id} type="button" className="shop-plain" onClick={() => setOpenId(t.id)} style={{ ...rowStyle, width: "100%", textAlign: "left" }}>
            <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35, minWidth: 0 }}>
              {t.subject}
              <br />
              <span className="muted" style={{ fontSize: 14 }}>
                {(t.shopId && world.shops[t.shopId]?.name) || "VyapaarMate"}, {last ? `${last.by === "team" ? "support replied" : "you wrote"} ${dayMonth(last.at)} ${time(last.at)}` : `sent ${dayMonth(t.at)} ${time(t.at)}`}
              </span>
            </span>
            <Flash id={t.id}>
              <span className={`chip ${chip.cls}`}>{chip.text}</span>
            </Flash>
          </button>
        );
      })}
      <Sheet open={!!ticket} onClose={() => setOpenId(null)} label={ticket?.subject ?? "Ticket"}>
        {ticket && (
          <>
            <p className="d" style={{ fontSize: 24 }}>
              {ticket.subject}
            </p>
            <div style={{ display: "grid", gap: 8, marginTop: 12, maxHeight: "40dvh", overflowY: "auto" }} aria-live="polite">
              {(ticket.thread?.length ? ticket.thread : [{ by: "customer" as const, name: ticket.from, text: ticket.detail || ticket.subject, at: ticket.at }]).map((m, i) => (
                <p key={i} style={{ justifySelf: m.by === "team" ? "start" : "end", maxWidth: "85%", padding: "10px 12px", borderRadius: 12, fontSize: 15, background: m.by === "team" ? "#f2f4f0" : "#000", color: m.by === "team" ? "#000" : "#fff", whiteSpace: "pre-wrap" }}>
                  {m.by === "team" && (
                    <span style={{ display: "block", fontSize: 12, fontWeight: 600 }} className="leaf">
                      VyapaarMate support, {time(m.at)}
                    </span>
                  )}
                  {m.text}
                </p>
              ))}
              {ticket.status === "OPEN" && <p className="muted" style={{ fontSize: 13 }}>Support has your report. Their reply shows here the moment they send it</p>}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }} data-enter="native">
              <Inp value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), send())} placeholder={ticket.status === "RESOLVED" ? "Write to open it again" : "Add something"} aria-label="Your message" />
              <button type="button" className="btn signal" onClick={send}>
                Send
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

export function Help() {
  const { profile, loaded } = useShopState();
  const remote = syncMode() === "remote";
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [chat, setChat] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<{ from: "me" | "help"; text: string }[]>([{ from: "help", text: "Ask about an order, a refund, a code or a booking" }]);
  const q = query.trim().toLowerCase();
  const list = faqs.filter((f) => !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q));
  const ask = () => {
    const text = draft.trim();
    if (!text) return;
    const match = faqs.find((f) => f.a && f.q.toLowerCase().split(" ").some((w) => w.length > 4 && text.toLowerCase().includes(w)));
    setMessages((m) => [...m, { from: "me", text }, { from: "help", text: match ? `${match.a} (Demo: answers come from the help list; nobody reads this chat.)` : "Thanks. In the live app a person takes over from here. This is a demo, so nobody reads this chat." }]);
    setDraft("");
  };
  return (
    <>
      <Inp
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search help, like refund or OTP"
        aria-label="Search help"
        type="search"
        enterKeyHint="search"
        style={{ height: 48, gap: 8, marginTop: 4 }}
        pre={<Icon name="search" size={20} />}
      />
      <p style={{ fontWeight: 600, marginTop: 16 }}>Common questions</p>
      <div style={{ marginTop: 6 }}>
        {!list.length && <p className="muted" style={{ padding: "12px 0" }}>Nothing matches “{query}”. Try the chat below.</p>}
        {list.map((f, i) =>
          f.href ? (
            <Link key={f.q} style={rowStyle} href={f.href} transitionTypes={["nav-forward"]}>
              <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>{f.q}</span>
            </Link>
          ) : (
            <div key={f.q} style={{ borderBottom: i === list.length - 1 ? 0 : "1px solid #dfe3dc" }}>
              <button type="button" className="shop-plain" aria-expanded={open === f.q} onClick={() => setOpen(open === f.q ? null : f.q)} style={{ ...rowStyle, borderBottom: 0, width: "100%" }}>
                <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>{f.q}</span>
                <span aria-hidden>{open === f.q ? "−" : "+"}</span>
              </button>
              {open === f.q && (
                <p style={{ fontSize: 15, lineHeight: 1.5, paddingBottom: 12 }} className="muted">
                  {f.a}
                </p>
              )}
            </div>
          )
        )}
      </div>
      <p style={{ fontWeight: 600, marginTop: 16 }}>Your tickets</p>
      <div style={{ marginTop: 6 }}>
        {remote && <SyncedTickets />}
        {!remote && loaded && !profile.tickets.length && <p className="muted" style={{ padding: "8px 0", fontSize: 15 }}>No tickets. Report a problem from any order and it shows here.</p>}
        {!remote && profile.tickets.map((t) => (
          <div key={t.id} style={{ ...rowStyle, borderBottom: 0 }}>
            <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
              {t.id} {t.subject}
              <br />
              <span className="muted" style={{ fontSize: 14 }}>
                {t.shop}, sent {dayMonth(t.at)} {time(t.at)}
              </span>
            </span>
            <span className="chip wait">Open</span>
          </div>
        ))}
      </div>
      <DockPortal>
        <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={() => setChat(true)}>
          <Icon name="chat" size={20} />
          Chat with support
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
          An assistant answers first; a person takes over any time you ask.
        </p>
      </DockPortal>
      <Sheet open={chat} onClose={() => setChat(false)} label="Chat with support">
        <p className="d" style={{ fontSize: 24 }}>
          Support
        </p>
        <div style={{ display: "grid", gap: 8, marginTop: 12, maxHeight: "40dvh", overflowY: "auto" }} aria-live="polite">
          {messages.map((m, i) => (
            <p key={i} style={{ justifySelf: m.from === "me" ? "end" : "start", maxWidth: "85%", padding: "10px 12px", borderRadius: 12, fontSize: 15, background: m.from === "me" ? "#000" : "#f2f4f0", color: m.from === "me" ? "#fff" : "#000" }}>
              {m.text}
            </p>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }} data-enter="native">
          <Inp value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), ask())} placeholder="Type your question" aria-label="Your message" data-autofocus />
          <button type="button" className="btn signal" onClick={ask}>
            Send
          </button>
        </div>
      </Sheet>
    </>
  );
}

