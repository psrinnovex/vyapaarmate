"use client";

import "@/screens/join/parts/forms.css";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { deviceClient, ownerKey, syncMode } from "@/features/sync/runtime";
import { serverSnapshot } from "@/features/sync/client";
import { parseRef } from "@/features/media/ref";
import { BUSINESS } from "@/features/sync/business";
import { CHECKED_SHOP_FIELDS, type EditableShopField, type Shop } from "@/features/sync/model";
import { toast } from "@/ui/vm";
import { FormProvider, LeaveGuard, useFormController, type FormValues } from "@/screens/join/parts/form";
import { withShop } from "@/screens/join/parts/join";
import { settingsStore } from "./settings-store";

export { settingsStore };

/** Saved settings that also change the shop in the demo world (other screens and devices see them). */
const SYNC: Record<string, (v: Record<string, unknown>) => Partial<Pick<Shop, EditableShopField>> & { open?: boolean }> = {
  profile: (v) => ({
    ...(v.name !== undefined ? { name: String(v.name) } : {}),
    ...(v.local !== undefined ? { local: String(v.local) } : {}),
    ...(v.address !== undefined ? { address: String(v.address) } : {}),
    // Uploaded photos (references) go on the shop; the demo's on-device pictures stay here.
    ...(v.photoLogo !== undefined && (v.photoLogo === "" || parseRef(String(v.photoLogo))) ? { logo: v.photoLogo ? String(v.photoLogo) : null } : {}),
    ...(v.photoFront !== undefined && (v.photoFront === "" || parseRef(String(v.photoFront))) ? { cover: v.photoFront ? String(v.photoFront) : null } : {}),
    ...(v.photoExtra !== undefined && (v.photoExtra === "" || parseRef(String(v.photoExtra))) ? { photos: v.photoExtra ? [String(v.photoExtra)] : [] } : {}),
    // Hours and holidays are what customers order by, so they live on the shop
    ...(v.hoursWeek !== undefined && String(v.hoursWeek).trim() ? { hours: String(v.hoursWeek) } : {}),
    ...(v.hoursSun !== undefined ? { hoursSun: String(v.hoursSun) } : {}),
    ...(Array.isArray(v.holidays) ? { holidays: v.holidays.map(String) } : {})
  }),
  ordering: (v) => ({
    ...(v.ready !== undefined ? { prepMinutes: parseInt(String(v.ready), 10) } : {}),
    ...(v.pause !== undefined ? { open: !v.pause } : {}),
    ...(v.pickup !== undefined ? { pickup: !!v.pickup } : {}),
    ...(v.eatHere !== undefined ? { dineIn: !!v.eatHere } : {}),
    ...(v.takeOrdersForLater !== undefined ? { laterToday: !!v.takeOrdersForLater } : {}),
    ...(v.acceptOrdersByItself !== undefined ? { autoAccept: !!v.acceptOrdersByItself } : {})
  })
};

function pushToShop(kind: string | undefined, values: Record<string, unknown>) {
  const map = kind ? SYNC[kind] : undefined;
  if (!map) return;
  const { open, ...patch } = map(values);
  void withShop(ownerKey(), BUSINESS, (client) => {
    let ok = true;
    if (Object.keys(patch).length) ok = client.mutate("shop.update", { shopId: BUSINESS, patch }).ok;
    const shop = client.getSnapshot().world.shops[BUSINESS];
    if (open !== undefined && shop && shop.open !== open) ok = client.mutate("shop.open", { shopId: BUSINESS, open }).ok && ok;
    return ok;
  });
}

/**
 * A board starts from the business as it is now, never from blank fields: the shop's saved name,
 * address and hours show in the fields. In the demo, pictures picked on this device stay on it, so
 * only the shop's words come from the shop there.
 */
const FROM_SHOP: Record<string, (shop: Shop, remote: boolean) => Record<string, unknown>> = {
  profile: (shop, remote) => ({
    name: shop.name,
    local: shop.local,
    address: shop.address,
    hoursWeek: shop.hours,
    ...(shop.hoursSun !== undefined ? { hoursSun: shop.hoursSun } : {}),
    ...(shop.holidays ? { holidays: shop.holidays } : {}),
    ...(remote ? { photoLogo: shop.logo ?? "", photoFront: shop.cover ?? "", photoExtra: shop.photos?.[0] ?? "" } : {})
  }),
  ordering: (shop) => ({
    ready: String(shop.prepMinutes),
    pause: !shop.open,
    pickup: shop.pickup !== false,
    eatHere: shop.dineIn !== false,
    takeOrdersForLater: shop.laterToday !== false,
    acceptOrdersByItself: shop.autoAccept === true
  })
};

/** The signed-in business as it is now (the demo's sample business in the demo). */
export function useBoardShop(): Shop | null {
  return useLiveShop();
}

function useLiveShop(): Shop | null {
  const client = useMemo(() => deviceClient(ownerKey()), []);
  useEffect(() => client.start(), [client]);
  const snap = useSyncExternalStore(client.subscribe, client.getSnapshot, () => serverSnapshot);
  return snap.world.shops[BUSINESS] ?? null;
}

interface Board {
  save: () => boolean;
  discard: () => void;
  dirty: boolean;
  count: number;
  /** Changes one answer from a sheet or a custom control; it waits for Save like any field. */
  set: (name: string, value: unknown) => void;
  get: (name: string) => unknown;
}

const BoardCtx = createContext<Board | null>(null);

/** Starting values that fields report while rendering, per board (they never change for a board). */
const DEFAULTS = new Map<string, Record<string, unknown>>();
function defaultsFor(id: string) {
  let d = DEFAULTS.get(id);
  if (!d) DEFAULTS.set(id, (d = {}));
  return d;
}
export function useBoard() {
  const b = useContext(BoardCtx);
  if (!b) throw new Error("useBoard needs a FormBoard above it.");
  return b;
}

/**
 * A settings board: answers wait until Save (the board's own Save, or a bar that slides up once
 * something changes). Saving shows "Saved" with Undo; leaving with changes asks first.
 */
export function FormBoard({ id, sync, bar = true, children, style }: { id: string; sync?: string; bar?: boolean; children: ReactNode; style?: CSSProperties }) {
  const all = settingsStore.use();
  const live = useLiveShop();
  const fromShop = useMemo(() => (live && sync && FROM_SHOP[sync] ? FROM_SHOP[sync](live, syncMode() === "remote") : null), [live, sync]);
  const saved = useMemo(() => ({ ...(all[id] ?? {}), ...(fromShop ?? {}) }), [all, id, fromShop]);
  const editsRef = useRef<Record<string, unknown>>({});
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const defaults = defaultsFor(id);
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  // The save bar lives inside the board's own column, so it follows the content instead of covering it.
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setHost(wrap.current?.querySelector(".phone-screen") ?? null), 0);
    return () => window.clearTimeout(t);
  }, []);

  const values: FormValues = useMemo(
    () => ({
      get: (name) => (name in editsRef.current ? editsRef.current[name] : saved[name]),
      set: (name, value) => {
        editsRef.current = { ...editsRef.current, [name]: value };
        setEdits(editsRef.current);
      },
      def: (name, value) => {
        defaultsFor(id)[name] = value;
      }
    }),
    [saved, id]
  );
  const form = useFormController(values);
  const changed = Object.keys(edits).filter((k) => edits[k] !== (k in saved ? saved[k] : defaults[k]));
  const dirty = changed.length > 0;

  const write = useCallback(
    (next: Record<string, unknown>) => {
      settingsStore.set({ [id]: next });
      pushToShop(sync, { ...defaultsFor(id), ...next });
    },
    [id, sync]
  );

  const discard = useCallback(() => {
    editsRef.current = {};
    setEdits({});
  }, []);

  const save = useCallback(() => {
    if (!form.validateAll()) return false;
    const before = saved;
    const next = { ...before, ...editsRef.current };
    // An approved shop's name, address and other checked details go to the team first (shop.change).
    const asked = sync === "profile" && live?.status === "APPROVED" && changed.some((k) => (CHECKED_SHOP_FIELDS as readonly string[]).includes(k));
    write(next);
    discard();
    if (asked) toast("Sent to the VyapaarMate team to check. Customers see the new details once it's approved", { tone: "ok" });
    else toast("Saved", { tone: "ok", action: { label: "Undo", onClick: () => write(before) } });
    return true;
  }, [form, write, discard, saved, sync, live, changed]);

  const board: Board = { save, discard, dirty, count: changed.length, set: values.set, get: values.get };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || event.shiftKey || !(event.target instanceof HTMLInputElement)) return;
    const fields = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input:not([type=checkbox]):not([type=hidden]):not(.sr-only)")).filter((el) => el.offsetParent !== null && !el.closest(".sheet-panel"));
    if (fields[fields.length - 1] === event.target) {
      event.preventDefault();
      save();
    }
  };

  return (
    <BoardCtx.Provider value={board}>
      <FormProvider form={form}>
        <div ref={wrap} data-form style={{ display: "contents", ...style }} onKeyDown={onKey}>
          {children}
        </div>
        <LeaveGuard dirty={dirty} onSave={save} count={changed.length} />
        {bar &&
          host &&
          createPortal(
            <AnimatePresence>
              {dirty && (
                <motion.div
                  className="save-bar"
                  role="region"
                  aria-label="Unsaved changes"
                  initial={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 39 }}
                >
                  <span style={{ flex: 1 }}>{changed.length === 1 ? "1 change not saved" : `${changed.length} changes not saved`}</span>
                  <button type="button" className="btn ghost sm" style={{ color: "#fff" }} onClick={discard}>
                    Discard
                  </button>
                  <button type="button" className="btn signal sm" onClick={save} title="Save (Enter in the last field)">
                    Save
                  </button>
                </motion.div>
              )}
              <div className="save-space" aria-hidden key="space" />
            </AnimatePresence>,
            host
          )}
      </FormProvider>
    </BoardCtx.Provider>
  );
}

/** The board's own Save button or link (B41 draws it in the header). */
export function SaveButton({ className, style, children = "Save" }: { className?: string; style?: CSSProperties; children?: ReactNode }) {
  const { save, dirty } = useBoard();
  return (
    <button
      type="button"
      className={className}
      style={{ background: "transparent", border: 0, padding: "8px 4px", font: "inherit", cursor: "pointer", ...style }}
      onClick={() => {
        if (dirty) save();
        else toast("Nothing to save yet", { tone: "info" });
      }}
      title="Save (Enter in the last field)"
    >
      {children}
    </button>
  );
}
