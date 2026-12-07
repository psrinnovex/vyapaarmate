import { localStore, useLocal, type LocalStore } from "@/screens/business/stores";

/**
 * What Mitra keeps on this phone, per shop: the owner's Mitra settings (AI7), the tests started
 * from tips (AI3, AI9), tips skipped for two weeks, and the instant "Delete what Mitra learned"
 * was tapped (forecasts then read only orders from that moment on). The sync model has no table
 * for these yet; the website keeps them in the browser the same way.
 */

export const SEND_AT = ["5:15 am", "5:45 am, before you open", "6:15 am", "6:45 am", "The evening before, 9 pm"];
export const VOICES = ["Telugu, read aloud", "Telugu, text only", "English, read aloud", "English, text only", "Hindi, read aloud", "Kannada, read aloud"];

export interface MitraSettings {
  sendAt: string;
  voice: string;
  prepAndStock: boolean;
  staffByHour: boolean;
  pricesAndCombos: boolean;
  regularsAndOffers: boolean;
  useWhatSimilarShops: boolean;
  shareMyTotals: boolean;
  keepVoice: boolean;
}

export const DEFAULT_SETTINGS: MitraSettings = {
  sendAt: SEND_AT[1],
  voice: VOICES[0],
  prepAndStock: true,
  staffByHour: true,
  pricesAndCombos: true,
  regularsAndOffers: true,
  useWhatSimilarShops: true,
  shareMyTotals: false,
  keepVoice: false,
};

export interface Test {
  id: string;
  name: string;
  itemId: string;
  from: number;
  to: number;
  at: number;
}

export interface MitraState {
  settings: MitraSettings;
  tests: Test[];
  /** Tip id -> until when it stays hidden. */
  skipped: Record<string, number>;
  since: number;
}

const INITIAL: MitraState = { settings: DEFAULT_SETTINGS, tests: [], skipped: {}, since: 0 };
const stores = new Map<string, LocalStore<MitraState>>();

export function mitraStore(shopId: string) {
  let store = stores.get(shopId);
  if (!store) stores.set(shopId, (store = localStore<MitraState>(`mitra.${shopId}.v1`, INITIAL)));
  return store;
}

const NOBODY = localStore<MitraState>("mitra.none", INITIAL);

/** This shop's Mitra state on this phone (defaults until the saved copy loads). */
export function useMitra(shopId: string | null | undefined) {
  const state = useLocal(shopId ? mitraStore(shopId) : NOBODY);
  return { ...state, settings: { ...DEFAULT_SETTINGS, ...state.settings } };
}

export const TWO_WEEKS = 14 * 86_400_000;

/** The morning plan's time as the boards show it: "5:45 am", or "9 pm the evening before". */
export function sendAtWords(sendAt: string) {
  const time = /(\d{1,2}(?::\d{2})? [ap]m)/.exec(sendAt)?.[1] ?? "5:45 am";
  return /evening before/.test(sendAt) ? `${time} the evening before` : time;
}
