import { useSyncExternalStore } from "react";
import type { Paise } from "@shared/sync/model";
import { prefs } from "@/sync";

/**
 * Kept on this phone only, as the website keeps them in the browser (screens/console/parts/
 * shop-ops-store.ts, offers.tsx, campaigns.tsx): things the sync model has no field or mutation for
 * yet. Section order and names, an item's local name, GST, HSN and options, payment checks, read
 * alerts, private notes, dismissed tips, support messages, the day's close, rupee-off offers and
 * their dates, and campaigns. One copy per shop. Should move into features/sync when the model grows.
 */

export interface ItemExtra {
  local?: string;
  gstPercent?: number;
  hsn?: string;
  options?: { name: string; price: Paise }[];
  /** Demo only: the photo stays on this phone (real data stores the uploaded ref on the item). */
  photo?: string;
}

export interface Check {
  at: number;
  by: string;
  how: string;
  who?: string;
  amount?: number;
  kind?: string;
}

export interface LocalTicket {
  id: string;
  subject: string;
  at: number;
  status: "Waiting" | "Answered" | "Closed";
}

export interface LocalOffer {
  code: string;
  title: string;
  rupees: number;
  minOrder: Paise;
  active: boolean;
  uses: number;
}

export interface OfferMeta {
  starts: string;
  ends: string;
  perCustomer: number;
}

export interface Campaign {
  id: string;
  name: string;
  to: string;
  count: number;
  when: string;
  cost: string;
  status: "scheduled" | "sent" | "back" | "meta";
  back?: number;
  costPaise?: number;
  at?: number;
}

/** The board's examples, for the demo only; a real shop starts with none. */
export const DEMO_CAMPAIGNS: Campaign[] = [
  { id: "c1", name: "Saturday breakfast offer", to: "who agreed to offers", count: 142, when: "28 Nov, 7:30 am", cost: "About ₹122 + GST", status: "scheduled" },
  { id: "c2", name: "We miss you", to: "not seen in 3 weeks", count: 12, when: "20 Nov", cost: "₹10.32 + GST", status: "back", back: 4 },
  { id: "c3", name: "Diwali sweets", to: "", count: 138, when: "29 Oct", cost: "₹118.68 + GST", status: "sent" },
  { id: "c4", name: "New evening menu", to: "", count: 0, when: "Draft", cost: "—", status: "meta" },
];
export interface OpsState {
  sectionOrder: string[];
  sectionNames: Record<string, string>;
  newSections: { id: string; name: string }[];
  items: Record<string, ItemExtra>;
  checks: Record<string, Check>;
  read: Record<string, number>;
  notes: Record<string, string>;
  tips: string[];
  taps: Record<string, { by: string; at: number }>;
  snoozed: Record<string, number>;
  tickets: LocalTicket[];
  closed: { day: string; at: number } | null;
  rupeeOffers: LocalOffer[];
  offerMeta: Record<string, OfferMeta>;
  /** Null until the first visit: then the demo gets the board's examples and real shops start empty. */
  campaigns: Campaign[] | null;
}

export const EMPTY: OpsState = {
  sectionOrder: [],
  sectionNames: {},
  newSections: [],
  items: {},
  checks: {},
  read: {},
  notes: {},
  tips: [],
  taps: {},
  snoozed: {},
  tickets: [],
  closed: null,
  rupeeOffers: [],
  offerMeta: {},
  campaigns: null,
};

type Change = (s: OpsState) => Partial<OpsState>;

const states = new Map<string, OpsState>();
const loaded = new Set<string>();
const loading = new Set<string>();
/** Changes made before the saved copy arrived: replayed on top of it. */
const early = new Map<string, Change[]>();
const listeners = new Set<() => void>();
const key = (shopId: string) => `shop-ops.${shopId}`;
const emit = () => listeners.forEach((l) => l());

function load(shopId: string) {
  if (loaded.has(shopId) || loading.has(shopId)) return;
  loading.add(shopId);
  void prefs.get(key(shopId)).then((raw) => {
    loading.delete(shopId);
    loaded.add(shopId);
    let saved: Partial<OpsState> = {};
    try {
      saved = raw ? (JSON.parse(raw) as Partial<OpsState>) : {};
    } catch {
      saved = {};
    }
    let state: OpsState = { ...EMPTY, ...saved };
    for (const change of early.get(shopId) ?? []) state = { ...state, ...change(state) };
    if (early.get(shopId)?.length) void prefs.set(key(shopId), JSON.stringify(state));
    early.delete(shopId);
    states.set(shopId, state);
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** This phone's notes for the shop (empty until loaded, a moment after the first use). */
export function useOps(shopId: string | null): OpsState {
  if (shopId) load(shopId);
  return useSyncExternalStore(subscribe, () => (shopId ? (states.get(shopId) ?? EMPTY) : EMPTY));
}

export function readOps(shopId: string): OpsState {
  load(shopId);
  return states.get(shopId) ?? EMPTY;
}

/** Changes this phone's notes for the shop and saves them. */
export function setOps(shopId: string, change: Change) {
  const current = readOps(shopId);
  const next = { ...current, ...change(current) };
  states.set(shopId, next);
  emit();
  if (loaded.has(shopId)) void prefs.set(key(shopId), JSON.stringify(next));
  else early.set(shopId, [...(early.get(shopId) ?? []), change]);
}

/** For tests: forget everything held in memory. */
export function resetOps() {
  states.clear();
  loaded.clear();
  loading.clear();
  early.clear();
  emit();
}
