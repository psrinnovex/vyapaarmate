/**
 * What the VyapaarMate team sets for the whole platform from the team console (Settings): company
 * details, plan prices, the oldest app versions, a notice for the apps and what is paused. Shared by
 * the server, the website and the phone apps. The server reads it from vm.platform_setting
 * (server/platform.ts) and hands it to the screens; features/company and features/billing/plans read
 * it from here each time they are asked, so a change shows without a release. Nothing secret is here.
 */

import { FIRST_CITIES, type Served } from "./cities";
import type { Festival } from "./festivals";

export interface CompanyFacts {
  cin: string | null;
  gstin: string | null;
  office: string | null;
  email: string | null;
  phone: string | null;
  grievanceName: string | null;
  grievanceEmail: string | null;
  grievancePhone: string | null;
  supportPhone: string | null;
  courtsCity: string | null;
}

/** Growth and Pro a month from a day on, in paise before GST. A year is always ten months. */
export interface PriceChange {
  from: number;
  growth: number;
  pro: number;
}

export type AppName = "customer" | "business";

export interface AppRule {
  /** The oldest version that may still order and pay. */
  min: string;
  /** Where the update button goes; null means Google Play. */
  link: string | null;
}

export interface AppNotice {
  id: string;
  text: string;
  to: AppName | "both";
  until: number;
}

export interface PlatformFacts {
  company: Partial<CompanyFacts>;
  /** Every change of the plan prices, oldest first. None: the built-in prices. */
  prices: PriceChange[];
  apps: Record<AppName, AppRule>;
  notice: AppNotice | null;
  paused: { orders: boolean; signups: boolean };
  /** Whether everyone may use VyapaarMate, or only the team and people it invited (features/launch.ts); `day` is the day it opens, when told. */
  launch: { open: boolean; day: number | null };
  /** The cities customers find shops in and new shops join from (features/cities.ts). */
  served: Served;
  /** Each app's everyday icon, chosen by the team; null is VyapaarMate's own (features/festivals.ts). */
  icons: Record<AppName, string | null>;
  /** The festivals on now and coming soon. */
  festivals: Festival[];
}

export const PLATFORM_DEFAULTS: PlatformFacts = {
  company: {},
  prices: [],
  apps: { customer: { min: "1.0.0", link: null }, business: { min: "1.0.0", link: null } },
  notice: null,
  paused: { orders: false, signups: false },
  launch: { open: true, day: null },
  served: FIRST_CITIES,
  icons: { customer: null, business: null },
  festivals: []
};

/** The newest version of the phone apps (apps/mobile/app.config.ts); a test keeps the two the same. */
export const APP_RELEASE = "1.0.11";

/** What customers are told while ordering is paused. */
export const ORDERS_PAUSED = "Ordering on VyapaarMate is paused for a short while. Try again soon, or call the shop";
export const SIGNUPS_PAUSED = "New accounts are paused for a short while. Try again soon";

/** One copy per process: on a server, pages, their client components and the API each load this module separately. */
const shared = globalThis as { __vmPlatform?: { facts: PlatformFacts; listeners: Set<() => void> } };
const state = (shared.__vmPlatform ??= { facts: PLATFORM_DEFAULTS, listeners: new Set() });

export const platformFacts = () => state.facts;

/** Takes what the server sent; parts it lacks (an older answer) keep their defaults. */
export function setPlatform(next: Partial<PlatformFacts> | null) {
  const merged: PlatformFacts = { ...PLATFORM_DEFAULTS, ...next, apps: { ...PLATFORM_DEFAULTS.apps, ...next?.apps }, paused: { ...PLATFORM_DEFAULTS.paused, ...next?.paused }, launch: { ...PLATFORM_DEFAULTS.launch, ...next?.launch }, served: next?.served ?? PLATFORM_DEFAULTS.served, icons: { ...PLATFORM_DEFAULTS.icons, ...next?.icons } };
  if (JSON.stringify(merged) === JSON.stringify(state.facts)) return;
  state.facts = merged;
  for (const tell of [...state.listeners]) tell();
}

export function onPlatform(listener: () => void) {
  state.listeners.add(listener);
  return () => void state.listeners.delete(listener);
}

/** The notice an app's people should see now, or null. */
export function noticeFor(app: AppName, now = Date.now(), from: PlatformFacts = state.facts) {
  const { notice } = from;
  return notice && now < notice.until && (notice.to === "both" || notice.to === app) ? notice : null;
}

/** The lines an app shows above its screens: what is paused, then the team's notice (which can be hidden). */
export function barsFor(app: AppName, now = Date.now(), from: PlatformFacts = state.facts): { id: string; text: string; canHide: boolean }[] {
  const bars: { id: string; text: string; canHide: boolean }[] = [];
  if (from.paused.orders) bars.push({ id: "orders-paused", text: app === "customer" ? ORDERS_PAUSED : "Online ordering is paused by VyapaarMate for a short while. Counter bills work as usual", canHide: false });
  const notice = noticeFor(app, now, from);
  if (notice) bars.push({ id: notice.id, text: notice.text, canHide: true });
  return bars;
}

// ---------------------------------------------------------------- app versions

export const versionPattern = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/** -1, 0 or 1 for two "1.2.3" versions; missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Why an app rule can't be saved, or null. */
export function appRuleProblem(rule: AppRule): string | null {
  if (!versionPattern.test(rule.min)) return "Write the version as three numbers, like 1.0.6";
  if (compareVersions(rule.min, APP_RELEASE) > 0) return `The newest app is ${APP_RELEASE}, so nobody could update to ${rule.min}`;
  if (rule.link && !/^https:\/\/[^\s]+\.[^\s]+$/.test(rule.link)) return "The download link starts with https://";
  return null;
}

// ---------------------------------------------------------------- notice

export const NOTICE_MAX = 160;
const DAY = 24 * 60 * 60 * 1000;

export function noticeProblem(notice: Pick<AppNotice, "text" | "until">, now: number): string | null {
  const text = notice.text.trim();
  if (text.length < 5) return "Write the notice";
  if (text.length > NOTICE_MAX) return `Keep the notice under ${NOTICE_MAX} letters`;
  if (!Number.isFinite(notice.until) || notice.until <= now) return "Choose an end time that is still to come";
  if (notice.until > now + 60 * DAY) return "A notice can stay for 60 days at most";
  return null;
}

// ---------------------------------------------------------------- plan prices

/** The seller agreement promises at least this many days before a price goes up (features/legal.ts). */
export const PRICE_NOTICE_DAYS = 30;
const IST_MS = 330 * 60 * 1000;
/** 00:00 in India on the day of `at`. */
export const istStart = (at: number) => Math.floor((at + IST_MS) / DAY) * DAY - IST_MS;

/** The first day a change may start: today when nothing goes up, else after the promised notice. */
export function earliestPriceDay(current: { growth: number; pro: number }, wanted: { growth: number; pro: number }, now: number) {
  const rises = wanted.growth > current.growth || wanted.pro > current.pro;
  return istStart(now) + (rises ? PRICE_NOTICE_DAYS * DAY : 0);
}

/** Why a price change can't be saved, or null. `floor` is what Founding shops pay for Pro, locked. */
export function priceProblem(current: { growth: number; pro: number }, wanted: PriceChange, now: number, floor: number): string | null {
  for (const price of [wanted.growth, wanted.pro]) if (!Number.isInteger(price) || price % 100 || price < 4_900 || price > 999_900) return "Prices are whole rupees, from ₹49 to ₹9,999 a month";
  if (wanted.pro <= wanted.growth) return "Pro costs more than Growth";
  if (wanted.pro < floor) return `Pro can't go under ₹${floor / 100}, the locked Founding price`;
  if (wanted.growth === current.growth && wanted.pro === current.pro) return "These are the prices now";
  if (wanted.growth > current.growth * 2 || wanted.pro > current.pro * 2) return "Raise a price to double at most, so UPI AutoPay approvals still cover it";
  if (wanted.from < earliestPriceDay(current, wanted, now)) {
    return wanted.from < istStart(now) ? "Choose today or a later day" : `Shops are promised ${PRICE_NOTICE_DAYS} days' notice before a price goes up. Choose a later day`;
  }
  if (wanted.from > now + 366 * DAY) return "Choose a day within a year";
  return null;
}
