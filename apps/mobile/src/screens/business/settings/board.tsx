import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useNavigation } from "expo-router";
import { parseRef } from "@shared/media/ref";
import type { EditableShopField, Shop } from "@shared/sync/model";
import { Button, Night, Reveal, Sheet, Text, color, radius, toast } from "@/ui";
import { SYNC_MODE, useBusinessId, useClient, useSnapshot } from "@/sync";
import { createKept } from "../kept";

type Saved = Record<string, Record<string, unknown>>;

/**
 * Every settings board's saved answers, by board id, kept on this phone (as the website keeps them
 * in its settings store) for the settings the shared model has no field for yet. Answers that are
 * fields of the shop (name, address, photos, ready-in time, open) come from the real shop and save
 * to it.
 */
export const settingsStore = createKept<Saved>("vm.settings.v1", {});

/** One kept value outside the save flow (a pending UPI change, signed-out devices, the demo staff list). */
export function useKeptAction<T>(key: string, fallback: T): [T, (v: T) => void] {
  const all = settingsStore.useValue();
  const value = ((all.actions as Record<string, unknown> | undefined)?.[key] as T | undefined) ?? fallback;
  const set = (v: T) => settingsStore.set((cur) => ({ actions: { ...(cur.actions ?? {}), [key]: v } }));
  return [value, set];
}

/** The shop this phone works on, from the live data. */
export function useShop(): Shop | undefined {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  return shopId ? world.shops[shopId] : undefined;
}

type ShopSync = {
  from: (shop: Shop) => Record<string, unknown>;
  to: (values: Record<string, unknown>) => { patch: Partial<Pick<Shop, EditableShopField>>; open?: boolean };
};

/** Saved settings that are the shop's own fields (others see them at once), as the website's settings-form.tsx maps them. */
export const SHOP_SYNC: Record<"profile" | "ordering", ShopSync> = {
  profile: {
    from: (shop) => ({
      name: shop.name,
      local: shop.local,
      address: shop.address,
      hoursWeek: shop.hours,
      hoursSun: shop.hoursSun ?? "",
      holidays: shop.holidays ?? [],
      photoFront: shop.cover ?? "",
      photoExtra: shop.photos?.[0] ?? "",
    }),
    // Uploaded photos (stored refs) go on the shop; a demo's on-phone pictures stay on the phone.
    to: (v) => ({
      patch: {
        name: String(v.name),
        local: String(v.local),
        address: String(v.address),
        // Hours and holidays are what customers order by, so they live on the shop
        ...(typeof v.hoursWeek === "string" && v.hoursWeek.trim() ? { hours: v.hoursWeek } : {}),
        ...(Array.isArray(v.holidays) ? { holidays: v.holidays.map(String) } : {}),
        ...(v.photoFront === "" || parseRef(String(v.photoFront)) ? { cover: v.photoFront ? String(v.photoFront) : null } : {}),
        ...(v.photoExtra === "" || parseRef(String(v.photoExtra)) ? { photos: v.photoExtra ? [String(v.photoExtra)] : [] } : {}),
      },
    }),
  },
  ordering: {
    from: (shop) => ({
      ready: String(shop.prepMinutes),
      pause: !shop.open,
      pickup: shop.pickup !== false,
      eatHere: shop.dineIn !== false,
      takeOrdersForLater: shop.laterToday !== false,
      acceptOrdersByItself: shop.autoAccept === true,
    }),
    to: (v) => ({
      patch: { prepMinutes: parseInt(String(v.ready), 10), pickup: !!v.pickup, dineIn: !!v.eatHere, laterToday: !!v.takeOrdersForLater, autoAccept: !!v.acceptOrdersByItself },
      open: !v.pause,
    }),
  },
};

export interface Board {
  get: <T = unknown>(name: string) => T;
  set: (name: string, value: unknown) => void;
  dirty: boolean;
  count: number;
  save: () => boolean;
  discard: () => void;
}

/**
 * A settings board: answers wait until Save (the board's own Save, or the bar that slides up once
 * something changes). Saving says "Saved" with Undo; leaving with changes asks first.
 * `check` returns false (and shows why) when an answer can't be saved.
 */
export function useBoard(id: string, defaults: Record<string, unknown>, options: { sync?: keyof typeof SHOP_SYNC; check?: (values: Record<string, unknown>) => boolean } = {}): Board {
  const all = settingsStore.useValue();
  const shop = useShop();
  const client = useClient();
  const sync = options.sync ? SHOP_SYNC[options.sync] : null;
  // Real data: the board starts from the shop as it is now (the demo keeps the board's sample answers, as on the website).
  const fromShop = useMemo(() => (SYNC_MODE === "remote" && shop && sync ? sync.from(shop) : {}), [shop, sync]);
  const saved = useMemo(() => ({ ...defaults, ...(all[id] ?? {}), ...fromShop }), [defaults, all, id, fromShop]);
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const changed = Object.keys(edits).filter((k) => edits[k] !== saved[k]);
  const dirty = changed.length > 0;

  const write = useCallback(
    (values: Record<string, unknown>) => {
      if (sync && shop) {
        const { patch, open } = sync.to(values);
        const before = sync.from(shop);
        const keys = (Object.keys(patch) as (keyof typeof patch)[]).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(sync.to(before).patch[k]));
        if (keys.length && !client.mutate("shop.update", { shopId: shop.id, patch: Object.fromEntries(keys.map((k) => [k, patch[k]])) }).ok) return false;
        if (open !== undefined && open !== shop.open && !client.mutate("shop.open", { shopId: shop.id, open }).ok) return false;
      }
      const local = Object.fromEntries(Object.entries(values).filter(([k]) => !(k in fromShop)));
      settingsStore.set({ [id]: local });
      return true;
    },
    [sync, shop, client, fromShop, id]
  );

  const discard = useCallback(() => setEdits({}), []);
  const save = useCallback(() => {
    const next = { ...saved, ...edits };
    if (options.check && !options.check(next)) return false;
    const before = saved;
    if (!write(next)) return false;
    setEdits({});
    toast("Saved", { tone: "ok", action: { label: "Undo", onPress: () => void write(before) } });
    return true;
  }, [saved, edits, write, options]);

  return {
    get: <T,>(name: string) => (name in edits ? edits[name] : saved[name]) as T,
    set: (name, value) => setEdits((e) => ({ ...e, [name]: value })),
    dirty,
    count: changed.length,
    save,
    discard,
  };
}

/** The black bar that holds unsaved changes, in the dock: Discard or Save. */
export function SaveBar({ board }: { board: Board }) {
  if (!board.dirty) return null;
  return (
    <Reveal>
      <Night style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, borderRadius: radius.button + 4 }} accessibilityLabel="Unsaved changes">
        <Text size={15} color={color.paper} style={{ flex: 1 }}>
          {board.count === 1 ? "1 change not saved" : `${board.count} changes not saved`}
        </Text>
        <Button tone="ghost" size="sm" onPress={board.discard}>
          Discard
        </Button>
        <Button size="sm" onPress={() => void board.save()}>
          Save
        </Button>
      </Night>
    </Reveal>
  );
}

/** While the board has unsaved changes, Back (and the Android back button) asks first. */
export function LeaveGuard({ board }: { board: Board }) {
  const navigation = useNavigation();
  const [pending, setPending] = useState<null | (() => void)>(null);
  const { dirty, count } = board;
  useEffect(() => {
    if (!dirty) return;
    return navigation.addListener("beforeRemove", (event) => {
      event.preventDefault();
      setPending(() => () => navigation.dispatch(event.data.action));
    });
  }, [navigation, dirty]);
  const leave = (save: boolean) => {
    const go = pending;
    setPending(null);
    if (save && !board.save()) return;
    if (!save) board.discard();
    setTimeout(() => go?.(), 50);
  };
  return (
    <Sheet open={!!pending} onClose={() => setPending(null)} label="Unsaved changes" title="Leave without saving?">
      <Text size={15}>
        You changed {count === 1 ? "one thing" : `${count} things`} on this page. If you leave now, {count === 1 ? "it goes" : "they go"} back to what was saved.
      </Text>
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button size="lg" full onPress={() => leave(true)}>
          Save and leave
        </Button>
        <Button tone="out" full onPress={() => leave(false)}>
          Leave without saving
        </Button>
        <Button tone="ghost" full onPress={() => setPending(null)}>
          Keep editing
        </Button>
      </View>
    </Sheet>
  );
}
