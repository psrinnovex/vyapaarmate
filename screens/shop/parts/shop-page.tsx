"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Flash, useNow } from "@/features/sync/react";
import { inr, plural } from "@/features/sync/format";
import type { Item, Shop } from "@/features/sync/model";
import { Act, Icon, Inp, Photo, Sheet, ShopMark, toast, useShortcuts } from "@/ui/vm";
import { ReadIn } from "@/features/i18n/picker";
import { cartType, categoriesOf, itemSlug, itemsOf, itemByKey, openLine, quote, typesChip } from "./data";
import { useCatalog, useFound, useShop } from "./hooks";
import { Skeleton, Stepper } from "./kit";
import { getShopState, setCart, setProfile, setQty, startCart, useShopState } from "./store";

const iconLink = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" } as const;

export function FoodMark({ item }: { item: Item }) {
  if (!item.food) return null;
  if (item.food === "VEG") return <span className="veg" role="img" aria-label="Vegetarian" />;
  return <span className="nonveg" role="img" aria-label={item.food === "EGG" ? "Contains egg" : "Non-vegetarian"} style={item.food === "EGG" ? { borderColor: "#b7791f" } : undefined} />;
}

/** The black signboard with the shop's name in its own script, with the shop's logo on its left. */
export function ShopBoard({ shop, size = 24, style }: { shop: Shop; size?: number; style?: React.CSSProperties }) {
  const board = (
    <div className="board" style={shop.logo ? { minWidth: 0 } : style}>
      {shop.local ? (
        <span className="loc" style={{ fontSize: size }} lang={shop.script}>
          {shop.local}
        </span>
      ) : null}
      <span className="en" style={{ fontSize: size === 24 ? 24 : Math.max(12, size - 1) }}>
        {shop.name}
      </span>
    </div>
  );
  if (!shop.logo) return board;
  // With a logo, the name sits beside it in plain text instead of on a second black board.
  return <ShopMark shop={shop} size={size === 24 ? 22 : size} style={style} />;
}

/** Adds to the cart, asking first when the cart holds another shop's items. */
function useAdder(shop: Shop | null) {
  const [ask, setAsk] = useState<{ itemId: string; qty: number; note?: string } | null>(null);
  const add = (itemId: string, qty: number, note?: string) => {
    if (!shop) return false;
    if (setQty(shop.id, itemId, qty, note)) return true;
    setAsk({ itemId, qty, note });
    return false;
  };
  const { cart } = useShopState();
  const { world } = useCatalog();
  const other = cart.shopId ? world.shops[cart.shopId] : null;
  const sheet = (
    <Sheet open={!!ask} onClose={() => setAsk(null)} label="Start a new cart?">
      <p className="d" style={{ fontSize: 26 }}>
        Start a new cart?
      </p>
      <p style={{ fontSize: 16, marginTop: 8 }}>
        Your cart has items from <b>{other?.name ?? "another shop"}</b>. A cart holds one shop at a time.
      </p>
      <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
        <button
          type="button"
          className="btn signal lg"
          data-autofocus
          onClick={() => {
            if (shop && ask) {
              startCart(shop.id, [{ itemId: ask.itemId, qty: ask.qty, ...(ask.note ? { note: ask.note } : null) }]);
              toast(`New cart for ${shop.name}`, { tone: "ok" });
            }
            setAsk(null);
          }}
        >
          Start a new cart
        </button>
        <button type="button" className="btn out lg" onClick={() => setAsk(null)}>
          Keep my cart
        </button>
      </div>
    </Sheet>
  );
  return { add, sheet };
}

/** C01: the shop's page with its menu, sections and sold-out state. */
export function ShopMenu({ slug }: { slug: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, profile, loaded } = useShopState();
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [details, setDetails] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();
  const { add, sheet } = useAdder(shop);
  useShortcuts({ "/": () => (setSearching(true), setTimeout(() => searchRef.current?.focus(), 30)) });
  const closeSearch = () => {
    setQuery("");
    setSearching(false);
  };

  useEffect(() => {
    if (shop && loaded && getShopState().profile.lastShop !== shop.slug) setProfile({ lastShop: shop.slug });
  }, [shop, loaded]);

  const sections = useMemo(() => {
    if (!shop) return [];
    const q = query.trim().toLowerCase();
    return categoriesOf(world, shop.id)
      .map((c) => ({ c, items: itemsOf(world, shop.id, c.id).filter((i) => !q || i.name.toLowerCase().includes(q)) }))
      .filter((s) => s.items.length);
  }, [world, shop, query]);

  // Scroll-spy: the tab of the section under the tabs is underlined.
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(`sec-${s.c.id}`)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id.slice(4));
      },
      { rootMargin: "-60px 0px -60% 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);

  if (!shop) {
    return (
      <div style={{ padding: "20px", display: "grid", gap: 12 }}>
        <Skeleton h={44} w={120} />
        <Skeleton h={64} w={240} />
        <Skeleton h={18} />
        <Skeleton h={300} />
      </div>
    );
  }

  const open = openLine(shop, now);
  const offer = Object.values(world.offers).find((o) => o.shopId === shop.id && o.active);
  const inCart = (id: string) => (cart.shopId === shop.id ? cart.lines.find((l) => l.itemId === id)?.qty ?? 0 : 0);
  const saved = profile.saved.includes(shop.id);
  const shownTab = active ?? sections[0]?.c.id;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: shop.name, text: `${shop.name}, ${shop.area}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Shop link copied", { tone: "ok" });
      }
    } catch {
      // The person closed the share sheet.
    }
  };

  return (
    <>
      <div className={`shop-bar${searching ? " searching" : ""}`}>
          <Link aria-label="Back to shops" style={{ ...iconLink, marginLeft: -10, flexShrink: 0 }} href="/shops" transitionTypes={["nav-back"]}>
            <Icon name="back" />
          </Link>
          <AnimatePresence initial={false} mode="popLayout">
            {searching ? (
              <motion.div
                key="find"
                className="shop-find"
                initial={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 0 88% round 22px)", opacity: 0.4 }}
                animate={reduce ? { opacity: 1 } : { clipPath: "inset(0 0 0 0% round 22px)", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 0 88% round 22px)", opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <Icon name="search" size={20} />
                <input
                  ref={searchRef}
                  type="search"
                  enterKeyHint="search"
                  placeholder={`Search ${shop.name}`}
                  aria-label="Search the menu"
                  value={query}
                  autoFocus
                  onChange={(e) => {
                    // The first letter brings the menu up under the bar, so results show without scrolling.
                    if (!query && e.target.value) document.getElementById("shop-menu-top")?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
                    setQuery(e.target.value);
                  }}
                  onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                />
                <button type="button" className="shop-plain shop-icon" aria-label="Close search" onClick={closeSearch}>
                  <Icon name="close" size={20} />
                </button>
              </motion.div>
            ) : (
              <motion.span key="icons" style={{ display: "flex", gap: 4 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <button
                  type="button"
                  className="shop-plain shop-icon"
                  aria-label={saved ? "Remove from saved shops" : "Save this shop"}
                  aria-pressed={saved}
                  onClick={() => {
                    setProfile((p) => ({ saved: saved ? p.saved.filter((s) => s !== shop.id) : [...p.saved, shop.id] }));
                    toast(saved ? `${shop.name} removed from saved shops` : `${shop.name} saved`, { tone: "ok" });
                  }}
                >
                  <Icon name="heart" style={saved ? { fill: "#c21f1f", color: "#c21f1f" } : undefined} />
                </button>
                <button type="button" className="shop-plain shop-icon" aria-label="Share shop" onClick={share}>
                  <Icon name="share" />
                </button>
                <button type="button" className="shop-plain shop-icon" aria-label="Search the menu" title="Search the menu (/)" aria-expanded={false} onClick={() => setSearching(true)}>
                  <Icon name="search" />
                </button>
              </motion.span>
            )}
          </AnimatePresence>
      </div>
      <div style={{ padding: "0 20px" }}>
        {shop.cover && <Photo value={shop.cover} alt={`${shop.name}, from outside`} ratio="16 / 9" sizes="(max-width: 480px) 100vw, 440px" priority style={{ borderRadius: 16, marginTop: 6 }} />}
        {!!shop.photos?.length && (
          <div aria-label={`More photos of ${shop.name}`} role="list" style={{ display: "flex", gap: 8, marginTop: 8, overflowX: "auto" }}>
            {shop.photos.map((p, i) => (
              <div role="listitem" key={p} style={{ flex: "0 0 auto", width: 112 }}>
                <Photo value={p} alt={`${shop.name}, photo ${i + 2}`} ratio="1 / 1" sizes="112px" style={{ borderRadius: 12 }} />
              </div>
            ))}
          </div>
        )}
        <ShopBoard shop={shop} style={{ marginTop: shop.cover || shop.photos?.length ? 12 : 6 }} />
        <p style={{ fontSize: 15, marginTop: 12 }}>
          {shop.tagline ? `${shop.tagline}. ` : ""}
          {shop.area}, {shop.city}.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <Flash id={shop.id}>
            <span className={`chip ${open.open ? "ok" : "bad"}`}>
              {open.open && <span className="live" style={{ width: 8, height: 8 }} />}
              {open.text}
            </span>
          </Flash>
          <span className="chip">
            <Icon name="clock" size={14} />
            Ready in about {shop.prepMinutes} min
          </span>
          <span className="chip">{typesChip(shop)}</span>
          {shop.script && <ReadIn lang={shop.script} />}
        </div>
        {offer && (
          <div className="panel" style={{ marginTop: 12, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 14 }}>
            <span>
              <b>{offer.code}</b>: {offer.percent}% off orders of {inr(offer.minOrder)} or more
            </span>
            {cart.shopId === shop.id && cart.offerCode === offer.code ? (
              <span className="chip ok">Applied</span>
            ) : (
              <Act
                style={{ fontWeight: 600 }}
                onClick={() => {
                  if (cart.shopId && cart.shopId !== shop.id && cart.lines.length) {
                    toast(`Your cart is for another shop. Add something from ${shop.name} first.`, { tone: "info" });
                    return;
                  }
                  setCart(cart.shopId === shop.id ? { offerCode: offer.code } : { shopId: shop.id, lines: [], offerCode: offer.code });
                  toast(`${offer.code} will apply in your cart`, { tone: "ok" });
                }}
              >
                Apply
              </Act>
            )}
          </div>
        )}
        {!open.open && ready && (
          <div className="panel" role="status" style={{ marginTop: 12, padding: "10px 14px", fontSize: 14, background: "#fde7e7", color: "#c21f1f" }}>
            {shop.name} is not taking orders right now ({shop.hours}). You can still look at the menu.
          </div>
        )}
      </div>
      <span id="shop-menu-top" aria-hidden style={{ display: "block", scrollMarginTop: 52 }} />
      <nav className="shop-tabs" aria-label="Menu sections" style={{ display: "flex", gap: 6, padding: "14px 20px 0", borderBottom: "1px solid #dfe3dc", top: searching ? 52 : 0 }}>
        {sections.map((s, i) => (
          <a
            key={s.c.id}
            href={`#sec-${s.c.id}`}
            aria-current={shownTab === s.c.id ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              setActive(s.c.id);
              document.getElementById(`sec-${s.c.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            style={{
              padding: i === 0 && shownTab === s.c.id ? "8px 4px 10px" : "8px 10px 10px",
              borderBottom: shownTab === s.c.id ? "3px solid #000" : "3px solid transparent",
              fontWeight: shownTab === s.c.id ? 700 : 400,
              color: shownTab === s.c.id ? "#000" : "#5b6259",
              textDecoration: "none"
            }}
          >
            {s.c.name}
          </a>
        ))}
      </nav>
      <div style={{ padding: "0 20px" }}>
        {!sections.length && (
          <p className="muted" style={{ padding: "18px 0" }}>
            Nothing on the menu matches “{query}”.
          </p>
        )}
        {sections.map((s) => (
          <section key={s.c.id} id={`sec-${s.c.id}`} aria-label={s.c.name} style={{ scrollMarginTop: 56 }}>
            {s.items.map((item) => {
              const qty = inCart(item.id);
              const out = !item.available || item.stock === 0;
              return (
                <Flash key={item.id} id={item.id} className="block">
                  <div className="shop-row" data-out={out} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
                    <FoodMark item={item} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link href={`/s/${shop.slug}/item/${itemSlug(item)}`} transitionTypes={["nav-forward"]} style={{ fontWeight: 600, textDecoration: out ? "line-through" : "none", color: "inherit", display: "block" }}>
                        {item.name}
                      </Link>
                      <p className="num" style={{ fontSize: 17 }}>
                        {inr(item.price)}
                      </p>
                      {!out && item.stock !== null && item.stock <= 20 && (
                        <p className="muted" style={{ fontSize: 13 }}>
                          {item.stock} left today
                        </p>
                      )}
                    </div>
                    {item.photo && <Photo value={item.photo} alt="" ratio="1 / 1" sizes="64px" style={{ width: 64, height: 64, borderRadius: 12, flexShrink: 0, opacity: out ? 0.5 : 1 }} />}
                    {out ? (
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#c21f1f" }}>Sold out</span>
                    ) : qty > 0 ? (
                      <Stepper value={qty} name={item.name} max={item.stock ?? 50} onChange={(n) => add(item.id, n)} />
                    ) : (
                      <button
                        type="button"
                        className="btn out sm"
                        style={{ minWidth: 76 }}
                        disabled={!open.open}
                        aria-label={`Add ${item.name}`}
                        onClick={() => {
                          if (add(item.id, 1)) toast(`${item.name} added`, { tone: "ok", ms: 1600 });
                        }}
                      >
                        Add
                      </button>
                    )}
                  </div>
                </Flash>
              );
            })}
          </section>
        ))}
        <Act aria-expanded={details} onClick={() => setDetails((d) => !d)} style={{ display: "flex", justifyContent: "space-between", padding: "14px 0", fontSize: 14, textDecoration: "none" }}>
          <span>
            <b>Seller details</b>
            <br />
            <span className="muted">Legal name, address, GSTIN, {shop.fssai ? `FSSAI ${shop.fssai}, ` : ""}policies</span>
          </span>
          <span aria-hidden>{details ? "−" : "+"}</span>
        </Act>
        {details && (
          <div style={{ fontSize: 14, lineHeight: 1.55, paddingBottom: 16, display: "grid", gap: 4 }}>
            <p>
              <b>{shop.legalName}</b>
            </p>
            <p>{shop.address}</p>
            {shop.gstin && <p>GSTIN {shop.gstin}</p>}
            {shop.fssai && <p>FSSAI licence {shop.fssai}</p>}
            <p>
              Phone <a href={`tel:+91${shop.phone}`}>+91 {shop.phone.slice(0, 5)} {shop.phone.slice(5)}</a>, hours {shop.hours}
            </p>
            <p style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 4 }}>
              <Link href="/refunds" transitionTypes={["nav-forward"]}>
                Refunds and cancellations
              </Link>
              <Link href="/terms" transitionTypes={["nav-forward"]}>
                Terms
              </Link>
              <Link href={`/s/${shop.slug}/report`} transitionTypes={["nav-forward"]}>
                Report this listing
              </Link>
            </p>
          </div>
        )}
      </div>
      {sheet}
    </>
  );
}

/** The dock's "2 items, ₹160 · View cart" bar; it slides in with the first item. */
export function CartBar({ slug }: { slug: string }) {
  const { world, shop } = useShop(slug);
  const { cart } = useShopState();
  const reduce = useReducedMotion();
  const q = shop && cart.shopId === shop.id ? quote(world, shop, cart.lines, cartType(shop, cart.type), "") : null;
  return (
    <AnimatePresence initial={false}>
      {q && q.count > 0 && (
        <motion.div key="bar" initial={reduce ? false : { y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 90, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 39 }}>
          <Link className="btn signal lg" style={{ justifyContent: "space-between", width: "100%" }} href="/cart" transitionTypes={["nav-forward"]}>
            <span>
              {plural(q.count, "item")}, <span className="num">{inr(q.subtotal)}</span>
            </span>
            <span>View cart</span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The dimmed board under the item sheet. */
export function ShopUnder({ slug }: { slug: string }) {
  const { shop } = useShop(slug);
  return <div style={{ padding: "40px 0", opacity: 0.5 }}>{shop ? <ShopBoard shop={shop} size={22} /> : <Skeleton h={60} w={200} />}</div>;
}

/** C02: one item, its note for the kitchen and how many. */
export function ItemSheet({ slug, itemKey }: { slug: string; itemKey: string }) {
  const router = useRouter();
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const item = useFound(ready && !!shop, shop ? itemByKey(world, shop.id, itemKey) : null);
  const line = item && cart.shopId === shop?.id ? cart.lines.find((l) => l.itemId === item.id) : undefined;
  const [qty, setQtyState] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { add, sheet } = useAdder(shop);
  if (!shop || !item || !loaded) {
    return (
      <div style={{ display: "grid", gap: 10, paddingTop: 10 }}>
        <Skeleton h={30} w={180} />
        <Skeleton h={24} w={80} />
        <Skeleton h={56} />
      </div>
    );
  }
  const count = qty ?? line?.qty ?? 1;
  const text = note ?? line?.note ?? "";
  const out = !item.available || item.stock === 0;
  const max = item.stock ?? 50;
  const food = item.food === "VEG" ? "Vegetarian" : item.food === "EGG" ? "Contains egg" : item.food === "NON_VEG" ? "Non-vegetarian" : null;
  const category = world.categories[item.categoryId];
  return (
    <>
      {item.photo && <Photo value={item.photo} alt={item.name} ratio="4 / 3" sizes="(max-width: 480px) 100vw, 440px" priority style={{ borderRadius: 16, marginTop: 4, marginBottom: 12 }} />}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 4 }}>
        <div>
          {food && (
            <p style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }} className={item.food === "VEG" ? "leaf" : undefined}>
              <FoodMark item={item} />
              {food}
            </p>
          )}
          <p className="d" style={{ fontSize: 30, marginTop: 6 }}>
            {item.name}
          </p>
          <Flash id={item.id}>
            <p className="num" style={{ fontSize: 24, marginTop: 2 }}>
              {inr(item.price)}
            </p>
          </Flash>
        </div>
        <Link aria-label="Close" style={{ ...iconLink, marginRight: -10 }} href={`/s/${slug}`} transitionTypes={["nav-back"]}>
          <Icon name="close" />
        </Link>
      </div>
      {item.description && <p style={{ fontSize: 15, marginTop: 8 }}>{item.description}</p>}
      <p style={{ fontSize: 15, marginTop: 8 }}>
        {category ? `${category.name} at ${shop.name}.` : shop.name}
        {item.stock !== null && !out ? ` ${item.stock} left today.` : ""}
      </p>
      {out ? (
        <p className="panel" role="status" style={{ marginTop: 16, padding: "12px 14px", fontSize: 15, background: "#fde7e7", color: "#c21f1f" }}>
          Sold out for now. {shop.name} turns it back on when there is more.
        </p>
      ) : (
        <>
          <label className="lbl" style={{ marginTop: 16 }}>
            Note for the kitchen (optional)
            <Inp value={text} maxLength={80} placeholder="For example, less spicy" onChange={(e) => setNote(e.target.value)} type="text" />
          </label>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 18 }}>
            <Stepper size="lg" value={count} name={item.name} max={max} onChange={(n) => setQtyState(Math.max(line ? 0 : 1, n))} />
            <button
              type="button"
              className={`btn ${count === 0 ? "danger" : "signal"} lg`}
              style={{ flex: 1 }}
              data-submit
              onClick={() => {
                if (!add(item.id, count, text.trim())) return;
                toast(count === 0 ? `${item.name} removed` : line ? "Cart updated" : `${item.name} added`, { tone: "ok", ms: 1800 });
                router.push(count === 0 ? `/s/${slug}` : "/cart", { transitionTypes: [count === 0 ? "nav-back" : "nav-forward"] });
              }}
            >
              {count === 0 ? (
                "Remove from cart"
              ) : (
                <>
                  {line ? "Update for" : "Add for"} <span className="num">{inr(item.price * count)}</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
      {sheet}
    </>
  );
}
