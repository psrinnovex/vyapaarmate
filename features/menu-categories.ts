import { plural } from "./sync/format";
import { inSection, type Item, type ShopKind } from "./sync/model";

/**
 * Categories on Menu and stock (web B23 and B25, phone menu tab and Categories): the common ones
 * for each kind of shop, offered with one tap, and the menu grouped by category with what is sold
 * out. Shared by the website console and the phone app, so both read the same.
 */
export const CATEGORY_IDEAS: Record<ShopKind, readonly string[]> = {
  tiffin: ["Breakfast", "Tiffins", "Meals", "Snacks", "Sweets", "Drinks"],
  kitchen: ["Starters", "Biryani", "Curries", "Breads", "Rice and noodles", "Desserts", "Drinks"],
  bakery: ["Cakes", "Breads", "Biscuits", "Puffs and snacks", "Sweets", "Drinks"],
  kirana: ["Staples", "Rice and atta", "Dals", "Oil and ghee", "Dairy", "Snacks", "Drinks", "Personal care", "Cleaning"],
  salon: ["Hair", "Beard", "Skin", "Hair colour", "Spa", "Bridal", "Packages"],
  clinic: ["Consultations", "Checks", "Tests", "Procedures", "Follow-ups"]
};

const key = (name: string) => name.trim().toLowerCase();

/** Common categories for this kind of shop that it doesn't have yet. */
export function categoryIdeas(kind: ShopKind, taken: string[], limit = 6): string[] {
  const have = new Set(taken.map(key));
  return CATEGORY_IDEAS[kind].filter((name) => !have.has(key(name))).slice(0, limit);
}

/** A category name to show as an example, like the placeholder "Like Staples". */
export function categoryExample(kind: ShopKind, taken: string[] = []): string {
  return categoryIdeas(kind, taken, 1)[0] ?? CATEGORY_IDEAS[kind][0];
}

/** What is wrong with a new category's name, or "": 2 to 40 letters, not the same as another. */
export function categoryProblem(name: string, taken: string[], example: string): string {
  const clean = name.trim();
  if (clean.length < 2) return `Name the category, like ${example}`;
  if (clean.length > 40) return "Keep it under 40 letters";
  if (taken.some((t) => key(t) === key(clean))) return `${clean} is already a category`;
  return "";
}

/** Sold out: switched off, or its count for today ran out. */
export const soldOut = (item: Pick<Item, "available" | "stock">) => !item.available || item.stock === 0;

/** "all", "out" (sold out) or a category's id. */
export type MenuFilter = string;

export interface MenuGroup<S> {
  section: S;
  id: string;
  name: string;
  /** The items shown now (after the search and the filter). */
  items: Item[];
  /** Every item in the category, and how many of those are sold out. */
  count: number;
  out: number;
}

/**
 * The menu by category, in the shop's order. Without a search every category shows, an empty one
 * too, so a new category can be filled; items whose category is gone are listed apart, never hidden.
 */
export function menuGroups<S extends { id: string; name: string }>(items: Item[], sections: S[], { query = "", filter = "all" }: { query?: string; filter?: MenuFilter } = {}) {
  const q = key(query);
  const only = sections.some((s) => s.id === filter) ? filter : filter === "out" ? "out" : "all";
  const matches = (i: Item) => (!q || i.name.toLowerCase().includes(q)) && (only !== "out" || soldOut(i));
  const groups: MenuGroup<S>[] = sections
    .filter((s) => only === "all" || only === "out" || s.id === only)
    .map((section) => {
      const all = items.filter((i) => inSection(i, section.id));
      return { section, id: section.id, name: section.name, items: all.filter(matches), count: all.length, out: all.filter(soldOut).length };
    })
    .filter((g) => g.items.length || (!q && only !== "out"));
  const known = new Set(sections.map((s) => s.id));
  const loose = only === "all" || only === "out" ? items.filter((i) => !known.has(i.categoryId) && !i.alsoIn?.some((k) => known.has(k)) && matches(i)) : [];
  return { groups, loose };
}

/** The chips above the menu: all, each category, and what is sold out when anything is. */
export function menuFilters(items: Item[], sections: { id: string; name: string }[]): { id: MenuFilter; label: string; tone?: "bad" }[] {
  const out = items.filter(soldOut).length;
  return [{ id: "all", label: "All" }, ...sections.map((s) => ({ id: s.id, label: s.name })), ...(out ? [{ id: "out", label: `${out} sold out`, tone: "bad" as const }] : [])];
}

/** A category's count under its name: "3 items, 1 sold out". */
export function stockLine({ count, out }: { count: number; out: number }) {
  if (!count) return "No items yet";
  const items = plural(count, "item");
  if (!out) return items;
  return out === count ? `${items}, all sold out` : `${items}, ${out} sold out`;
}
