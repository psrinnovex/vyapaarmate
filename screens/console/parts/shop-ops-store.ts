"use client";

import { useSyncExternalStore } from "react";
import type { FoodType, Paise } from "@/features/sync/model";
import { localKey } from "@/features/sync/demo-scope";

/**
 * Console-only demo state for the running-the-shop screens: the things the sync model has no
 * field or mutation for yet (section order and names, item photos and options, payment checks,
 * read notifications, private notes, who is at the counter). Kept in this browser's localStorage
 * and shared between its tabs. Anything here should move into features/sync when the model grows.
 */

export interface ItemExtra {
  name?: string;
  local?: string;
  food?: FoodType;
  gstPercent?: number;
  hsn?: string;
  options?: { name: string; price: Paise }[];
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

export interface LocalState {
  sectionOrder: string[];
  sectionNames: Record<string, string>;
  newSections: { id: string; name: string }[];
  items: Record<string, ItemExtra>;
  checks: Record<string, Check>;
  read: Record<string, number>;
  notes: Record<string, string>;
  tips: string[];
  person: string;
  taps: Record<string, { by: string; at: number }>;
  snoozed: Record<string, number>;
  tickets: LocalTicket[];
  closed: { day: string; at: number } | null;
}

const KEY = localKey("vyapaarmate.console.shop-ops.v1");

const initial: LocalState = {
  sectionOrder: [],
  sectionNames: {},
  newSections: [],
  items: {},
  checks: {},
  read: {},
  notes: {},
  tips: [],
  person: "Venkata",
  taps: {},
  snoozed: {},
  tickets: [],
  closed: null
};

let state: LocalState = initial;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...initial, ...(JSON.parse(raw) as Partial<LocalState>) };
  } catch {
    state = initial;
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    try {
      state = event.newValue ? { ...initial, ...(JSON.parse(event.newValue) as Partial<LocalState>) } : initial;
    } catch {
      state = initial;
    }
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  load();
  return state;
}

const getServerSnapshot = () => initial;

/** This browser's console-only demo state. */
export function useLocal(): LocalState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Changes the console-only demo state and saves it for the other tabs. */
export function setLocal(change: (s: LocalState) => Partial<LocalState>) {
  load();
  state = { ...state, ...change(state) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked (private mode): the change still holds for this visit.
  }
  listeners.forEach((l) => l());
}

export function readLocal() {
  load();
  return state;
}
