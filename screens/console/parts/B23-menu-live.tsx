"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon, Inp, Photo, Switch, toast } from "@/ui/vm";
import { inr } from "@/features/sync/format";
import { inSection, isFood, type Item } from "@/features/sync/model";
import { OwnerSync, Wash, intoList, slug, useMutate, useRowNav, useShopData, useSlash } from "./shop-ops";

export function MenuLive() {
  return (
    <OwnerSync>
      <Menu />
    </OwnerSync>
  );
}

const row = { display: "flex", gap: "10px", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #dfe3dc" } as const;

export function FoodMark({ food }: { food?: Item["food"] }) {
  if (!food) return null;
  return <span className={food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg"} title={food === "VEG" ? "Veg" : food === "EGG" ? "Egg" : "Non-veg"} />;
}

function Menu() {
  const data = useShopData();
  const mutate = useMutate();
  const router = useRouter();
  const nav = useRowNav();
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useSlash(search);

  const q = query.trim().toLowerCase();
  const shown = data.items.filter((i) => !q || i.name.toLowerCase().includes(q));
  // A food shop's items each carry a veg, egg or non-veg mark; older ones may still need one.
  const foodShop = data.ready && isFood(data.shop.kind);
  const unmarked = foodShop ? data.items.filter((i) => !i.food).length : 0;

  const toggle = (item: Item, on: boolean) => {
    if (!mutate("item.available", { itemId: item.id, available: on })) return;
    toast(on ? `${item.name} is back on the menu` : `${item.name} marked sold out`, {
      tone: "ok",
      action: { label: "Undo", onClick: () => mutate("item.available", { itemId: item.id, available: !on }) }
    });
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (event.key.toLowerCase() === "s" && !event.metaKey && !event.ctrlKey && target.dataset.row !== undefined) {
      const item = data.items.find((i) => i.id === target.dataset.id);
      if (item) {
        event.preventDefault();
        toggle(item, !item.available);
      }
      return;
    }
    nav(event);
  };

  return (
    <div className="ops">
      <Inp
        ref={search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => intoList(e, list)}
        placeholder={`Search ${data.ready ? data.items.length : ""} items`.replace("  ", " ")}
        aria-label="Search items"
        title="Search (/)"
        style={{ marginTop: "14px", gap: "10px", color: "#5b6259", background: "#f2f4f0", borderColor: "#f2f4f0" }}
        pre={<Icon name="search" size={20} />}
      />
      <p className="muted" style={{ fontSize: "13px", marginTop: "12px" }}>
        Switch an item off when it runs out. Customers see it at once.
      </p>
      {unmarked > 0 && (
        <p className="field-error" role="status" style={{ marginTop: "8px" }}>
          {unmarked === 1 ? "1 item needs" : `${unmarked} items need`} a veg, egg or non-veg mark, open each to choose
        </p>
      )}
      {!data.ready ? (
        <p className="muted" style={{ marginTop: "18px" }} role="status">
          Getting your menu…
        </p>
      ) : (
        <div ref={list} onKeyDown={onKey} key={q}>
          {data.sections.map((section) => {
            const items = shown.filter((i) => inSection(i, section.id));
            if (!items.length) return null;
            return (
              <section key={section.id} aria-label={section.name}>
                <p className="d" style={{ fontSize: "20px", marginTop: "14px" }}>
                  <Link className="ops-plain" href="/console/menu/sections" transitionTypes={["nav-forward"]} title="Change categories">
                    {section.name}
                  </Link>
                </p>
                <div>
                  <AnimatePresence initial={false}>
                    {items.map((item, index) => {
                      const out = !item.available || item.stock === 0;
                      const href = `/console/menu/item/${slug(item.name)}`;
                      return (
                        <motion.div
                          key={item.id}
                          layout={!reduce}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          data-row=""
                          data-id={item.id}
                          data-href={href}
                          tabIndex={index === 0 && section.id === data.sections[0]?.id ? 0 : -1}
                          aria-label={`${item.name}, ${inr(item.price)}${out ? ", sold out" : ""}. Enter to edit, S to switch.`}
                          title="Enter to edit, S to mark sold out or back on"
                          onClick={() => router.push(href, { transitionTypes: ["nav-forward"] })}
                          style={{ ...row, borderBottom: index === items.length - 1 ? 0 : row.borderBottom, overflow: "hidden" }}
                        >
                          <FoodMark food={item.food} />
                          {item.photo && <Photo value={item.photo} alt="" ratio="1 / 1" sizes="44px" style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, opacity: out ? 0.5 : 1 }} />}
                          <div style={{ flex: "1", minWidth: 0 }}>
                            <p style={{ fontWeight: "600", color: out ? "#5b6259" : undefined }}>
                              {item.name}
                              {foodShop && !item.food && <span style={{ color: "#c21f1f", fontSize: "13px" }}> · Choose veg or non-veg</span>}
                            </p>
                            <p style={{ fontSize: "14px" }}>
                              <Wash value={item.price}>
                                <span className="num" style={{ fontSize: "16px" }}>
                                  {inr(item.price)}
                                </span>
                              </Wash>{" "}
                              {out ? (
                                <Wash value={out}>
                                  <span style={{ color: "#c21f1f", fontWeight: "600" }}>Sold out</span>
                                </Wash>
                              ) : item.stock !== null ? (
                                <Wash value={item.stock}>
                                  <span className="muted">
                                    {item.stock} left of {item.stock + item.sold}
                                  </span>
                                </Wash>
                              ) : null}
                            </p>
                          </div>
                          <Switch on={item.available && item.stock !== 0} onChange={(on) => toggle(item, on)} label={`${item.name} available`} />
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </section>
            );
          })}
          {!data.items.length && (
            <div style={{ marginTop: "18px", display: "grid", gap: "12px", justifyItems: "start" }}>
              {data.sections.some((s) => !s.local) ? (
                <p>Your menu is empty, add your first item to a category and customers can order it at once</p>
              ) : (
                <>
                  <p>Start with a category, like Breakfast or Haircuts, then add items to it</p>
                  <Link className="btn out sm" href="/console/menu/sections" transitionTypes={["nav-forward"]}>
                    Add a category
                  </Link>
                </>
              )}
            </div>
          )}
          {data.items.length > 0 && !shown.length && (
            <p className="muted" style={{ marginTop: "18px" }}>
              No item matches “{query.trim()}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
