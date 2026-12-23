"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useClient, useNow, useSnapshot } from "@/features/sync/react";
import { inr, phone as fmtPhone, plural, time } from "@/features/sync/format";
import { dayHours } from "@/features/hours";
import { LATER_TODAY_MS, UTR_PATTERN, cleanPhone, gstRateOf, isService, istDay, phonePattern, type Order, type OrderType, type Shop, type World } from "@/features/sync/model";
import { offerAmount, offerWords, shownOffer } from "@/features/sync/offers";
import { Act, Icon, Inp, Otp, Qr, Seg, Tick, toast } from "@/ui/vm";
import { codesByEmail, confirmCode, deleteAccount, signedInPhone, useAccount, useCodeRoutes, useFollow } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { demoDocument } from "@/features/sync/demo-scope";
import { cartType, istDayOf, linesText, minutesOfDayIST, orderByKey, orderKey, orderTypes, parseHours, quote, shortDate, typePhrase, atIST } from "./data";
import { claimPaid, doneHref, placeOrder, useSignedIn, useSignInFirst } from "./hooks";
import { Arrive, FieldError, Skeleton, Stepper } from "./kit";
import { FoodMark } from "./shop-page";
import { codeTarget, getShopState, sendCode, setAfterSignIn, setCart, setCheckout, setQty, takeAfterSignIn, update, useShopState, type Purpose } from "./store";
import { billing } from "@/features/billing/client";
import { typedMobile } from "@/screens/join/parts/checks";

const back = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" } as const;

function Header({ href, title }: { href: string; title: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <Link aria-label="Back" style={back} href={href} transitionTypes={["nav-back"]}>
        <Icon name="back" />
      </Link>
      <p className="d" style={{ fontSize: 26, flex: 1 }}>
        {title}
      </p>
    </div>
  );
}

export function Empty({ title, text, href = "/shops", action = "Find a shop" }: { title: string; text: string; href?: string; action?: string }) {
  return (
    <div style={{ marginTop: 24 }}>
      <img src="/clay/shopping_cart.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72 }} />
      <h1 className="d" style={{ fontSize: 30, marginTop: 14 }}>
        {title}
      </h1>
      <p style={{ fontSize: 16, marginTop: 8 }}>{text}</p>
      <Link className="btn signal lg" style={{ width: "100%", marginTop: 18 }} href={href} transitionTypes={["nav-forward"]}>
        {action}
      </Link>
    </div>
  );
}

/** The cart's shop, priced; or the order being paid for. */
function useTarget(orderParam?: string) {
  const snap = useSnapshot();
  const state = useShopState();
  const world = snap.world;
  // Real data: the cart's menu, the customer's orders and an order named by its tracking key.
  const followed = useFollow({ mine: true, shops: state.cart.shopId ? [state.cart.shopId] : [], tokens: orderParam && !orderParam.startsWith("o_") ? [orderParam] : [] });
  const ready = snap.ready && state.loaded && followed;
  const heldKey = orderParam ?? state.checkout.held ?? "";
  const order = heldKey ? orderByKey(world, heldKey) : null;
  const usable = order && order.pay === "PENDING" && order.status !== "CANCELLED" ? order : null;
  const shop = usable ? world.shops[usable.shopId] : state.cart.shopId ? world.shops[state.cart.shopId] : null;
  const cart = state.cart;
  const q = shop && !usable && cart.shopId === shop.id && cart.lines.length ? quote(world, shop, cart.lines, cartType(shop, cart.type), cart.offerCode, cleanPhone(state.checkout.phone)) : null;
  return { ready, world, shop: shop ?? null, order: usable, q, cart, checkout: state.checkout, profile: state.profile };
}

function whenText(shop: Shop, cart: { slot: number | null; later: number | null; queue: boolean; type: OrderType | null }, now: number) {
  if (isService(shop.kind)) return cart.queue ? "today's queue" : cart.slot ? `${shortDate(cart.slot)}, ${time(cart.slot)}` : "a time to choose";
  void now;
  return cart.later ? `${typePhrase(cartType(shop, cart.type))} at ${time(cart.later)}` : `${typePhrase(cartType(shop, cart.type))} now`;
}

// ---------- C05 Cart ----------

export function CartScreen() {
  const { ready, world, shop, q, cart } = useTarget();
  const now = useNow(30_000);
  const [picking, setPicking] = useState(false);
  if (!ready) return <Skeleton h={240} style={{ marginTop: 20 }} />;
  if (!shop || !q || !q.count) return <Empty title="Your cart is empty" text="Pick a shop and add something. Your cart stays here even if you close this page." />;
  const service = isService(shop.kind);
  const types = orderTypes(shop);
  const type = cartType(shop, cart.type);
  const today = istDay(now);
  const offer = shownOffer(world.offers, shop.id, today);
  const prepAt = now + shop.prepMinutes * 60_000;
  const laterOptions = (() => {
    // The owner can turn orders for later off (B42); they go up to 3 hours ahead, within today's hours.
    if (!now || shop.laterToday === false) return [] as number[];
    const day = istDayOf(now);
    const earliest = minutesOfDayIST(prepAt) + 15;
    const out: number[] = [];
    for (const r of parseHours(dayHours(shop, now))) for (let m = Math.ceil(Math.max(r.from, earliest) / 15) * 15; m <= r.to - 15; m += 15) out.push(atIST(day, m));
    return out.filter((at) => at - now <= LATER_TODAY_MS);
  })();
  return (
    <>
      <Header href={service ? `/s/${shop.slug}/book` : `/s/${shop.slug}`} title={service ? "Your booking" : "Your order"} />
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        {shop.name}, {shop.area}
      </p>
      <div style={{ marginTop: 8 }}>
        <AnimatePresence initial={false}>
          {q.lines.map((l) => (
            <Arrive key={l.item.id} id={l.item.id}>
              <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0", borderBottom: "1px solid #dfe3dc" }}>
                <FoodMark item={l.item} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: 600 }}>{l.item.name}</span>
                  {l.note && (
                    <span className="muted" style={{ display: "block", fontSize: 13 }}>
                      {l.note}
                    </span>
                  )}
                  {l.problem && (
                    <span role="alert" style={{ display: "block", fontSize: 13, color: "#c21f1f", fontWeight: 600 }}>
                      {l.problem}
                    </span>
                  )}
                </span>
                {service ? (
                  <Act style={{ fontWeight: 600, fontSize: 14 }} onClick={() => setCart((c) => ({ lines: c.lines.filter((x) => x.itemId !== l.item.id) }))}>
                    Remove
                  </Act>
                ) : (
                  <Stepper size="sm" value={l.qty} name={l.item.name} max={l.item.stock ?? 50} onChange={(n) => setQty(shop.id, l.item.id, n)} />
                )}
                <span className="num" style={{ width: 60, textAlign: "right", fontSize: 17 }}>
                  {inr(l.amount)}
                </span>
              </div>
            </Arrive>
          ))}
        </AnimatePresence>
      </div>
      {service ? (
        <p style={{ fontSize: 15, marginTop: 16 }}>
          {cart.queue ? "Today's queue" : cart.slot ? `${shortDate(cart.slot)}, ${time(cart.slot)}` : "No time chosen yet"}.{" "}
          <Link href={`/s/${shop.slug}/book`} transitionTypes={["nav-back"]} style={{ fontWeight: 600 }}>
            Change
          </Link>
        </p>
      ) : (
        <>
          {types.length === 1 && types[0].type !== "PICKUP" && (
            <p style={{ fontSize: 15, marginTop: 18 }}>
              <b style={{ fontWeight: 600 }}>{types[0].label}</b>
              <span className="muted">, the only way {shop.name} takes orders right now</span>
            </p>
          )}
          {types.length > 1 && (
            <>
              <p style={{ fontWeight: 600, fontSize: 15, marginTop: 18 }}>How do you want it?</p>
              <Seg
                label="Order type"
                index={Math.max(0, types.findIndex((t) => t.type === type))}
                onChange={(i) => setCart({ type: types[i].type })}
                style={{ display: "grid", gridTemplateColumns: `repeat(${types.length}, 1fr)`, gap: 4, padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 8 }}
                onStyle={{ height: 40, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 7, background: "#fff", fontWeight: 600, boxShadow: "0 8px 18px -12px rgba(0,0,0,.28)" }}
                offStyle={{ height: 40, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 7, color: "#5b6259", fontWeight: 600, background: "transparent" }}
                items={types.map((t) => (
                  <Fragment key={t.type}>{t.label}</Fragment>
                ))}
              />
            </>
          )}
          <p style={{ fontWeight: 600, fontSize: 15, marginTop: 16 }}>When?</p>
          <div role="radiogroup" aria-label="When" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            <button type="button" role="radio" aria-checked={!cart.later} className="shop-plain" onClick={() => (setCart({ later: null }), setPicking(false))} style={{ border: !cart.later ? "2px solid #000" : "1px solid #dfe3dc", borderRadius: 10, padding: "10px 12px" }}>
              <b>Now</b>
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                Ready about {now ? time(prepAt) : "soon"}
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!!cart.later}
              className="shop-plain"
              disabled={!laterOptions.length}
              onClick={() => {
                setPicking(true);
                if (!cart.later && laterOptions[0]) setCart({ later: laterOptions[0] });
              }}
              style={{ border: cart.later ? "2px solid #000" : "1px solid #dfe3dc", borderRadius: 10, padding: "10px 12px", opacity: laterOptions.length ? 1 : 0.5 }}
            >
              <b>Later today</b>
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                {cart.later ? time(cart.later) : laterOptions.length ? "Pick a time" : shop.laterToday === false ? "Not taken here" : "Closing soon"}
              </span>
            </button>
          </div>
          {(picking || cart.later) && laterOptions.length > 0 && (
            <label className="lbl" style={{ marginTop: 10 }}>
              Ready at
              <span className="inp">
                <select value={cart.later ?? ""} onChange={(e) => setCart({ later: Number(e.target.value) })} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
                  {laterOptions.map((t) => (
                    <option key={t} value={t}>
                      {time(t)}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          )}
        </>
      )}
      {(cart.offerCode || offer) && (
        <div className="panel" style={{ marginTop: 16, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
          {cart.offerCode ? (
            <>
              <span className={`chip ${q.offerError ? "bad" : "ok"}`}>{cart.offerCode}</span>
              <span style={{ flex: 1 }} role={q.offerError ? "alert" : undefined}>
                {q.offerError ?? (q.offer ? `${offerAmount(q.offer)} applied` : "")}
              </span>
              <Act style={{ fontWeight: 600 }} onClick={() => setCart({ offerCode: "" })}>
                Remove
              </Act>
            </>
          ) : offer ? (
            <>
              <span style={{ flex: 1 }}>
                <b>{offer.code}</b>: {offerWords(offer, today)}
              </span>
              <Act style={{ fontWeight: 600 }} onClick={() => setCart({ offerCode: offer.code })}>
                Apply
              </Act>
            </>
          ) : null}
        </div>
      )}
      <Totals shop={shop} q={q} />
    </>
  );
}

function Totals({ shop, q }: { shop: Shop; q: NonNullable<ReturnType<typeof useTarget>["q"]> }) {
  const row = { display: "flex", justifyContent: "space-between", gap: 12 } as const;
  return (
    <div style={{ marginTop: 14, display: "grid", gap: 6, fontSize: 15 }}>
      <p style={row}>
        <span>Item total</span>
        <span className="num" style={{ fontSize: 17 }}>
          {inr(q.subtotal)}
        </span>
      </p>
      {q.discount > 0 && (
        <p style={row} className="leaf">
          <span>Offer {q.offerCode}</span>
          <span className="num" style={{ fontSize: 17 }}>
            {inr(-q.discount)}
          </span>
        </p>
      )}
      {q.gst > 0 && (
        <p style={row}>
          <span>
            GST {gstRateOf(shop) / 100}% (GSTIN {shop.gstin})
          </span>
          <span className="num" style={{ fontSize: 17 }}>
            {inr(q.gst)}
          </span>
        </p>
      )}
      {q.deliveryFee > 0 && (
        <p style={row}>
          <span>Delivery</span>
          <span className="num" style={{ fontSize: 17 }}>
            {inr(q.deliveryFee)}
          </span>
        </p>
      )}
      {q.platformFee > 0 && (
        <p style={row}>
          <span>
            Handling fee
            <span className="muted" style={{ display: "block", fontSize: 13 }}>
              For VyapaarMate, which runs this ordering. The shop&apos;s prices stay the same
            </span>
          </span>
          <span className="num" style={{ fontSize: 17 }}>
            {inr(q.platformFee)}
          </span>
        </p>
      )}
      <p style={{ ...row, borderTop: "2px solid #000", paddingTop: 8, marginTop: 4, fontWeight: 600 }}>
        <span>To pay</span>
        <span className="num" style={{ fontSize: 22 }}>
          {inr(q.total)}
        </span>
      </p>
    </div>
  );
}

export function CartDock() {
  const router = useRouter();
  const { shop, q } = useTarget();
  const signedIn = useSignedIn();
  const now = useNow(30_000);
  if (!shop || !q || !q.count) return null;
  const closed = !shop.open || shop.status !== "APPROVED";
  const service = isService(shop.kind);
  const { cart } = getShopState();
  const needsTime = service && !cart.queue && (!cart.slot || cart.slot < now);
  const blocked = closed ? `${shop.name} is closed right now.` : q.problem ?? (q.offerError ? "Remove the offer code to continue." : needsTime ? "Choose a time first." : null);
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {blocked && (
        <p className="field-error" role="alert" style={{ textAlign: "center" }}>
          {blocked}
        </p>
      )}
      <button
        type="button"
        className="btn signal lg"
        disabled={!!blocked}
        onClick={() => {
          // Orders belong to an account: a guest signs in or creates one, then comes back here.
          if (signedIn === false) setAfterSignIn("/checkout");
          router.push(signedIn === false ? "/signin" : "/checkout", { transitionTypes: ["nav-forward"] });
        }}
      >
        {signedIn === false ? "Sign in to continue" : "Continue"}
      </button>
    </div>
  );
}

// ---------- C06 Your details ----------

type Errors = Partial<Record<"name" | "phone" | "email" | "address" | "adult", string>>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function checkDetails(v: { name: string; phone: string; email?: string; address: string; adult: boolean }, delivery: boolean, needEmail: boolean): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 2) e.name = "Add your name so the shop knows whose order it is.";
  const p = cleanPhone(v.phone);
  if (!p) e.phone = "Enter your mobile number.";
  else if (!phonePattern.test(p)) e.phone = p.length !== 10 ? "Enter a 10-digit Indian mobile number." : "Indian mobile numbers start with 6, 7, 8 or 9.";
  if (needEmail && !emailPattern.test((v.email ?? "").trim())) e.email = (v.email ?? "").trim() ? "Enter an email address like name@gmail.com." : "Enter your email. We send the code there.";
  if (delivery && v.address.trim().length < 10) e.address = "Add the full address: house, street and area.";
  if (!v.adult) e.adult = "You need to be 18 or older to order.";
  return e;
}

export function DetailsForm() {
  const router = useRouter();
  const { ready, shop, q, cart, checkout, profile } = useTarget();
  // Phone codes off (no WhatsApp yet): the code goes to an email, and the number is for the shop to call.
  const routes = useCodeRoutes();
  const { account } = useAccount();
  const emailCodes = codesByEmail(routes);
  const needEmail = emailCodes && !account;
  const waiting = useSignInFirst(true, "/checkout");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const filled = useRef(false);
  useEffect(() => {
    if (!ready || filled.current) return;
    filled.current = true;
    const c = getShopState().checkout;
    const p = getShopState().profile;
    if (!c.name && p.name) setCheckout({ name: p.name });
    if (!c.phone && (p.verified || p.phone)) setCheckout({ phone: typedMobile(p.verified || p.phone) });
    if (p.signedIn && !c.adult) setCheckout({ adult: true });
  }, [ready]);
  if (!ready) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  if (!shop || !q || !q.count) return <Empty title="Nothing to check out" text="Your cart is empty. Add something from a shop first." />;
  if (waiting) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  const delivery = cartType(shop, cart.type) === "DELIVERY";
  const errors = checkDetails(checkout, delivery, needEmail);
  const show = (k: keyof Errors) => ((tried || touched[k]) && errors[k]) || null;
  const submit = () => {
    if (syncMode() === "remote" && !routes) return;
    setTried(true);
    const first = (["name", "phone", "email", "address", "adult"] as const).find((k) => errors[k]);
    if (first) {
      refs.current[first]?.focus();
      return;
    }
    const phone = cleanPhone(checkout.phone);
    setCheckout({ phone, name: checkout.name.trim() });
    if (emailCodes && account) {
      router.push("/checkout/pay", { transitionTypes: ["nav-forward"] });
      return;
    }
    if (needEmail) {
      const email = (checkout.email ?? "").trim().toLowerCase();
      setCheckout({ email });
      sendCode(email, "checkout", { name: checkout.name.trim() });
      router.push("/checkout/verify", { transitionTypes: ["nav-forward"] });
      return;
    }
    const checked = profile.verified === phone && (syncMode() !== "remote" || signedInPhone() === phone);
    // The demo sends no codes: its visitor is already signed in as a sample customer
    if (checked || demoDocument) {
      if (checked) toast("This number is already checked on this phone", { tone: "ok" });
      router.push("/checkout/pay", { transitionTypes: ["nav-forward"] });
      return;
    }
    sendCode(phone, "checkout");
    router.push("/checkout/verify", { transitionTypes: ["nav-forward"] });
  };
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  return (
    <div data-form>
      <Header href="/cart" title="Your details" />
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        So {shop.name} knows whose {isService(shop.kind) ? "booking" : "order"} it is.
      </p>
      <div style={{ display: "grid", gap: 14, marginTop: 18 }}>
        <label className="lbl">
          Your name
          <Inp
            ref={(el) => {
              refs.current.name = el as HTMLInputElement;
            }}
            value={checkout.name}
            onChange={(e) => setCheckout({ name: e.target.value })}
            onBlur={blur("name")}
            autoComplete="name"
            invalid={!!show("name")}
            aria-describedby="err-name"
          />
          <FieldError id="err-name">{show("name")}</FieldError>
        </label>
        <label className="lbl">
          Mobile number
          <Inp
            ref={(el) => {
              refs.current.phone = el as HTMLInputElement;
            }}
            value={checkout.phone}
            onChange={(e) => setCheckout({ phone: typedMobile(e.target.value) })}
            onBlur={blur("phone")}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="98765 43210"
            invalid={!!show("phone")}
            aria-describedby="err-phone hint-phone"
            pre={
              <span className="muted" style={{ marginRight: 8 }}>
                +91
              </span>
            }
          />
          <FieldError id="err-phone">{show("phone")}</FieldError>
          <span className="hint" id="hint-phone">
            {emailCodes || demoDocument ? `${shop.name} calls this number if they need to.` : "We send a one-time code to check it is yours."}
          </span>
        </label>
        {needEmail && (
          <label className="lbl">
            Email
            <Inp
              ref={(el) => {
                refs.current.email = el as HTMLInputElement;
              }}
              value={checkout.email ?? ""}
              onChange={(e) => setCheckout({ email: e.target.value })}
              onBlur={blur("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name@gmail.com"
              invalid={!!show("email")}
              aria-describedby="err-email hint-email"
            />
            <FieldError id="err-email">{show("email")}</FieldError>
            <span className="hint" id="hint-email">
              We send a one-time code here to check it is yours.
            </span>
          </label>
        )}
        {delivery && (
          <label className="lbl">
            Delivery address
            <Inp
              ref={(el) => {
                refs.current.address = el as HTMLInputElement;
              }}
              value={checkout.address}
              onChange={(e) => setCheckout({ address: e.target.value })}
              onBlur={blur("address")}
              autoComplete="street-address"
              placeholder="House, street, area"
              invalid={!!show("address")}
              aria-describedby="err-address"
            />
            <FieldError id="err-address">{show("address")}</FieldError>
          </label>
        )}
        <label className="lbl">
          Note for the shop (optional)
          <Inp value={checkout.note} maxLength={160} onChange={(e) => setCheckout({ note: e.target.value })} placeholder="For example, less oil" type="text" />
        </label>
      </div>
      <div style={{ display: "grid", gap: 14, marginTop: 22 }}>
        <Tick on={checkout.updates} onChange={(on) => setCheckout({ updates: on })}>
          Send me {isService(shop.kind) ? "booking" : "order"} updates on WhatsApp from <b>{shop.name}</b>, such as when my {isService(shop.kind) ? "booking is confirmed" : "order is ready"}.
        </Tick>
        <Tick on={checkout.offers} onChange={(on) => setCheckout({ offers: on })}>
          Also send me offers from {shop.name} on WhatsApp. I can stop them anytime.
        </Tick>
        <div>
          <span
            ref={(el) => {
              refs.current.adult = el?.querySelector("input") ?? null;
            }}
          >
            <Tick on={checkout.adult} onChange={(on) => (setCheckout({ adult: on }), setTouched((t) => ({ ...t, adult: true })))}>
              I am 18 or older.
            </Tick>
          </span>
          <FieldError id="err-adult">{show("adult")}</FieldError>
        </div>
      </div>
      <p style={{ fontSize: 14, marginTop: 16 }} className="muted">
        Read{" "}
        <Link style={{ fontWeight: 600 }} href="/legal" transitionTypes={["nav-forward"]}>
          how your number is used
        </Link>{" "}
        (English, తెలుగు, ಕನ್ನಡ, हिन्दी). {shop.name} decides how its customer list is used; VyapaarMate only stores it for them.
      </p>
      <button type="button" data-submit hidden onClick={submit} />
      <DockPortal>
        <button type="button" className="btn signal lg" onClick={submit}>
          {demoDocument || (emailCodes && account) || (profile.verified && profile.verified === cleanPhone(checkout.phone) && (syncMode() !== "remote" || signedInPhone() === profile.verified)) ? "Continue to payment" : "Send code"}
        </button>
      </DockPortal>
    </div>
  );
}

/**
 * Puts a page's main button into the screen's dock (the dock stays above the phone keyboard).
 * The screen file renders the slot: <PhoneScreen bottom={<DockSlot />}>.
 */
function DockPortal({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const slots = document.querySelectorAll<HTMLElement>("[data-dock-slot]");
    const node = slots[slots.length - 1] ?? null;
    const t = window.setTimeout(() => setEl(node), 0);
    return () => window.clearTimeout(t);
  }, []);
  if (!el) return null;
  return <PortalInto el={el}>{children}</PortalInto>;
}

function PortalInto({ el, children }: { el: HTMLElement; children: React.ReactNode }) {
  return createPortal(children, el);
}
export { DockPortal };

/** Where DockPortal puts the page's main buttons. */
export function DockSlot() {
  return <div data-dock-slot style={{ display: "grid", gap: 8 }} />;
}

// ---------- C07 Verify phone (checkout, sign in, create account, delete) ----------

const changeHref: Record<Purpose, string> = { checkout: "/checkout", signin: "/signin", signup: "/signup", delete: "/me/delete" };

export function VerifyCode() {
  const router = useRouter();
  const snap = useSnapshot();
  const { verify, loaded } = useShopState();
  const now = useNow(1_000);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!loaded) return <Skeleton h={200} style={{ marginTop: 20 }} />;
  if (!verify) {
    return (
      <>
        <Link aria-label="Back" style={back} href="/signin" transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <h1 className="d" style={{ fontSize: 36, marginTop: 16 }}>
          Enter the code
        </h1>
        <p style={{ fontSize: 16, marginTop: 10 }}>No code is waiting. Start again with your number.</p>
        <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
          <Link className="btn signal lg" href="/signin" transitionTypes={["nav-forward"]}>
            Sign in with your phone
          </Link>
          <Link className="btn out lg" href="/cart" transitionTypes={["nav-forward"]}>
            Go to your cart
          </Link>
        </div>
      </>
    );
  }
  const left = Math.max(0, 30 - Math.floor((now - verify.sentAt) / 1000));
  const remote = syncMode() === "remote";
  const finish = (value: string) => {
    if (value.length < 6) {
      setError("Enter all 6 digits of the code.");
      return;
    }
    if (remote) {
      if (busy) return;
      if (!verify.otpId) {
        setError(verify.error ?? "The code is still on its way. Wait a moment, or send a new one.");
        return;
      }
      setBusy(true);
      const sent = verify.byEmail
        ? { otpId: verify.otpId, email: verify.email, code: value, purpose: "customer" as const, name: verify.name }
        : { otpId: verify.otpId, phone: verify.phone, code: value, purpose: "customer" as const, name: verify.name, email: verify.email || undefined };
      confirmCode(sent)
        .then(async ({ account }) => {
          if (verify.purpose === "delete") await deleteAccount();
          setBusy(false);
          signedIn(account.name, account);
        })
        .catch((failure: Error) => {
          setBusy(false);
          setError(failure.message);
          setRound((r) => r + 1);
          setCode("");
        });
      return;
    }
    if (value !== verify.code) {
      setError("That code doesn't match. Check the message and try again.");
      setRound((r) => r + 1);
      setCode("");
      return;
    }
    setError(null);
    const known = Object.values(snap.world.customers).find((c) => c.phone === verify.phone);
    signedIn(known?.name ?? "");
  };
  const signedIn = (knownName: string, account?: { phone: string | null; email: string | null }) => {
    if (verify.purpose === "delete") {
      update((s) => ({ verify: null, profile: { ...s.profile, signedIn: false, name: "", phone: "", email: "", verified: "", saved: [], mine: [], consent: {}, consentLog: [], requests: [], tickets: [], ratings: {} } }));
      toast("Your account is deleted. Shops keep bills for past orders, without your login.", { tone: "ok", ms: 5000 });
      router.push("/shops", { transitionTypes: ["nav-forward"] });
      return;
    }
    const name = verify.name || getShopState().profile.name || getShopState().checkout.name || knownName || "";
    update((s) => ({
      verify: null,
      // Signed in with an email code: no phone is checked until the account has one.
      profile: account
        ? { ...s.profile, signedIn: true, verified: account.phone ?? "", phone: account.phone ?? s.profile.phone, name: name || s.profile.name, email: account.email ?? verify.email ?? s.profile.email }
        : { ...s.profile, signedIn: true, verified: verify.phone, phone: verify.phone, name: name || s.profile.name, email: verify.email ?? s.profile.email }
    }));
    if (verify.purpose === "checkout") {
      router.push("/checkout/pay", { transitionTypes: ["nav-forward"] });
    } else {
      toast(verify.purpose === "signup" ? "Account created" : `Signed in${name ? ` as ${name}` : ""}`, { tone: "ok" });
      router.push(takeAfterSignIn() ?? "/shops", { transitionTypes: ["nav-forward"] });
    }
  };
  return (
    <div>
      <Link aria-label="Back" style={back} href={changeHref[verify.purpose]} transitionTypes={["nav-back"]}>
        <Icon name="back" />
      </Link>
      <h1 className="d" style={{ fontSize: 36, marginTop: 16 }}>
        Enter the code
      </h1>
      {verify.byEmail ? (
        <p style={{ fontSize: 16, marginTop: 10 }}>
          {verify.error ? "No code was sent to" : "We sent a 6-digit code to"} <b style={{ overflowWrap: "anywhere" }}>{verify.email}</b>. {!verify.error && "Check the spam folder too. "}
          <Link style={{ fontWeight: 600 }} href={changeHref[verify.purpose]} transitionTypes={["nav-back"]}>
            Change email
          </Link>
        </p>
      ) : (
        <p style={{ fontSize: 16, marginTop: 10 }}>
          {verify.error ? "No code was sent to" : "We sent a 6-digit code to"} <b>{fmtPhone(verify.phone)}</b>{verify.error ? ". " : " on WhatsApp. "}
          <Link style={{ fontWeight: 600 }} href={changeHref[verify.purpose]} transitionTypes={["nav-back"]}>
            Change number
          </Link>
        </p>
      )}
      <Otp key={round} length={6} height={60} fontSize={30} label="6-digit code" style={{ marginTop: 28 }} error={!!error} onChange={(v) => (setCode(v), error && v.length < 6 && setError(null))} onComplete={finish} />
      <FieldError id="err-code">{error}</FieldError>
      <p className="muted" style={{ fontSize: 15, marginTop: 16 }} aria-live="polite">
        {left > 0 ? (
          <>
            Resend the code in{" "}
            <span className="num" style={{ fontSize: 17, color: "#000" }}>
              0:{String(left).padStart(2, "0")}
            </span>
          </>
        ) : (
          <Act
            style={{ fontWeight: 600, color: "#000" }}
            onClick={() => {
              sendCode(codeTarget(verify), verify.purpose, { name: verify.name, email: verify.email });
              setRound((r) => r + 1);
              setError(null);
              toast("A new code is on its way", { tone: "ok" });
            }}
          >
            Send a new code
          </Act>
        )}
      </p>
      {remote ? (
        <>
          {verify.error && (
            <p className="field-error" role="alert" style={{ marginTop: 10 }}>
              {verify.error}
            </p>
          )}
          {verify.devCode && (
            <p className="panel" style={{ marginTop: 14, padding: "10px 14px", fontSize: 14, background: "#e5f0fb", color: "#0b5cad" }}>
              Testing: your code is <b className="num" style={{ fontSize: 16 }}>{verify.devCode}</b>.
            </p>
          )}
        </>
      ) : (
        <p className="panel" style={{ marginTop: 14, padding: "10px 14px", fontSize: 14, background: "#e5f0fb", color: "#0b5cad" }}>
          Demo: no message is sent. Your code is <b className="num" style={{ fontSize: 16 }}>{verify.code}</b>.
        </p>
      )}
      <div className="panel" style={{ marginTop: 14, padding: "14px 16px", fontSize: 14, lineHeight: 1.5 }}>
        {verify.purpose === "delete"
          ? "Entering the code deletes your account on this phone and every other device."
          : verify.byEmail
            ? "You only do this once on this phone. It keeps your orders safe, because only you can open them."
            : "You only do this once on this phone. It keeps your order history safe, because nobody else can order with your number."}
      </div>
      <DockPortal>
        <button type="button" className={`btn ${verify.purpose === "delete" ? "danger" : "signal"} lg${busy ? " busy" : ""}`} aria-busy={busy} onClick={() => finish(code)}>
          {verify.purpose === "delete" ? "Delete my account" : verify.purpose === "checkout" ? "Verify and continue" : "Verify"}
        </button>
      </DockPortal>
    </div>
  );
}

// ---------- C08 Pay ----------

function summary(world: World, shop: Shop, target: { order: Order | null; q: ReturnType<typeof useTarget>["q"]; cart: ReturnType<typeof useTarget>["cart"] }, now: number) {
  if (target.order) {
    const o = target.order;
    return `${isService(shop.kind) ? "Booking" : "Order"} #${o.token}, ${linesText(o.lines, 2)}`;
  }
  const q = target.q;
  if (!q) return "";
  return isService(shop.kind) ? `${q.lines.map((l) => l.item.name).join(", ")}, ${whenText(shop, target.cart, now)}` : `Order of ${plural(q.count, "item")}, ${whenText(shop, target.cart, now)}`;
}

/** Whether this customer can choose to pay at the counter here, and why not (the server decides too). */
function useCounterPay(shop: Shop | null, amount: number, phone: string, world: World) {
  const [record, setRecord] = useState<{ verified: boolean; payAtCounter: boolean; strikes: number } | null>(null);
  useEffect(() => {
    if (syncMode() !== "remote") return;
    let live = true;
    fetch("/api/v2/trust", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d && setRecord(d as { verified: boolean; payAtCounter: boolean; strikes: number }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!shop) return { ok: false, why: "" };
  const verb = isService(shop.kind) ? "book" : "order";
  if (shop.counterPay === "off") return { ok: false, why: `${shop.name} takes payment when you ${verb}` };
  if (shop.counterPay === "known") {
    const regular = Object.values(world.customers).some((c) => c.shopId === shop.id && c.phone === cleanPhone(phone) && c.spent > 0);
    if (!regular) return { ok: false, why: `${shop.name} asks first-time customers to pay when they ${verb}` };
  }
  if (shop.counterMax && amount > shop.counterMax) return { ok: false, why: `Above ${inr(shop.counterMax)}, ${shop.name} takes payment when you ${verb}` };
  // Signed in with an email code: the number on the order was typed, not checked.
  if (shop.kind !== "clinic" && record && !record.verified) return { ok: false, why: "Paying at the counter needs a phone number checked with a code" };
  if (shop.kind !== "clinic" && record && !record.payAtCounter) return { ok: false, why: "Some recent orders weren't collected, so pay by UPI for now. Paying at the counter opens again after a few orders" };
  return { ok: true, why: "", warn: shop.kind !== "clinic" && record && record.strikes === 1 };
}

export function PayScreen({ orderParam }: { orderParam?: string }) {
  const router = useRouter();
  const client = useClient();
  const t = useTarget(orderParam);
  const now = useNow(30_000);
  const [busy, setBusy] = useState(false);
  const counterPay = useCounterPay(t.shop ?? null, t.order ? t.order.total : (t.q?.total ?? 0), t.checkout.phone, t.world);
  const waiting = useSignInFirst(!orderParam, "/checkout");
  if (!t.ready || waiting) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  const { shop, order, q, checkout } = t;
  if (!shop || (!order && !q?.count)) return <Empty title="Nothing to pay for" text="Your cart is empty and no order is waiting for payment." />;
  if (!order && (checkout.name.trim().length < 2 || !phonePattern.test(cleanPhone(checkout.phone)))) {
    return <Empty title="Add your details first" text="The shop needs your name and mobile number before you pay." href="/checkout" action="Add my details" />;
  }
  const amount = order ? order.total : (q?.total ?? 0);
  const suffix = order ? `?order=${orderKey(order)}` : "";
  const counter = shop.kind === "clinic" ? "Pay at the clinic" : shop.kind === "salon" ? "Pay at the salon" : "Pay at the counter";
  const payLater = () => {
    if (order) {
      router.push(doneHref(shop, orderKey(order), false), { transitionTypes: ["nav-forward"] });
      return;
    }
    setBusy(true);
    const queue = t.cart.queue;
    const r = placeOrder(client, shop, t.cart, "CASH", false);
    setBusy(false);
    if (r.ok) router.push(doneHref(shop, r.key, queue), { transitionTypes: ["nav-forward"] });
  };
  return (
    <>
      <Header href={order ? doneHref(shop, orderKey(order), false) : "/checkout"} title="Pay" />
      <div className="night" style={{ borderRadius: 18, padding: 20, marginTop: 12 }}>
        <p style={{ fontSize: 14, color: "#a6ada3" }}>You pay {shop.name}</p>
        <p className="num" style={{ fontSize: 56, lineHeight: 1, marginTop: 6 }}>
          {inr(amount)}
        </p>
        <p style={{ fontSize: 14, marginTop: 10 }}>{summary(t.world, shop, t, now)}</p>
        <hr style={{ border: 0, borderTop: "1px solid #262d25", margin: "14px 0" }} />
        <p style={{ fontSize: 14, display: "flex", gap: 8, alignItems: "center" }}>
          <Icon name="shield" size={18} />
          <span>
            To <b>{shop.upi}</b>, name checked: {shop.name}
          </span>
        </p>
      </div>
      <Link className="btn signal lg" style={{ width: "100%", marginTop: 18 }} href={`/checkout/waiting${suffix}`} transitionTypes={["nav-forward"]}>
        Pay with a UPI app
      </Link>
      <p className="muted" style={{ fontSize: 14, marginTop: 10, textAlign: "center" }}>
        Opens the UPI apps on your phone with the amount filled in.{" "}
        <Link href={`/checkout/waiting${suffix ? `${suffix}&` : "?"}via=qr`} transitionTypes={["nav-forward"]} style={{ fontWeight: 600, color: "#000" }}>
          Show a QR code instead
        </Link>
      </p>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 22 }}>
        <hr className="rule" style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 14 }}>
          or
        </span>
        <hr className="rule" style={{ flex: 1 }} />
      </div>
      {counterPay.ok || order ? (
        <>
          <button type="button" className={`btn out${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: 18 }} onClick={payLater}>
            {counter}
          </button>
          {!order && (
            <p className="muted" style={{ fontSize: 13, marginTop: 8, textAlign: "center" }}>
              {shop.kind === "clinic"
                ? "Can't come? Cancel from your booking, any time"
                : isService(shop.kind)
                  ? "Can't come? Cancel from your booking page. Bookings missed without cancelling stop paying at the counter for a while"
                  : `You can cancel until ${shop.name} accepts the order. Orders not collected stop paying at the counter for a while`}
              {"warn" in counterPay && counterPay.warn ? ". One recent order wasn't collected" : ""}
            </p>
          )}
        </>
      ) : (
        <p className="panel" style={{ marginTop: 18, padding: "12px 14px", fontSize: 14 }}>
          {counterPay.why}. Pay by UPI above
        </p>
      )}
      <div className="panel" style={{ marginTop: 22, padding: "14px 16px", fontSize: 14, lineHeight: 1.5 }}>
        <p>
          <b>Where your money goes:</b> straight to the shop&apos;s bank account through UPI. VyapaarMate never holds it.
        </p>
        <p style={{ marginTop: 8 }}>The shop confirms your payment when it arrives. If it fails, your bank returns the money, usually within a day.</p>
        {syncMode() !== "remote" && (
          <p style={{ marginTop: 8 }} className="muted">
            Demo: payments are simulated. No UPI app opens and no money moves.
          </p>
        )}
      </div>
    </>
  );
}

/** A UPI payment link (opens UPI apps on a phone; also the QR code's contents). */
function upiLink(shop: Shop, order: Order) {
  const params = new URLSearchParams({ pa: shop.upi, pn: shop.name, am: (order.total / 100).toFixed(2), cu: "INR", tn: `Order ${order.token} at ${shop.name}`, tr: order.publicToken });
  return `upi://pay?${params.toString()}`;
}

// ---------- C09 Waiting for payment ----------

export function WaitingScreen({ orderParam, via }: { orderParam?: string; via?: string }) {
  const router = useRouter();
  const client = useClient();
  const t = useTarget(orderParam);
  const done = useRef(false);
  const [utr, setUtr] = useState("");
  const [utrError, setUtrError] = useState<string | null>(null);
  const { ready, shop, order, q } = t;
  // A new order needs an account; nothing is placed while a guest is sent to sign in.
  const waiting = useSignInFirst(!orderParam, "/checkout");
  const valid = !waiting && ready && shop && (order || q?.count) && (order || phonePattern.test(cleanPhone(t.checkout.phone)));

  const succeed = () => {
    if (done.current || !shop) return;
    const s = getShopState();
    const target = orderParam ?? s.checkout.held;
    const held = target ? orderByKey(client.getSnapshot().world, target) : null;
    if (held && held.pay === "PENDING") {
      const ref = utr.replace(/\s+/g, "");
      if (ref && !UTR_PATTERN.test(ref)) {
        setUtrError("The UPI reference is 12 digits. Leave it empty if you can't find it");
        return;
      }
      done.current = true;
      const r = claimPaid(client, held.id, ref);
      if (!r.ok) done.current = false;
      if (r.ok) {
        // Real money: the shop's confirmation (not this tap) marks it paid; the order page shows when.
        toast(syncMode() === "remote" ? `Thanks. ${shop.name} confirms your ${inr(held.total)} when it reaches them.` : `${inr(held.total)} paid to ${shop.name}`, { tone: "ok", ms: syncMode() === "remote" ? 4500 : undefined });
        router.replace(doneHref(shop, orderKey(held), !held.slot && isService(shop.kind)), { transitionTypes: ["nav-forward"] });
      }
      return;
    }
    if (!s.cart.lines.length) return;
    done.current = true;
    const queue = s.cart.queue;
    const r = placeOrder(client, shop, s.cart, "UPI", true);
    if (r.ok) router.replace(doneHref(shop, r.key, queue), { transitionTypes: ["nav-forward"] });
    else done.current = false;
  };
  const succeedRef = useRef(succeed);
  useEffect(() => {
    succeedRef.current = succeed;
  });

  const remote = syncMode() === "remote";
  useEffect(() => {
    if (!valid || remote) return;
    const timer = window.setTimeout(() => succeedRef.current(), 4_500);
    return () => window.clearTimeout(timer);
  }, [valid, remote]);

  // Real money: the order goes to the shop now, unpaid; the customer pays the shop's UPI ID from
  // their own app, and this screen moves on when the shop confirms the money arrived.
  const placing = useRef(false);
  useEffect(() => {
    if (!remote || !valid || order || placing.current || !shop) return;
    placing.current = true;
    const r = placeOrder(client, shop, getShopState().cart, "UPI", false);
    if (!r.ok) {
      placing.current = false;
      return;
    }
    setCheckout({ held: r.id });
    router.replace(`/checkout/waiting?order=${encodeURIComponent(r.key)}${via === "qr" ? "&via=qr" : ""}`);
  }, [remote, valid, order, shop, client, router, via]);
  const opened = useRef(false);
  useEffect(() => {
    if (!remote || !order || !shop || via === "qr" || opened.current || order.claim) return;
    if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) return;
    opened.current = true;
    window.location.href = upiLink(shop, order);
  }, [remote, order, shop, via]);
  // `order` is only the unpaid order; once paid it drops out, so watch the order itself.
  const placedOrder = remote && orderParam ? orderByKey(t.world, orderParam) : null;
  const placedShop = placedOrder ? t.world.shops[placedOrder.shopId] : null;
  useEffect(() => {
    if (!placedOrder || !placedShop || placedOrder.pay !== "COMPLETED" || done.current) return;
    done.current = true;
    setCheckout({ held: null, failedAt: null });
    toast(`${inr(placedOrder.total)} paid to ${placedShop.name}`, { tone: "ok" });
    router.replace(doneHref(placedShop, orderKey(placedOrder), !placedOrder.slot && isService(placedShop.kind)), { transitionTypes: ["nav-forward"] });
  }, [placedOrder, placedShop, router]);

  if (!ready || waiting) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  if (!valid || !shop) return <Empty title="Nothing to pay for" text="Your cart is empty and no order is waiting for payment." />;
  const amount = order ? order.total : (q?.total ?? 0);

  const fail = () => {
    if (done.current) return;
    done.current = true;
    const s = getShopState();
    if (order) {
      setCheckout({ held: order.id, failedAt: Date.now() });
    } else {
      // The order waits at the counter, unpaid, while the customer tries again or pays there.
      const r = placeOrder(client, shop, s.cart, "CASH", false);
      if (!r.ok) {
        done.current = false;
        return;
      }
      setCheckout({ held: r.id, failedAt: Date.now() });
    }
    router.replace("/checkout/failed", { transitionTypes: ["nav-forward"] });
  };
  const payLater = () => {
    if (done.current) return;
    done.current = true;
    if (order) {
      router.replace(doneHref(shop, orderKey(order), false), { transitionTypes: ["nav-forward"] });
      return;
    }
    const s = getShopState();
    const queue = s.cart.queue;
    const r = placeOrder(client, shop, s.cart, "CASH", false);
    if (r.ok) router.replace(doneHref(shop, r.key, queue), { transitionTypes: ["nav-forward"] });
    else done.current = false;
  };
  const counter = shop.kind === "clinic" ? "Pay at the clinic instead" : shop.kind === "salon" ? "Pay at the salon instead" : "Pay at the counter instead";

  return (
    <>
      <Header href={order ? `/checkout/pay?order=${orderKey(order)}` : "/checkout/pay"} title="Pay" />
      <div className="night" style={{ borderRadius: 18, padding: 20, marginTop: 12, position: "relative" }}>
        <img src="/clay/hourglass_not_done.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, position: "absolute", right: 14, top: 18, transform: "rotate(-8deg)" }} />
        <p style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 15 }} role="status">
          <span className="live" />
          {via === "qr" ? "Waiting for the payment" : "Waiting for your UPI app"}
        </p>
        <p className="num" style={{ fontSize: 52, lineHeight: 1, marginTop: 12 }}>
          {inr(amount)}
        </p>
        <p style={{ fontSize: 14, color: "#a6ada3", marginTop: 8 }}>
          To {shop.upi}
          {order ? `, ${isService(shop.kind) ? "booking" : "order"} #${order.token}` : ""}
        </p>
      </div>
      {via === "qr" ? (
        <>
          <p className="d" style={{ fontSize: 24, marginTop: 22 }}>
            Scan with any UPI app
          </p>
          <div className="card" style={{ marginTop: 12, padding: 16, display: "grid", justifyItems: "center", gap: 8 }}>
            <div style={{ width: 200, maxWidth: "100%" }} aria-label={`UPI QR code for ${shop.upi}`} role="img">
              <Qr kind="pay" value={remote && order ? upiLink(shop, order) : undefined} />
            </div>
            <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
              {remote ? `Pays ${inr(amount)} to ${shop.upi}.` : "Demo QR: scanning it pays nobody."}
            </p>
          </div>
        </>
      ) : (
        <>
          <p className="d" style={{ fontSize: 24, marginTop: 22 }}>
            Finish in your UPI app
          </p>
          <ol style={{ margin: "10px 0 0", paddingLeft: 22, fontSize: 16, display: "grid", gap: 6 }}>
            <li>Check the name says {shop.name}</li>
            <li>Enter your UPI PIN</li>
            <li>Come back here</li>
          </ol>
        </>
      )}
      {remote && order && shop.autoConfirm ? <PayOnline orderId={order.id} orderKey={orderKey(order)} /> : null}
      {remote && order && (
        <label className="lbl" style={{ marginTop: 18 }}>
          UPI reference, if you have it
          <Inp
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            placeholder="12 digits, like 412345678901"
            value={utr}
            invalid={!!utrError}
            onChange={(e) => {
              setUtr(e.target.value.replace(/[^\d ]/g, ""));
              setUtrError(null);
            }}
          />
          {utrError ? <span className="field-error">{utrError}</span> : <span className="hint">In your UPI app, open this payment&apos;s details. It helps {shop.name} find your money fast</span>}
        </label>
      )}
      <div className="panel" style={{ padding: "14px 16px", marginTop: 18, fontSize: 14, lineHeight: 1.5, background: "#fff1d6", color: "#5c3d00" }}>
        <p style={{ display: "flex", gap: 10 }}>
          <Icon name="alert" size={18} />
          <span>
            <b>Don&apos;t pay twice.</b> If money left your account, tap I&apos;ve paid. The shop sees it in their bank and confirms your order.
          </span>
        </p>
      </div>
      {!remote && (
        <p className="muted" style={{ fontSize: 13, marginTop: 14, textAlign: "center" }}>
          Demo: this payment confirms by itself in a few seconds.{" "}
          <Act style={{ fontWeight: 600, color: "#000" }} onClick={fail}>
            Show a failed payment
          </Act>
        </p>
      )}
      <DockPortal>
        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={succeed}>
            I&apos;ve paid
          </button>
          <button
            type="button"
            className="btn out lg"
            style={{ width: "100%" }}
            onClick={() => {
              if (!remote) return toast("Demo: no UPI app opens here. The payment confirms by itself.", { tone: "info" });
              if (order && /Android|iPhone|iPad/i.test(navigator.userAgent)) window.location.href = upiLink(shop, order);
              else toast("Open your UPI app on your phone and scan the QR code, or pay to the UPI ID shown", { tone: "info", ms: 5000 });
            }}
          >
            Open UPI app again
          </button>
          <button type="button" className="btn ghost sm" style={{ width: "100%" }} onClick={payLater}>
            {counter}
          </button>
        </div>
      </DockPortal>
    </>
  );
}

// ---------- C10 Payment failed ----------

export function FailedScreen() {
  const router = useRouter();
  const t = useTarget();
  if (!t.ready) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  const { shop, order, checkout } = t;
  if (!shop || !order) return <Empty title="Nothing is waiting for payment" text="Your orders are paid or set to pay at the counter." href="/me/orders" action="See your orders" />;
  const key = orderKey(order);
  const counter = shop.kind === "clinic" ? "Pay at the clinic" : shop.kind === "salon" ? "Pay at the salon" : "Pay at the counter";
  return (
    <>
      <Header href="/checkout/pay" title="Pay" />
      <img src="/clay/cross_mark.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, marginTop: 16 }} />
      <h1 className="d" style={{ fontSize: 32, marginTop: 18 }}>
        The payment didn&apos;t go through
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>
        Your UPI app said: <b>declined by your bank</b>. Your {isService(shop.kind) ? "booking" : "order"} #{order.token} is held for 10 minutes.
      </p>
      <div className="panel" style={{ padding: "14px 16px", marginTop: 18, fontSize: 14, lineHeight: 1.5 }}>
        If money left your account anyway, it comes back to the same account by itself, usually within a day. You don&apos;t need to do anything.
      </div>
      <div style={{ marginTop: 14, fontSize: 15 }}>
        {[
          ["Amount", <b key="a" className="num" style={{ fontSize: 17 }}>{inr(order.total)}</b>],
          ["To", shop.upi],
          ["Tried at", time(checkout.failedAt ?? order.createdAt)]
        ].map(([k, v]) => (
          <p key={String(k)} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0" }}>
            <span className="muted">{k}</span>
            <span style={{ textAlign: "right" }}>{v}</span>
          </p>
        ))}
      </div>
      <DockPortal>
        <div style={{ display: "grid", gap: 8 }}>
          <Link className="btn signal lg" style={{ width: "100%" }} href={`/checkout/pay?order=${key}`} transitionTypes={["nav-forward"]}>
            Try again
          </Link>
          <button
            type="button"
            className="btn out lg"
            style={{ width: "100%" }}
            onClick={() => {
              setCheckout({ held: null, failedAt: null });
              toast(`Pay ${inr(order.total)} when you collect it`, { tone: "ok" });
              router.push(doneHref(shop, key, !order.slot && isService(shop.kind)), { transitionTypes: ["nav-forward"] });
            }}
          >
            {counter}
          </button>
          <Link className="btn ghost sm" style={{ width: "100%" }} href={`/o/${key}/cancel`} transitionTypes={["nav-forward"]}>
            Cancel {isService(shop.kind) ? "booking" : "order"}
          </Link>
        </div>
      </DockPortal>
    </>
  );
}

/** Shops with payments checked automatically (Pro): pay through the shop's own gateway instead. */
function PayOnline({ orderId, orderKey: key }: { orderId: string; orderKey: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { url } = await billing.payOrder(orderId, key, `/checkout/waiting?order=${encodeURIComponent(key)}`);
      window.location.href = url;
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
      setBusy(false);
    }
  };
  return (
    <div className="card" style={{ padding: "14px 16px", marginTop: 16 }}>
      <b>Or pay online</b>
      <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
        UPI, card or netbanking through the shop&apos;s payment account. The order shows paid as soon as it goes through.
      </p>
      <button type="button" className={`btn out sm${busy ? " busy" : ""}`} style={{ marginTop: 12 }} onClick={() => void go()}>
        Pay online
      </button>
    </div>
  );
}
