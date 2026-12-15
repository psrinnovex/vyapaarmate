"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon, Inp, Photo, Switch, toast } from "@/ui/vm";
import { inr } from "@/features/sync/format";
import { isFood, type Item } from "@/features/sync/model";
import { categoryIdeas, menuFilters, menuGroups, soldOut, stockLine } from "@/features/menu-categories";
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

  const [filter, setFilter] = useState("all");
  const q = query.trim().toLowerCase();
  // Chips over the list: every category, and what is sold out; a chip that went away shows everything.
  const filters = menuFilters(data.items, data.sections);
  const active = filters.some((f) => f.id === filter) ? filter : "all";
  const { groups, loose } = menuGroups(data.items, data.sections, { query, filter: active });
  const shownGroups = groups.filter((g) => g.items.length || !g.section.local);
  const firstId = shownGroups.find((g) => g.items.length)?.items[0]?.id ?? loose[0]?.id;
  const shownCount = shownGroups.reduce((n, g) => n + g.items.length, 0) + loose.length;
  // A food shop's items each carry a veg, egg or non-veg mark; older ones may still need one.
  const foodShop = data.ready && isFood(data.shop.kind);
  const unmarked = foodShop ? data.items.filter((i) => !i.food).length : 0;
  const [first, second] = data.ready ? categoryIdeas(data.shop.kind, []) : [];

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
        <>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "12px" }}>
            <div role="toolbar" aria-label="Show" className="menu-chips">
              {filters.map((f) => (
                <button key={f.id} type="button" className={`chip${f.id === active ? " ink" : f.tone ? ` ${f.tone}` : ""}`} aria-pressed={f.id === active} onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <Link className="btn out sm" href="/console/menu/sections" transitionTypes={["nav-forward"]} title="Add, rename, reorder or remove categories" style={{ flexShrink: 0 }}>
              <Icon name="edit" size={16} />
              Categories
            </Link>
          </div>
          <div ref={list} onKeyDown={onKey} key={`${q}|${active}`}>
            {shownGroups.map((group) => (
              <section key={group.id} aria-label={group.name}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px", marginTop: "16px" }}>
                  <p className="d" style={{ fontSize: "20px", minWidth: 0 }}>
                    <Link className="ops-plain" href="/console/menu/sections" transitionTypes={["nav-forward"]} title="Change categories">
                      {group.name}
                    </Link>
                  </p>
                  <span className={group.out ? undefined : "muted"} style={{ fontSize: "13px", flexShrink: 0, color: group.out ? "#c21f1f" : undefined }}>
                    {stockLine(group)}
                  </span>
                </div>
                {group.items.length ? (
                  <Rows items={group.items} firstId={firstId} foodShop={foodShop} onOpen={(href) => router.push(href, { transitionTypes: ["nav-forward"] })} onToggle={toggle} reduce={!!reduce} />
                ) : (
                  <Link className="btn out sm" href={`/console/menu/item/new?in=${encodeURIComponent(group.id)}`} transitionTypes={["nav-forward"]} aria-label={`Add an item to ${group.name}`} style={{ marginTop: "8px" }}>
                    <Icon name="plus" size={16} />
                    Add an item
                  </Link>
                )}
              </section>
            ))}
            {loose.length > 0 && (
              <section aria-label="Not in a category">
                <p className="d" style={{ fontSize: "20px", marginTop: "16px" }}>
                  Not in a category
                </p>
                <p className="field-error" style={{ marginTop: "4px" }}>
                  Open each item to choose its category
                </p>
                <Rows items={loose} firstId={firstId} foodShop={foodShop} onOpen={(href) => router.push(href, { transitionTypes: ["nav-forward"] })} onToggle={toggle} reduce={!!reduce} />
              </section>
            )}
            {!data.items.length && !data.sections.some((s) => !s.local) && (
              <div style={{ marginTop: "16px", display: "grid", gap: "12px", justifyItems: "start" }}>
                <p>Start with a category, like {first} or {second}, then add items to it</p>
                <Link className="btn out sm" href="/console/menu/sections" transitionTypes={["nav-forward"]}>
                  Add a category
                </Link>
              </div>
            )}
            {!data.items.length && data.sections.some((s) => !s.local) && (
              <p className="muted" style={{ marginTop: "16px" }}>
                Your menu is empty, add your first item to a category and customers can order it at once
              </p>
            )}
            {data.items.length > 0 && !shownCount && (
              <p className="muted" style={{ marginTop: "16px" }}>
                {q ? `No item matches “${query.trim()}”` : active === "out" ? "Nothing is sold out" : "No items here yet"}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Rows({ items, firstId, foodShop, onOpen, onToggle, reduce }: { items: Item[]; firstId?: string; foodShop: boolean; onOpen: (href: string) => void; onToggle: (item: Item, on: boolean) => void; reduce: boolean }) {
  return (
    <div>
      <AnimatePresence initial={false}>
        {items.map((item, index) => {
          const out = soldOut(item);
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
              tabIndex={item.id === firstId ? 0 : -1}
              aria-label={`${item.name}, ${inr(item.price)}${out ? ", sold out" : item.stock !== null ? `, ${item.stock} left` : ""}. Enter to edit, S to switch.`}
              title="Enter to edit, S to mark sold out or back on"
              onClick={() => onOpen(href)}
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
              <Switch on={!out} onChange={(on) => onToggle(item, on)} label={`${item.name} available`} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
