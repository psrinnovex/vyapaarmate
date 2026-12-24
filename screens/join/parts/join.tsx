"use client";

import Link, { useRouter } from "@/ui/link";
import { useMemo, type ReactNode } from "react";
import { deviceClient, syncMode } from "@/features/sync/runtime";
import { becomeOwnerOf } from "@/features/sync/account";
import type { MyBusiness } from "@/features/sync/businesses";
import type { Account } from "@/features/sync/remote";
import type { RegisterShopArgs, ShopKind } from "@/features/sync/model";
import type { Answered } from "@/features/sync/client";
import { Icon } from "@/ui/vm";
import { cleanMobile, typedMobile } from "./checks";
import { useFormController, type FormValues } from "./form";
import { createStore } from "./store";
import { stateOf } from "@/features/billing/place";
import { saveDraft, type MenuDraft } from "@/features/menu-draft";
import { setLocal } from "@/screens/console/parts/shop-ops-store";

export type Kind = "tiffin" | "restaurant" | "bakery" | "kirana" | "salon" | "clinic" | "other";
export const KINDS: { value: Kind; label: string }[] = [
  { value: "tiffin", label: "Tiffin centre" },
  { value: "restaurant", label: "Restaurant" },
  { value: "bakery", label: "Bakery" },
  { value: "kirana", label: "Kirana" },
  { value: "salon", label: "Salon" },
  { value: "clinic", label: "Clinic" },
  { value: "other", label: "Other" }
];
export const isFoodKind = (k: string) => k === "tiffin" || k === "restaurant" || k === "bakery";
/**
 * Where FSSAI applies: food shops must have it; a kirana sells packaged food, so it may give one.
 * Salons, clinics and other businesses are never asked for it.
 */
export const fssaiApplies = (k: string) => isFoodKind(k) || k === "kirana";

export interface DocFile {
  name: string;
  size: number;
  type: string;
  /** A small picture of the page, kept so the preview survives a reload. */
  thumb?: string;
  at: number;
  demo?: boolean;
  /** Real registration: the uploaded document ("m_<id>.doc"). */
  ref?: string;
}

export interface Payment {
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
  /** Real data: a paid plan chosen at B07 is paid right after registering. */
  payAfterRegister?: boolean;
  /** Set when the payment screens were opened from the console's plan pages. */
  returnTo: string | null;
  payment: Payment | null;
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
  /** The shop's status in the demo world the last time we looked, so a resend isn't undone. */
  worldStatus: string | null;
  ready: Record<string, boolean>;
  menuText: string;
  menuAdded: number;
  /** The menu built while joining: sections and their items, kept here until the owner adds it. */
  menuDraft: MenuDraft | null;
  /** The shop's pin and how far its customers come from (docs/reach.md). */
  geo: { lat: number; lng: number } | null;
  reachKm: number;
  /** Set once sample values saved by an older version have been cleared (clearSamples). */
  samplesCleared?: boolean;
  /** Real sign-in: the codes the server sent (and, in development, what they are). */
  phoneOtp?: { otpId: string; devCode?: string } | null;
  emailOtp?: { otpId: string; devCode?: string } | null;
  /** An owner already signed in is adding another business: who they are is known, so it starts at B03. */
  another?: boolean;
}

/** The sample registration (Sri Sai Tiffins): the examples shown in the fields, never their values. */
const DEMO_JOIN: JoinData = {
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
    clinic: null
  },
  plan: "pro",
  billingAddress: "12-3-45, Benz Circle, Vijayawada 520010",
  billingGstin: "",
  cycle: 0,
  payMethod: "autopay",
  payFailNext: false,
  payPlan: "growth",
  returnTo: null,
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
  geo: { lat: 16.4995, lng: 80.6564 },
  reachKm: 10
};

/**
 * Every registration starts empty, in the demo too: the sample answers (Sri Sai Tiffins) are only
 * shown as grey examples inside the fields (placeholders), never as typed values, and nothing is
 * ticked for the owner. Choices keep a sensible first option.
 */
export const JOIN_DEFAULTS: JoinData = {
  ...DEMO_JOIN,
  owner: "",
  phone: "",
  email: "",
  adult: false,
  agree: false,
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
  billingAddress: "",
  agreeSeller: false,
  agreeData: false,
  agreePrivacy: false,
  agreeTrue: false,
  ready: { menu: false, hours: false, upi: false, whatsapp: false, qr: false, staff: false, test: false },
  menuText: "",
  menuDraft: null,
  geo: null,
  samplesCleared: true
};

const TEXT_FIELDS = ["owner", "phone", "email", "shopName", "shopLocal", "address", "pincode", "hours", "pan", "gstin", "fssai", "fssaiTo", "upi", "billingAddress", "menuText"] as const;

/**
 * Answers saved in a browser before this change could still hold the sample values (and ticks
 * nobody gave): those are cleared once, so the owner sees empty fields with examples. Anything the
 * owner typed themselves stays.
 */
function clearSamples(d: JoinData, saved: Partial<JoinData>): JoinData {
  if (saved.samplesCleared) return d;
  if (d.submittedAt) return { ...d, samplesCleared: true };
  const next: JoinData = { ...d, samplesCleared: true };
  const sample = DEMO_JOIN as unknown as Record<string, unknown>;
  const out = next as unknown as Record<string, unknown>;
  for (const key of TEXT_FIELDS) if (out[key] === sample[key]) out[key] = "";
  if (next.legalName === `${DEMO_JOIN.shopName} (Proprietor: ${DEMO_JOIN.owner})`) next.legalName = null;
  next.docs = Object.fromEntries(Object.entries(next.docs ?? {}).map(([k, v]) => [k, v && (v as { demo?: boolean }).demo ? null : v])) as JoinData["docs"];
  if (next.geo && next.geo.lat === DEMO_JOIN.geo?.lat && next.geo.lng === DEMO_JOIN.geo?.lng) next.geo = null;
  // Ticks the sample came with were never the owner's own: ask again.
  next.adult = false;
  next.agree = false;
  next.agreeSeller = false;
  next.agreeData = false;
  return next;
}

export const joinStore = createStore<JoinData>("vm.join.v1", JOIN_DEFAULTS, clearSamples);

/** The legal name as typed, or built from the owner's own answers (empty until both are given). */
export const legalNameOf = (d: JoinData) => d.legalName ?? (d.shopName.trim() && d.owner.trim() ? `${d.shopName.trim()} (Proprietor: ${d.owner.trim()})` : "");
export const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "your-shop";
export const upiNameOf = (d: JoinData) => (d.upiName || d.shopName).toUpperCase();

/** The form adapter: every answer is saved as it is typed, so a reload or a back step keeps it. */
export function useJoinForm() {
  const data = joinStore.use();
  const values: FormValues = useMemo(
    () => ({
      get: (name) => (joinStore.get() as unknown as Record<string, unknown>)[name] ?? undefined,
      set: (name, value) => joinStore.set({ [name]: value } as Partial<JoinData>)
    }),
    []
  );
  // `get` reads the store directly; `data` re-renders the step when anything changes.
  const form = useFormController(values);
  return { data, form };
}

/** Where Continue goes: back to the fix list while the team has asked for changes. */
export function useStepNav() {
  const router = useRouter();
  return (href: string, back = false) => {
    const target = !back && joinStore.get().review === "changes" && href !== "/join/changes" ? "/join/changes" : href;
    router.push(target, { transitionTypes: [back ? "nav-back" : "nav-forward"] });
  };
}

// ---------- header pieces, as drawn on the boards ----------

export function StepBar({ n, marginTop = "6px" }: { n: number; marginTop?: string }) {
  return (
    <div className="step-bar" role="progressbar" aria-label="Registration progress" aria-valuemin={1} aria-valuemax={8} aria-valuenow={n} style={{ display: "grid", gridTemplateColumns: "repeat(8, minmax(0, 1fr))", gap: "4px", marginTop }}>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className={i < n ? "on" : ""} />
      ))}
    </div>
  );
}

export function BackLink({ href, size = 22 }: { href: string; size?: number }) {
  return (
    <Link
      aria-label="Back"
      style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
      href={href}
      transitionTypes={["nav-back"]}
    >
      <Icon name="back" size={size} />
    </Link>
  );
}

/** Back arrow and a title on one line, the step count under it (B04 clinic to B09). */
export function TitleHead({ back, title, step, suffix }: { back: string; title: string; step?: number; suffix?: string }) {
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <BackLink href={back} />
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          {title}
        </h1>
      </div>
      {step && (
        <>
          <p className="muted" style={{ fontSize: "14px", fontWeight: "600", marginTop: "2px" }}>
            Step {step} of 8{suffix ? `, ${suffix}` : ""}
          </p>
          <StepBar n={step} />
        </>
      )}
    </>
  );
}

/** Back arrow with the step count beside it (B03, B04). */
export function InlineHead({ back, step }: { back: string; step: number }) {
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
          href={back}
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" />
        </Link>
        <p className="muted" style={{ fontSize: "14px", fontWeight: "600" }}>
          Step {step} of 8
        </p>
      </div>
      <StepBar n={step} marginTop="4px" />
    </>
  );
}

export function DemoNote({ children }: { children: ReactNode }) {
  return (
    <p className="muted" style={{ fontSize: "13px", textAlign: "center" }}>
      {children}
    </p>
  );
}

// ---------- the demo world: registering the shop and the team's review ----------

export const KIND_MAP: Record<Kind, ShopKind> = { tiffin: "tiffin", restaurant: "kitchen", bakery: "bakery", kirana: "kirana", salon: "salon", clinic: "clinic", other: "kirana" };

function scriptOf(text: string): RegisterShopArgs["script"] {
  if (/[ಀ-೿]/.test(text)) return "kn";
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  return "te";
}

/**
 * The answers a signed-in owner starts another registration with (B03 onwards). While codes go by
 * email an account can have no mobile, so the number of the business open now is the starting
 * point; B03 shows it to keep or change.
 */
function freshFor(account: Pick<Account, "name" | "phone" | "email">, shopPhone?: string | null): JoinData {
  return { ...JOIN_DEFAULTS, owner: account.name, phone: typedMobile(account.phone || shopPhone || ""), email: account.email ?? "", adult: true, agree: true, phoneOk: true, emailOk: true, another: true };
}

/** Starts registering another business for this owner; the caller opens /join/shop. */
export function startAnotherBusiness(account: Pick<Account, "name" | "phone" | "email">, shopPhone?: string | null) {
  joinStore.set(freshFor(account, shopPhone));
}

/**
 * Before opening the waiting screen for one of the owner's businesses that this browser did not
 * register: starts it from what the server knows, so it follows that business.
 */
export function followBusiness(business: MyBusiness, account: Pick<Account, "name" | "phone" | "email">) {
  if (joinStore.get().shopId === business.id) return;
  const kind = (Object.keys(KIND_MAP) as Kind[]).find((k) => KIND_MAP[k] === business.kind) ?? "other";
  joinStore.set({
    ...freshFor(account, business.phone),
    shopName: business.name,
    shopLocal: business.local,
    kind,
    shopId: business.id,
    review: business.status === "REJECTED" ? "changes" : "waiting",
    reviewNote: business.reviewNote,
    worldStatus: business.status
  });
}

/**
 * Sends the answers to the server, where the team console sees them in Approvals. `saved` resolves
 * with the server's answer: it can still refuse (more businesses than the plan covers, registrations paused).
 */
export function registerShop(d: JoinData): { ok: true; shopId: string; saved: Promise<Answered> } | { ok: false; error: string } {
  const client = deviceClient("join:web");
  client.start();
  const parts = d.address.split(",").map((p) => p.trim()).filter(Boolean);
  const result = client.mutate("shop.register", {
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
    geo: d.geo,
    reachKm: d.reachKm
  });
  return result.ok ? { ok: true, shopId: `s_${result.id}`, saved: client.answered(result.id) } : { ok: false, error: result.error };
}

/** Runs `act` with a device's sync client once that device can see the shop (or gives up after 4 s). */
export function withShop(device: string, shopId: string, act: (client: ReturnType<typeof deviceClient>) => boolean) {
  const client = deviceClient(device);
  client.start();
  if (syncMode() === "remote") return withOwnShop(client, shopId, act);
  return new Promise<boolean>((resolve) => {
    let done = false;
    const attempt = () => {
      const snap = client.getSnapshot();
      if (done || !snap.ready || !snap.world.shops[shopId]) return;
      done = true;
      stop();
      resolve(act(client));
    };
    const stop = client.subscribe(attempt);
    attempt();
    window.setTimeout(() => {
      if (!done) {
        done = true;
        stop();
        resolve(false);
      }
    }, 4000);
  });
}

/**
 * Real data: the signed-in person acts on their own business. Just after registering, the server
 * makes them its owner; this waits for that, reloads as the owner, then acts (gives up after 15 s).
 */
async function withOwnShop(client: ReturnType<typeof deviceClient>, shopId: string, act: (client: ReturnType<typeof deviceClient>) => boolean) {
  if (client.actor.shopId !== shopId && client.actor.role !== "admin" && !(await becomeOwnerOf(shopId))) return false;
  return new Promise<boolean>((resolve) => {
    let done = false;
    const attempt = () => {
      const snap = client.getSnapshot();
      if (done || !snap.ready || !snap.world.shops[shopId] || (client.actor.shopId !== shopId && client.actor.role !== "admin")) return;
      done = true;
      stop();
      resolve(act(client));
    };
    const stop = client.subscribe(attempt);
    attempt();
    window.setTimeout(() => {
      if (!done) {
        done = true;
        stop();
        resolve(false);
      }
    }, 15_000);
  });
}

/** Plays the VyapaarMate team for the demo: approves the shop or sends it back with a note. */
export function teamReview(shopId: string, decision: "APPROVED" | "REJECTED", note?: string) {
  if (syncMode() === "remote") return Promise.resolve(false);
  return withShop("admin:web", shopId, (client) => client.getSnapshot().world.shops[shopId].status === decision || client.mutate("shop.review", { shopId, decision, note }).ok);
}

/**
 * Makes the menu built while joining the shop's own, as its owner (features/menu-draft.ts). Photos
 * already uploaded go on the items; the demo keeps its pictures on this device.
 */
export async function saveMenuDraft(shopId: string, draft: MenuDraft, food: boolean): Promise<{ added: number; error: string | null }> {
  const remote = syncMode() === "remote";
  let result: { added: number; error: string | null } = { added: 0, error: "Your shop is still loading. Try again in a moment" };
  await withShop(`owner:${shopId}`, shopId, (client) => {
    result = saveDraft({ mutate: (name, args) => client.mutate(name, args), world: () => client.getSnapshot().world }, shopId, draft, {
      food,
      photoOf: (photo) => (remote && photo && !/^(data|blob):/.test(photo) ? photo : undefined),
      kept: (item, itemId) => {
        if (!remote && item.photo) setLocal((st) => ({ items: { ...st.items, [itemId]: { ...st.items[itemId], photo: item.photo ?? undefined } } }));
      }
    });
    return !result.error;
  });
  return result;
}

