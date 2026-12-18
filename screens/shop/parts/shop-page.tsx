"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Flash, useNow } from "@/features/sync/react";
import { inr, plural } from "@/features/sync/format";
import { istDay, type Item, type Shop } from "@/features/sync/model";
import { offerWords, shownOffer } from "@/features/sync/offers";
import { Act, Icon, Inp, Photo, Sheet, ShopMark, toast, useShortcuts } from "@/ui/vm";
import { ReadIn } from "@/features/i18n/picker";
import { cardPhotos } from "@/features/shop-card";
import { sectionAt } from "@/features/menu-scroll";
import { cartType, categoriesOf, itemSlug, itemsOf, itemByKey, kindWord, openLine, quote, typesChip } from "./data";
import { PhotoStrip, ShopFace } from "./shop-card";
import { useCatalog, useFound, useShop } from "./hooks";
import { Skeleton, Stepper } from "./kit";
import { getShopState, setCart, setProfile, setQty, startCart, useShopState } from "./store";

const iconLink = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" } as const;

export function FoodMark({ item }: { item: Item }) {
  if (!item.food) return null;
  if (item.food === "VEG") return <span className="veg" role="img" aria-label="Vegetarian" />;
  return <span className={item.food === "EGG" ? "egg" : "nonveg"} role="img" aria-label={item.food === "EGG" ? "Contains egg" : "Non-vegetarian"} />;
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

/** The shop page's top bar height (px): the category tabs stick right under it. */
const BAR = 52;

/** The element that scrolls the page around `node`: a scrolling ancestor, or the document. */
function scrollerOf(node: Element | null): Element | null {
  for (let el = node?.parentElement; el; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY;
    if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) return el;
  }
  return document.scrollingElement;
}

/**
 * C01: the shop's page. A top bar that names the shop once its name scrolls away, photos to swipe,
 * the small logo with the name, then the menu under a heading for each category, with sticky
 * category tabs that jump to a section and follow the scroll; sold-out state and seller details.
 */
export function ShopMenu({ slug }: { slug: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, profile, loaded } = useShopState();
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [details, setDetails] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [named, setNamed] = useState(false);
  const [stuck, setStuck] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const menuTop = useRef<HTMLSpanElement>(null);
  const tabsNav = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { add, sheet } = useAdder(shop);
  // The input is always there (only folded), so focusing it in the tap keeps the phone keyboard up.
  const openSearch = () => {
    setSearching(true);
    searchRef.current?.focus({ preventScroll: true });
  };
  useShortcuts({ "/": openSearch });
  const closeSearch = () => {
    setQuery("");
    setSearching(false);
    searchRef.current?.blur();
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

  // Where a section heading sits once the page has scrolled it up to the tabs (viewport px).
  const lineOf = (el: Element) => (el === document.scrollingElement ? 0 : el.getBoundingClientRect().top) + BAR + (tabsNav.current?.offsetHeight ?? 0);
  // After a tab is tapped, the page scrolls to this position before the scroll marks tabs again.
  const hold = useRef<number | null>(null);

  // Scroll-spy: the tab of the section whose heading has reached the tabs is underlined.
  useEffect(() => {
    if (!sections.length) return;
    const onScroll = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement;
      if (!el || (el !== document.scrollingElement && !el.contains(menuTop.current))) return;
      const y = el.scrollTop;
      const end = y + el.clientHeight >= el.scrollHeight - 8;
      if (hold.current !== null) {
        if (Math.abs(y - hold.current) <= 2 || end) hold.current = null;
        return;
      }
      const line = lineOf(el);
      const tops = sections.map((s) => {
        const h = document.getElementById(`sec-${s.c.id}`);
        return { id: s.c.id, at: h ? y + h.getBoundingClientRect().top - line : Infinity };
      });
      setActive((old) => sectionAt({ y, tops, end, current: old }) ?? old);
    };
    const stop = () => {
      hold.current = null;
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [sections]);

  // The bar names the shop once its name passes under it, and draws its line until the tabs meet it.
  const hasShop = !!shop;
  useEffect(() => {
    const name = nameRef.current;
    const mark = menuTop.current;
    if (!name || !mark) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const gone = !e.isIntersecting && e.boundingClientRect.top < BAR;
          if (e.target === name) setNamed(gone);
          else setStuck(gone);
        }
      },
      { rootMargin: `-${BAR}px 0px 0px 0px` }
    );
    io.observe(name);
    io.observe(mark);
    return () => io.disconnect();
  }, [hasShop]);

  // The marked tab stays in view in the tab strip.
  const shownTab = active && sections.some((s) => s.c.id === active) ? active : sections[0]?.c.id;
  useEffect(() => {
    const nav = tabsNav.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !tab) return;
    nav.scrollTo({ left: Math.max(0, tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2), behavior: reduce ? "auto" : "smooth" });
  }, [shownTab, reduce]);

  if (!shop) {
    return (
      <div style={{ padding: "20px", display: "grid", gap: 12 }}>
        <Skeleton h={44} w={120} />
        <Skeleton h={180} style={{ borderRadius: 14 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Skeleton h={56} w={56} style={{ borderRadius: 14, flexShrink: 0 }} />
          <div style={{ flex: 1, display: "grid", gap: 8 }}>
            <Skeleton h={22} w="70%" />
            <Skeleton h={16} w="40%" />
          </div>
        </div>
        <Skeleton h={300} />
      </div>
    );
  }

  const open = openLine(shop, now);
  const offer = shownOffer(world.offers, shop.id, istDay(now));
  const inCart = (id: string) => (cart.shopId === shop.id ? cart.lines.find((l) => l.itemId === id)?.qty ?? 0 : 0);
  const saved = profile.saved.includes(shop.id);
  const gallery = cardPhotos(shop, 12);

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
      <div className={`shop-bar${searching ? " searching" : ""}${named ? " named" : ""}${named && !stuck ? " lifted" : ""}`}>
        <Link aria-label="Back to shops" style={{ ...iconLink, marginLeft: -10, flexShrink: 0 }} href="/shops" transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <span className="shop-bar-title" aria-hidden>
          <ShopFace shop={shop} size={24} />
          <span>{shop.name}</span>
        </span>
        {/* One search pill grows out of the search icon while save and share fold away (shop.css). */}
        <div className="shop-actions">
          <span className="shop-extras" aria-hidden={searching} inert={searching}>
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
          </span>
          <div className="shop-find" role="search">
            <button
              type="button"
              className="shop-plain shop-icon shop-find-open"
              aria-label="Search the menu"
              title="Search the menu (/)"
              aria-expanded={searching}
              tabIndex={searching ? -1 : 0}
              onClick={openSearch}
            >
              <Icon name="search" size={searching ? 20 : 24} />
            </button>
            <input
              ref={searchRef}
              type="search"
              enterKeyHint="search"
              placeholder={`Search ${shop.name}`}
              aria-label="Search the menu"
              tabIndex={searching ? 0 : -1}
              value={query}
              onChange={(e) => {
                // The first letter brings the menu up under the bar, so results show without scrolling.
                if (!query && e.target.value) document.getElementById("shop-menu-top")?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => e.key === "Escape" && closeSearch()}
            />
            <button type="button" className="shop-plain shop-icon shop-find-close" aria-label="Close search" tabIndex={searching ? 0 : -1} aria-hidden={!searching} onClick={closeSearch}>
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
      </div>
      <div style={{ padding: "0 20px" }}>
        {gallery.length ? (
          <PhotoStrip
            photos={gallery}
            ratio="16 / 9"
            sizes="(max-width: 480px) 100vw, 440px"
            name={shop.name}
            alt={(i) => (i === 0 && shop.cover ? `${shop.name}, from outside` : `${shop.name}, photo ${i + 1} of ${gallery.length}`)}
            priority
            inset={12}
            style={{ borderRadius: 14, marginTop: 6 }}
          />
        ) : null}
        <div ref={nameRef} style={{ display: "flex", alignItems: "center", gap: 12, marginTop: gallery.length ? 16 : 6 }}>
          <ShopFace shop={shop} size={56} />
          <div style={{ minWidth: 0 }}>
            <h1 className="d" style={{ fontSize: 24, lineHeight: 1.2, overflowWrap: "anywhere" }}>
              {shop.name}
            </h1>
            {shop.local ? (
              <p className="shop-card-local" lang={shop.script} translate="no" style={{ fontSize: 15 }}>
                {shop.local}
              </p>
            ) : null}
          </div>
        </div>
        <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
          {kindWord[shop.kind]} in {shop.area}, {shop.city}
        </p>
        {shop.tagline ? <p style={{ fontSize: 15, marginTop: 4 }}>{shop.tagline}</p> : null}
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
              <b>{offer.code}</b>: {offerWords(offer, istDay(now))}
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
      <span ref={menuTop} id="shop-menu-top" aria-hidden style={{ display: "block", height: 1, marginBottom: -1, marginTop: 12, scrollMarginTop: BAR }} />
      {sections.length > 1 && (
      <nav ref={tabsNav} className="shop-tabs" aria-label="Menu sections" style={{ display: "flex", gap: 4, padding: "0 12px", borderBottom: "1px solid #dfe3dc", top: BAR }}>
        {sections.map((s) => (
          <a
            key={s.c.id}
            href={`#sec-${s.c.id}`}
            aria-current={shownTab === s.c.id ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              setActive(s.c.id);
              const h = document.getElementById(`sec-${s.c.id}`);
              const el = scrollerOf(h);
              if (!h || !el) return;
              const top = Math.min(el.scrollHeight - el.clientHeight, Math.max(0, el.scrollTop + h.getBoundingClientRect().top - lineOf(el)));
              hold.current = Math.abs(el.scrollTop - top) > 2 ? top : null;
              el.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
            }}
            style={{
              padding: "10px 8px 9px",
              borderBottom: shownTab === s.c.id ? "3px solid #000" : "3px solid transparent",
              fontSize: 15,
              fontWeight: 600,
              color: shownTab === s.c.id ? "#000" : "#5b6259",
              textDecoration: "none"
            }}
          >
            {s.c.name}
          </a>
        ))}
      </nav>
      )}
      <div style={{ padding: "0 20px" }}>
        {!sections.length && (
          <p className="muted" style={{ padding: "18px 0" }}>
            Nothing on the menu matches “{query}”.
          </p>
        )}
        {sections.map((s, i) => (
          <section key={s.c.id} id={`sec-${s.c.id}`} aria-labelledby={`sec-${s.c.id}-h`} style={{ scrollMarginTop: sections.length > 1 ? BAR + 45 : BAR }}>
            <h2 id={`sec-${s.c.id}-h`} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: i === 0 ? "16px 0 4px" : "28px 0 4px", fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>
              {s.c.name}
              <span className="muted" style={{ fontSize: 13, fontWeight: 400, flexShrink: 0 }}>
                {plural(s.items.length, "item")}
              </span>
            </h2>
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
