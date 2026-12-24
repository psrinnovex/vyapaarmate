import type { RegisterShopArgs, ShopKind } from "@shared/sync/model";
import type { MenuDraft } from "@shared/menu-draft";
import { stateOf } from "@shared/billing/place";
import { CHECKS, cleanMobile } from "../checks";
import { FOUNDING_PRO_MONTHLY, MONTHLY_PRICE, periodEnd } from "@shared/billing/plans";

/**
 * Registering a shop (B01 to B13): the answers and the rules, as the website's screens/join/parts
 * (join.tsx, documents.tsx, review.tsx, menu.tsx, plan-store.ts) have them. Pure functions.
 */

export type Kind = "tiffin" | "restaurant" | "bakery" | "kirana" | "salon" | "clinic" | "other";
export const KINDS: { value: Kind; label: string }[] = [
  { value: "tiffin", label: "Tiffin centre" },
  { value: "restaurant", label: "Restaurant" },
  { value: "bakery", label: "Bakery" },
  { value: "kirana", label: "Kirana" },
  { value: "salon", label: "Salon" },
  { value: "clinic", label: "Clinic" },
  { value: "other", label: "Other" },
];
export const isFoodKind = (k: string) => k === "tiffin" || k === "restaurant" || k === "bakery";
/**
 * Where FSSAI applies, as on the website: food shops must have it; a kirana sells packaged food, so
 * it may give one. Salons, clinics and other businesses are never asked for it.
 */
export const fssaiApplies = (k: string) => isFoodKind(k) || k === "kirana";

/** Step 2 is done once every code needed is verified: the email code alone while phone codes are off. */
export const codesVerified = (d: { phoneOk: boolean; emailOk: boolean }, byEmail: boolean) => (byEmail || d.phoneOk) && d.emailOk;

export interface DocFile {
  name: string;
  size: number;
  type: string;
  /** The picture on this phone, for the preview (gone after the app's cache is cleared). */
  uri?: string;
  at: number;
  demo?: boolean;
  /** Real registration: the uploaded private document ("m_<id>.doc"). */
  ref?: string;
}

export interface PlanPayment {
  plan: "growth" | "pro";
  amount: number;
  cycle: "month" | "year";
  method: "autopay" | "once";
  at: number;
  ref: string;
  invoice: string;
}

export interface JoinData {
  owner: string;
  phone: string;
  email: string;
  adult: boolean;
  agree: boolean;
  phoneOk: boolean;
  emailOk: boolean;
  shopName: string;
  shopLocal: string;
  /** The signboard script the local-language name is written in. */
  signScript?: "te" | "kn" | "hi";
  /** The owner typed the local-language name themselves instead of the one written for them. */
  localByHand?: boolean;
  kind: Kind;
  address: string;
  pincode: string;
  hours: string;
  legalName: string | null;
  pan: string;
  gst: "none" | "composition" | "regular";
  gstin: string;
  fssai: string;
  fssaiTo: string;
  clinicReg: string;
  upi: string;
  upiName: string;
  cash: boolean;
  cashfree: { holder: string; account: string; ifsc: string; bank: string } | null;
  docs: Record<string, DocFile | null>;
  plan: "pro" | "free" | "growth";
  billingAddress: string;
  billingGstin: string;
  cycle: number;
  payMethod: "autopay" | "once";
  payFailNext: boolean;
  payPlan: "growth" | "pro";
  /** Set when the payment screens were opened from the plan pages in settings. */
  returnTo: "plan" | null;
  /** Real data: a paid plan chosen at sign-up is paid once the business exists (B08 after B09). */
  payAfterRegister: boolean;
  /** The shop's pin and how far its customers come from (docs/reach.md). */
  geo: { lat: number; lng: number } | null;
  reachKm: number;
  /** Set once sample values saved by an older version have been cleared (clearSamples). */
  samplesCleared?: boolean;
  /** A signed-in owner registering another business: steps 1 and 2 are skipped, and step 3 asks for the shop's mobile. */
  another?: boolean;
  payment: PlanPayment | null;
  failReason: string;
  agreeSeller: boolean;
  agreeData: boolean;
  agreePrivacy: boolean;
  agreeTrue: boolean;
  submittedAt: number | null;
  shopId: string | null;
  review: "none" | "waiting" | "changes" | "approved";
  reviewAt: number | null;
  reviewNote: string;
  reviewSnap: { legalName: string; doc: number } | null;
  /** The shop's status the last time we looked, so a resend isn't undone by an old copy. */
  worldStatus: string | null;
  ready: Record<string, boolean>;
  menuText: string;
  menuAdded: number;
  /** The menu built while joining: sections and their items, kept on this phone until the owner adds it (features/menu-draft.ts). */
  menuDraft: MenuDraft | null;
  /** Real sign-in: the codes the server sent (and, in development, what they are). */
  phoneOtp: { otpId: string; devCode?: string } | null;
  emailOtp: { otpId: string; devCode?: string } | null;
}

/** The demo starts filled in with Sri Sai Tiffins, as on the website. */
export const DEMO_JOIN: JoinData = {
  owner: "Venkata Ramana",
  phone: "90000 00101",
  email: "ramana@example.com",
  adult: true,
  agree: false,
  phoneOk: false,
  emailOk: false,
  shopName: "Sri Sai Tiffins",
  shopLocal: "శ్రీ సాయి టిఫిన్స్",
  kind: "tiffin",
  address: "Shop 4, Benz Circle Road, Vijayawada",
  pincode: "520010",
  hours: "6:30 am to 10:30 pm, every day",
  legalName: null,
  pan: "ABCDE1234F",
  gst: "regular",
  gstin: "37ABCDE1234F1ZZ",
  fssai: "10019022000123",
  fssaiTo: "Valid to 03/2028",
  clinicReg: "",
  upi: "srisaitiffins@demo",
  upiName: "",
  cash: true,
  cashfree: null,
  docs: {
    pan: { name: "pan-card.jpg", size: 1_258_291, type: "image/jpeg", at: 0, demo: true },
    bank: { name: "cancelled-cheque.jpg", size: 845_000, type: "image/jpeg", at: 0, demo: true },
    fssai: null,
    gst: null,
    clinic: null,
  },
  plan: "pro",
  billingAddress: "12-3-45, Benz Circle, Vijayawada 520010",
  billingGstin: "",
  cycle: 0,
  payMethod: "autopay",
  payFailNext: false,
  payPlan: "growth",
  returnTo: null,
  payAfterRegister: false,
  payment: null,
  failReason: "",
  agreeSeller: true,
  agreeData: true,
  agreePrivacy: false,
  agreeTrue: false,
  submittedAt: null,
  shopId: null,
  review: "none",
  reviewAt: null,
  reviewNote: "",
  reviewSnap: null,
  worldStatus: null,
  ready: { menu: true, hours: true, upi: true, whatsapp: true, qr: false, staff: false, test: false },
  menuText: "Idli 2 pcs 40\nMasala dosa 80\nGhee podi dosa 90\nPesarattu 70\nFilter coffee 25",
  menuAdded: 0,
  menuDraft: null,
  phoneOtp: null,
  emailOtp: null,
  geo: { lat: 16.4995, lng: 80.6564 },
  reachKm: 10,
};

/** A real registration starts empty. */
export const REAL_JOIN: JoinData = {
  ...DEMO_JOIN,
  owner: "",
  phone: "",
  email: "",
  adult: false,
  shopName: "",
  shopLocal: "",
  address: "",
  pincode: "",
  hours: "",
  pan: "",
  gstin: "",
  fssai: "",
  fssaiTo: "",
  upi: "",
  docs: { pan: null, bank: null, fssai: null, gst: null, clinic: null },
  geo: null,
  billingAddress: "",
  agreeSeller: false,
  agreeData: false,
  agree: false,
  agreePrivacy: false,
  agreeTrue: false,
  ready: { menu: false, hours: false, upi: false, whatsapp: false, qr: false, staff: false, test: false },
  menuText: "",
  menuDraft: null,
  samplesCleared: true,
};

const TEXT_FIELDS = ["owner", "phone", "email", "shopName", "shopLocal", "address", "pincode", "hours", "pan", "gstin", "fssai", "fssaiTo", "upi", "billingAddress", "menuText"] as const;

/**
 * Answers saved on a phone by an older version could still hold the sample values (and ticks the
 * owner never gave): those are cleared once, so the fields show empty with grey examples. Anything
 * the owner typed stays.
 */
export function clearSamples(d: JoinData, saved: Partial<JoinData> = d): JoinData {
  if (saved.samplesCleared) return d;
  if (d.submittedAt) return { ...d, samplesCleared: true };
  const next: JoinData = { ...d, samplesCleared: true };
  const sample = DEMO_JOIN as unknown as Record<string, unknown>;
  const out = next as unknown as Record<string, unknown>;
  for (const key of TEXT_FIELDS) if (out[key] === sample[key]) out[key] = "";
  if (next.legalName === `${DEMO_JOIN.shopName} (Proprietor: ${DEMO_JOIN.owner})`) next.legalName = null;
  next.docs = Object.fromEntries(Object.entries(next.docs ?? {}).map(([k, v]) => [k, v && (v as { demo?: boolean }).demo ? null : v])) as JoinData["docs"];
  if (next.geo && next.geo.lat === DEMO_JOIN.geo?.lat && next.geo.lng === DEMO_JOIN.geo?.lng) next.geo = null;
  next.adult = false;
  next.agree = false;
  next.agreeSeller = false;
  next.agreeData = false;
  return next;
}

/** "98490 12345", as the mobile fields show a number. */
const typedMobile = (v: string) => {
  const d = cleanMobile(v);
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
};

/**
 * The answers a signed-in owner starts another registration with: who they are is already known.
 * While codes go by email an account can have no mobile, so the number of the business open now
 * is the starting point; step 3 shows it to keep or change.
 */
export function anotherBusinessAnswers(account: { name: string; phone: string | null; email: string | null }, shopPhone?: string | null): JoinData {
  return {
    ...REAL_JOIN,
    owner: account.name,
    phone: typedMobile(account.phone || shopPhone || ""),
    email: account.email ?? "",
    adult: true,
    agree: true,
    phoneOk: true,
    emailOk: true,
    another: true,
  };
}

/**
 * Until the business is sent, step 3 asks for the shop's mobile for another business, and whenever
 * no good number is known yet. Fixing a business already sent doesn't send the number again.
 */
export const asksShopPhone = (d: Pick<JoinData, "another" | "phone" | "shopId">) => !d.shopId && (Boolean(d.another) || CHECKS.mobile(d.phone) !== null);

/** The legal name as typed, or built from the owner's own answers (empty until both are given). */
export const legalNameOf = (d: Pick<JoinData, "legalName" | "shopName" | "owner">) =>
  d.legalName ?? (d.shopName.trim() && d.owner.trim() ? `${d.shopName.trim()} (Proprietor: ${d.owner.trim()})` : "");
export const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "your-shop";
export const upiNameOf = (d: Pick<JoinData, "upiName" | "shopName">) => (d.upiName || d.shopName).toUpperCase();

export const KIND_MAP: Record<Kind, ShopKind> = { tiffin: "tiffin", restaurant: "kitchen", bakery: "bakery", kirana: "kirana", salon: "salon", clinic: "clinic", other: "kirana" };

function scriptOf(text: string): RegisterShopArgs["script"] {
  if (/[ಀ-೿]/.test(text)) return "kn";
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  return "te";
}

/** What "Send for approval" sends: the shop.register mutation's answers. */
export function registerArgs(d: JoinData): RegisterShopArgs {
  const parts = d.address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    name: d.shopName,
    local: d.shopLocal,
    script: d.signScript ?? scriptOf(d.shopLocal),
    kind: KIND_MAP[d.kind],
    area: parts.length > 1 ? parts[parts.length - 2] : parts[0] ?? "",
    city: parts[parts.length - 1] ?? "",
    state: stateOf({ gstin: d.gstin, pincode: d.pincode }),
    phone: cleanMobile(d.phone),
    owner: d.owner,
    legalName: legalNameOf(d),
    address: `${d.address}, ${d.pincode}`,
    gstin: d.gst === "none" || d.kind === "clinic" ? "" : d.gstin,
    fssai: fssaiApplies(d.kind) ? d.fssai.replace(/\D/g, "") : "",
    upi: d.upi,
    plan: d.plan === "free" ? "FREE" : "PRO",
    geo: d.geo ?? null,
    reachKm: d.reachKm ?? 10,
  };
}

// ---------- B06 documents ----------

export interface DocRow {
  key: string;
  title: string;
  sub: string;
  needed: boolean;
  skip?: string;
}

export function docRows(d: Pick<JoinData, "kind" | "clinicReg" | "gst" | "fssai">): DocRow[] {
  const clinic = d.kind === "clinic";
  const food = isFoodKind(d.kind);
  const rows: DocRow[] = [
    { key: "pan", title: "PAN card", sub: "A clear photo of the front", needed: true },
    { key: "bank", title: "Bank proof", sub: "Cancelled cheque or a statement page", needed: true },
  ];
  if (clinic) rows.push({ key: "clinic", title: "Clinic registration", sub: "The certificate from your state", needed: !!d.clinicReg.trim(), skip: d.clinicReg.trim() ? undefined : "Not needed: you left the number blank" });
  else if (food) rows.push({ key: "fssai", title: "FSSAI registration", sub: "Needed for food shops", needed: true });
  else if (fssaiApplies(d.kind) && d.fssai.replace(/\D/g, "")) rows.push({ key: "fssai", title: "FSSAI registration", sub: "The certificate for the number you gave", needed: true });
  rows.push({
    key: "gst",
    title: "GST certificate",
    sub: "From the GST portal",
    needed: !clinic && d.gst !== "none",
    skip: clinic ? "Not needed: clinics are exempt" : d.gst === "none" ? "Not needed: you said you're not registered" : undefined,
  });
  return rows;
}

export const MAX_DOC = 5 * 1024 * 1024;
export const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** Why a picked document can't be used, or null. */
export function docProblem(file: { name: string; type: string; size?: number }) {
  if (!/^image\/|^application\/pdf$/.test(file.type)) return "Choose a photo (JPG or PNG) or a PDF.";
  if (file.size && file.size > MAX_DOC) return `This file is ${mb(file.size)}. Choose one up to 5 MB, or take a photo instead.`;
  if (/aadh?aar/i.test(file.name)) return "This looks like an Aadhaar card. We never need Aadhaar; choose the document named here.";
  return null;
}

// ---------- B10 and B11 the team's review ----------

export const DEMO_NOTE = "The FSSAI photo is blurry, and the legal name must match the PAN.";

export function docsList(d: Pick<JoinData, "kind" | "gst" | "clinicReg">) {
  const parts = ["PAN"];
  if (d.kind !== "clinic" && d.gst !== "none") parts.push("GSTIN");
  if (isFoodKind(d.kind)) parts.push("FSSAI licence");
  if (d.kind === "clinic" && d.clinicReg) parts.push("clinic registration");
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

/** The snapshot kept when the team asks for changes, so each item turns Fixed once its answer changes. */
export const reviewSnapOf = (d: JoinData) => ({ legalName: legalNameOf(d), doc: (isFoodKind(d.kind) ? d.docs.fssai : d.docs.pan)?.at ?? 0 });

export type FixTarget = "shop" | "documents" | "legal" | "legalClinic";

export interface FixItem {
  key: string;
  title: string;
  note: string;
  to: FixTarget | null;
  fixed: boolean;
}

export function fixItems(d: JoinData): FixItem[] {
  const snap = d.reviewSnap ?? { legalName: legalNameOf(d), doc: -1 };
  const food = isFoodKind(d.kind);
  const doc = food ? d.docs.fssai : d.docs.pan;
  const items: FixItem[] = [];
  if (d.reviewNote && d.reviewNote !== DEMO_NOTE) items.push({ key: "note", title: "Note from the team", note: d.reviewNote, to: "shop", fixed: false });
  items.push({
    key: "doc",
    title: food ? "FSSAI registration" : "PAN card",
    note: food ? "The photo is blurry; we can't read the number or expiry date. Please add a clear photo or the PDF." : "The photo is blurry; we can't read the number. Please add a clear photo or the PDF.",
    to: "documents",
    fixed: !!doc && doc.at > snap.doc && snap.doc >= 0,
  });
  items.push({
    key: "legal",
    title: "Legal name",
    note: d.owner === DEMO_JOIN.owner ? 'The name on PAN is "Venkata Ramana Kolli". Use that, with the shop name after it.' : "The name doesn't match your PAN. Use it exactly as on PAN, with the shop name after it.",
    to: d.kind === "clinic" ? "legalClinic" : "legal",
    fixed: legalNameOf(d) !== snap.legalName,
  });
  return items;
}

// ---------- B12 get ready ----------

export const READY_WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "All seven"];
export type ReadyTarget = "menu" | "profile" | "bank" | "whatsapp" | "qr" | "staff" | "test";
export const READY_TASKS: { key: string; label: string; action: string; to: ReadyTarget }[] = [
  { key: "menu", label: "Add your menu", action: "Add", to: "menu" },
  { key: "hours", label: "Set your hours", action: "Set", to: "profile" },
  { key: "upi", label: "Check your UPI ID", action: "Check", to: "bank" },
  { key: "whatsapp", label: "Connect WhatsApp updates", action: "Connect", to: "whatsapp" },
  { key: "qr", label: "Print your QR standee", action: "Print", to: "qr" },
  { key: "staff", label: "Invite your staff", action: "Invite", to: "staff" },
  { key: "test", label: "Place a test order", action: "Try it", to: "test" },
];
export const readyDone = (d: Pick<JoinData, "ready" | "menuAdded">, key: string) => !!d.ready[key] || (key === "menu" && d.menuAdded > 0);

// ---------- B13 quick menu ----------

export interface ParsedLine {
  name: string;
  price: number | null;
  line: string;
  dup: boolean;
}

/** "Idli 2 pcs 40" becomes Idli, 2 pieces at ₹40: the last number on a line is its price (paise). */
export function parseMenu(text: string): ParsedLine[] {
  const seen = new Set<string>();
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*?)[\s,:-]*(?:₹|rs\.?\s*)?(\d{1,5}(?:\.\d{1,2})?)\s*(?:\/-)?$/i);
      let name = (m ? m[1] : line).trim().replace(/[\s,:-]+$/, "");
      name = name.replace(/\s(\d+)\s*(pcs?|pieces?)$/i, ", $1 pieces");
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const key = name.toLowerCase();
      const dup = seen.has(key);
      seen.add(key);
      return { name, price: m && name ? Math.round(Number(m[2]) * 100) : null, line, dup };
    });
}

export const goodItems = (items: ParsedLine[]) => items.filter((i) => i.price !== null && i.price > 0 && !i.dup);

// ---------- plans (B07, B08, B50, B60, B61) ----------

/** Monthly price before GST, in paise; yearly is ten months (two free). */
const planPrice = (plan: "growth" | "pro") => (plan === "growth" ? MONTHLY_PRICE.growth : FOUNDING_PRO_MONTHLY);
export const PLAN_LABEL = { growth: "Growth", pro: "Pro" } as const;

export function priceFor(plan: "growth" | "pro", cycle: number) {
  const base = planPrice(plan) * (cycle === 1 ? 10 : 1);
  const gst = Math.round(base * 0.18);
  return { base, gst, total: base + gst };
}

const longDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" });
export const dayMonth = (at: number) => longDate.format(at);

/** The end of a paid period that starts at `at`, on India's calendar. */
export const addPeriod = (at: number, cycle: "month" | "year") => periodEnd(at, cycle);

/** The demo payment result (plan payment is not live on the server yet). */
export function demoPayment(plan: "growth" | "pro", cycle: number, method: "autopay" | "once", at: number): PlanPayment {
  return {
    plan,
    amount: priceFor(plan, cycle).total,
    cycle: cycle === 1 ? "year" : "month",
    method,
    at,
    ref: String(433900000000 + (at % 99999999)),
    invoice: `PSHR/26-27/0${1800 + (at % 199)}`,
  };
}
