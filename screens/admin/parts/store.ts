"use client";

import { useSyncExternalStore } from "react";
import { time } from "@/features/sync/format";
import {
  AI_SWITCHES,
  BREACH_AGO,
  COUPONS,
  DELETIONS,
  FLAGS,
  HOUR,
  MIN,
  ME,
  ME_EMAIL,
  ME_FROM,
  REPORTS,
  TEAM,
  TEMPLATES,
  type Coupon,
  type DeletionJob,
  type Member,
  type Msg,
  type Note,
  type Template,
  type TicketStatus
} from "./data";

/**
 * The team console's own demo state: what the sync world does not hold (suspensions, notes,
 * ticket threads, coupons, team, complaints, templates, switches, the audit log). It lives in
 * this browser, is shared between tabs through localStorage, and starts over after six hours.
 */

export type AuditKind = "shop" | "approval" | "ticket" | "coupon" | "team" | "sign-in" | "listing" | "complaint" | "data" | "settings" | "incident" | "template" | "export" | "document";

export interface AuditEntry {
  id: string;
  at: number;
  who: string;
  did: string;
  on: string;
  from: string;
  kind: AuditKind;
}

export interface AdminState {
  v: 1;
  /** When this demo session started; 0 until the page runs in a browser. */
  base: number;
  audit: AuditEntry[];
  suspended: Record<string, { at: number; reason: string }>;
  approved: Record<string, number>;
  notes: Record<string, Note[]>;
  tickets: Record<string, { status?: TicketStatus; assignee?: string | null; linkedOrder?: string }>;
  thread: Record<string, Msg[]>;
  coupons: Coupon[];
  complaints: Record<string, { ackAt?: number; exportAt?: number }>;
  reports: Record<string, { state: "open" | "asked" | "hidden" | "kept"; at: number; reason?: string }>;
  deletions: DeletionJob[];
  team: Member[];
  templates: Template[];
  flags: Record<string, boolean>;
  ai: Record<string, boolean>;
  aiPaused: boolean;
  breach: { no: number; startedAt: number; closedAt: number | null; ticks: (number | null)[]; note: string };
  webhookFixedAt: number | null;
  session: { email: string; trusted: boolean; signedInAt: number | null; recoveryLeft: number };
}

const KEY = "vyapaarmate.admin.v1";
const TTL = 6 * HOUR;

const uid = () => Math.random().toString(36).slice(2, 10);

function fresh(base: number): AdminState {
  return {
    v: 1,
    base,
    audit: base
      ? [
          { id: "a1", at: base - 35 * MIN, who: "Admin", did: "Lifted suspension", on: "Shop: Spice Box", from: ME_FROM, kind: "shop" },
          { id: "a2", at: base - 56 * MIN, who: "Sravani", did: "Resolved ticket", on: "T-20479", from: "Vijayawada, 106.xx.xx.4", kind: "ticket" },
          { id: "a3", at: base - 69 * MIN, who: "Manjunath", did: "Hid item", on: "Healthy Bites: “Cures diabetes”", from: "Bengaluru, 49.xx.xx.30", kind: "listing" },
          { id: "a4", at: base - 4 * HOUR, who: "Admin", did: "Switched off coupon", on: "DIWALI26", from: ME_FROM, kind: "coupon" },
          { id: "a5", at: base - 5 * HOUR - 17 * MIN, who: "Pooja", did: "Signed in", on: "Two-step: authenticator", from: "Delhi, 122.xx.xx.8", kind: "sign-in" }
        ]
      : [],
    suspended: {},
    approved: {},
    notes: {},
    tickets: {},
    thread: {},
    coupons: COUPONS,
    complaints: {},
    reports: Object.fromEntries(REPORTS.map((r) => [r.id, { state: r.state, at: base - r.ago * MIN }])),
    deletions: DELETIONS,
    team: TEAM,
    templates: TEMPLATES,
    flags: Object.fromEntries(FLAGS.map((f) => [f.key, f.on])),
    ai: Object.fromEntries(AI_SWITCHES.map((f) => [f.key, f.on])),
    aiPaused: false,
    breach: { no: 3, startedAt: base - BREACH_AGO * MIN, closedAt: null, ticks: [base - (BREACH_AGO - 6) * MIN, base - (BREACH_AGO - 10) * MIN, base - (BREACH_AGO - 31) * MIN, null, null, null], note: base ? `${time(base - BREACH_AGO * MIN)} alert from export monitor; ${time(base - (BREACH_AGO - 6) * MIN)} links disabled.` : "" },
    webhookFixedAt: null,
    session: { email: ME_EMAIL, trusted: false, signedInAt: null, recoveryLeft: 10 }
  };
}

const SERVER = fresh(0);
let state: AdminState = SERVER;
let loaded = false;
const listeners = new Set<() => void>();
let saveTimer = 0;

function load(): AdminState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as AdminState;
      if (saved.v === 1 && saved.base && Date.now() - saved.base < TTL) return saved;
    }
  } catch {
    // Storage blocked: start over for this visit.
  }
  return fresh(Date.now());
}

function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = load();
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY || !event.newValue) return;
    try {
      state = JSON.parse(event.newValue) as AdminState;
      listeners.forEach((l) => l());
    } catch {
      // Ignore a half-written value; the next write fixes it.
    }
  });
}

function subscribe(listener: () => void) {
  ensure();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => {
  ensure();
  return state;
};
const getServerSnapshot = () => SERVER;

/** The team console's demo state. Server HTML uses the empty state; the browser's arrives after. */
export function useAdmin() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function update(fn: (s: AdminState) => AdminState) {
  ensure();
  state = fn(state);
  listeners.forEach((l) => l());
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Full or blocked storage: the change still holds for this tab.
    }
  }, 150);
}

/** Writes an entry to the demo audit log (newest first). */
export function audit(did: string, on: string, kind: AuditKind) {
  update((s) => ({ ...s, audit: [{ id: uid(), at: Date.now(), who: ME, did, on, from: ME_FROM, kind }, ...s.audit].slice(0, 400) }));
}

export function newId() {
  return uid();
}

/** Starts the console's demo over (used by sign-out). */
export function resetAdmin() {
  update(() => fresh(Date.now()));
}

