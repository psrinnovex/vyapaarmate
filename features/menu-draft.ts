import { guessFood } from "./food-mark";
import type { FoodType, MutationArgs, MutationName, World } from "./sync/model";

/**
 * The menu a new shop builds while joining (web B13, phone B13): sections, and the items in each,
 * added one by one with a price, a veg, egg or non-veg mark and a photo. It is kept on the device
 * until the owner adds it, then becomes the shop's own sections and items.
 */
export interface DraftItem {
  key: string;
  name: string;
  /** Paise. */
  price: number;
  food?: FoodType;
  /** A photo reference once uploaded (see features/media/ref.ts); a picture on this device in the demo. */
  photo?: string | null;
}

export interface DraftSection {
  key: string;
  name: string;
  items: DraftItem[];
}

export interface MenuDraft {
  sections: DraftSection[];
}

export const MAX_PRICE = 1_00_000 * 100;

export const newKey = () => Math.random().toString(36).slice(2, 10);

/**
 * The section every new shop starts with, named as the server names it ("Menu" or "Services"). Its
 * key is fixed, so the page drawn on the server and in the browser agree.
 */
export function starterDraft(service: boolean): MenuDraft {
  return { sections: [{ key: "first", name: service ? "Services" : "Menu", items: [] }] };
}

/** Rupees as typed ("80", "₹1,250", "49.50") in paise, or null when it isn't a price. */
export function paiseOf(text: string): number | null {
  const t = String(text ?? "").replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export function nameProblem(name: string): string | null {
  const n = name.trim();
  if (n.length < 2) return "Name the item, like Masala dosa";
  if (n.length > 80) return "Keep the name under 80 letters";
  return null;
}

export function priceProblem(price: number | null): string | null {
  if (price === null) return "Enter the price in rupees, like 80";
  if (price < 100) return "Enter a price of ₹1 or more";
  if (price > MAX_PRICE) return "Enter a price under ₹1,00,000";
  return null;
}

/** What is wrong with an item before it is added, or null. */
export const itemProblem = (name: string, price: number | null) => nameProblem(name) ?? priceProblem(price);

/** Whether a name is already in the draft, in any section (the server keeps one item of a name per shop). */
export const inDraft = (draft: MenuDraft, name: string, except?: string) => draft.sections.some((s) => hasItem(s, name, except));

/** What is wrong with a section's name, or null: 2 to 40 letters, not the same as another section. */
export function sectionProblem(draft: MenuDraft, key: string, name: string): string | null {
  const n = name.trim();
  if (n.length < 2) return "Name the category, like Breakfast";
  if (n.length > 40) return "Keep the category name under 40 letters";
  if (draft.sections.some((s) => s.key !== key && s.name.trim().toLowerCase() === n.toLowerCase())) return `${n} is already a category`;
  return null;
}

export const itemCount = (draft: MenuDraft) => draft.sections.reduce((n, s) => n + s.items.length, 0);

/** Items of a food shop's draft that still need a veg, egg or non-veg mark. */
export const unmarked = (draft: MenuDraft) => draft.sections.flatMap((s) => s.items.filter((i) => !i.food));

/** Whether an item of that name is already in the section (case and spaces ignored). */
export const hasItem = (section: DraftSection, name: string, except?: string) =>
  section.items.some((i) => i.key !== except && i.name.trim().toLowerCase() === name.trim().toLowerCase());

/** Puts an item into a section: a new one at the end, or in place of the one with the same key. */
export function putItem(draft: MenuDraft, sectionKey: string, item: DraftItem): MenuDraft {
  return {
    sections: draft.sections.map((s) =>
      s.key !== sectionKey ? s : { ...s, items: s.items.some((i) => i.key === item.key) ? s.items.map((i) => (i.key === item.key ? item : i)) : [...s.items, item] }
    )
  };
}

export function removeItem(draft: MenuDraft, sectionKey: string, itemKey: string): MenuDraft {
  return { sections: draft.sections.map((s) => (s.key !== sectionKey ? s : { ...s, items: s.items.filter((i) => i.key !== itemKey) })) };
}

/**
 * Items from a pasted list go to the end of a category; names already in the draft are left out. In
 * a food shop each takes the mark its name points to (see food-mark.ts); the rest wait for the owner.
 */
export function addPasted(draft: MenuDraft, sectionKey: string, lines: { name: string; price: number }[], food: boolean): { draft: MenuDraft; added: number } {
  const section = draft.sections.find((s) => s.key === sectionKey);
  if (!section) return { draft, added: 0 };
  let next = draft;
  let added = 0;
  for (const line of lines) {
    if (itemProblem(line.name, line.price) || inDraft(next, line.name)) continue;
    const mark = food ? guessFood(line.name) : null;
    next = putItem(next, sectionKey, { key: newKey(), name: line.name.trim(), price: line.price, ...(mark ? { food: mark } : {}) });
    added++;
  }
  return { draft: next, added };
}

/** The sync client calls a saved draft needs: a mutation, and the shop's world as it is now. */
export interface MenuWriter {
  mutate<N extends MutationName>(name: N, args: MutationArgs[N]): { ok: boolean; error?: string };
  world(): World;
}

/**
 * Makes the draft the shop's menu, as its owner. A section is matched by name with one the shop
 * already has; the shop's first section, while it is still empty, takes the first section's name.
 * Items already on the menu by name, in any section, are not added twice. `photoOf` says which photo an item keeps
 * on the server (an uploaded reference) and `kept` hears where each item went (the demo keeps its
 * pictures on the device).
 */
export function saveDraft(
  writer: MenuWriter,
  shopId: string,
  draft: MenuDraft,
  { food, photoOf = (p) => p ?? undefined, kept }: { food: boolean; photoOf?: (photo: string | null | undefined) => string | undefined; kept?: (item: DraftItem, itemId: string) => void }
): { added: number; error: string | null } {
  let added = 0;
  const sectionsNow = () =>
    Object.values(writer.world().categories)
      .filter((c) => c.shopId === shopId)
      .sort((a, b) => a.sort - b.sort);
  const itemsIn = (categoryId: string) => Object.values(writer.world().items).filter((i) => i.shopId === shopId && i.categoryId === categoryId);
  for (const [index, section] of draft.sections.entries()) {
    if (!section.items.length) continue;
    const name = section.name.trim();
    let category = sectionsNow().find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
    if (!category && index === 0) {
      const first = sectionsNow()[0];
      if (first && !itemsIn(first.id).length) {
        const r = writer.mutate("category.update", { categoryId: first.id, name });
        if (!r.ok) return { added, error: r.error ?? `Couldn't name the category ${name}` };
        category = sectionsNow().find((c) => c.id === first.id);
      }
    }
    if (!category) {
      const r = writer.mutate("category.add", { shopId, name });
      if (!r.ok) return { added, error: r.error ?? `Couldn't add the category ${name}` };
      category = sectionsNow().find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
      if (!category) return { added, error: `Couldn't add the category ${name}` };
    }
    for (const item of section.items) {
      // The server keeps one item of a name per shop, whatever its section.
      if (Object.values(writer.world().items).some((i) => i.shopId === shopId && i.name.trim().toLowerCase() === item.name.trim().toLowerCase())) continue;
      // A food shop's item goes on the menu only with its veg, egg or non-veg mark.
      const mark = food ? (item.food ?? guessFood(item.name)) : null;
      if (food && !mark) return { added, error: `Mark ${item.name.trim()} as veg, egg or non-veg` };
      const before = itemsIn(category.id);
      const photo = photoOf(item.photo);
      const r = writer.mutate("item.add", {
        shopId,
        categoryId: category.id,
        name: item.name.trim(),
        price: item.price,
        ...(mark ? { food: mark } : {}),
        ...(photo ? { photo } : {})
      });
      if (!r.ok) return { added, error: r.error ?? `Couldn't add ${item.name}` };
      added++;
      const made = itemsIn(category.id).find((i) => !before.some((b) => b.id === i.id));
      if (made) kept?.(item, made.id);
    }
  }
  return { added, error: null };
}
