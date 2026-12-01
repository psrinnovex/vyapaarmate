import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";

/**
 * Where the app keeps things between launches.
 * - Secrets (the session token) and the device id: SecureStore (iOS Keychain, Android Keystore);
 *   localStorage on Expo web, which is only for checking screens.
 * - Everything else (the unsent-change queue, preferences): AsyncStorage.
 */

const web = Platform.OS === "web";
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const TOKEN = "vm.session";
const ACCOUNT = "vm.account";
const DEVICE = "vm.device";
const INSTALLED = "vm.installed.v2";

export const secure = {
  async get(key: string): Promise<string | null> {
    if (web) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    return SecureStore.getItemAsync(key, options).catch(() => null);
  },
  async set(key: string, value: string) {
    if (web) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // storage blocked: this visit only
      }
      return;
    }
    await SecureStore.setItemAsync(key, value, options);
  },
  async remove(key: string) {
    if (web) {
      try {
        localStorage.removeItem(key);
      } catch {
        // nothing to remove
      }
      return;
    }
    await SecureStore.deleteItemAsync(key, options).catch(() => undefined);
  },
};

/**
 * The iOS Keychain survives an uninstall. A marker in app storage (which doesn't) tells a fresh
 * install apart, so an old session never signs a new install in.
 */
export async function prepareStorage() {
  if (web) return;
  const installed = await AsyncStorage.getItem(INSTALLED).catch(() => "unknown");
  if (installed) return;
  await Promise.all([secure.remove(TOKEN), secure.remove(ACCOUNT)]);
  await AsyncStorage.setItem(INSTALLED, new Date().toISOString()).catch(() => undefined);
}

const DEVICE_PATTERN = /^[A-Za-z0-9_-]{8,40}$/;

/** This install's random id (sent as x-vm-device; the server ties sessions and changes to it). */
export async function deviceId(): Promise<string> {
  const saved = await secure.get(DEVICE);
  if (saved && DEVICE_PATTERN.test(saved)) return saved;
  const fresh = `${Platform.OS === "web" ? "web" : "app"}${Crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
  await secure.set(DEVICE, fresh).catch(() => undefined);
  return fresh;
}

/** The signed-in session's bearer token, kept in memory once loaded. */
export const session = {
  token: null as string | null,
  async load() {
    this.token = await secure.get(TOKEN);
    return this.token;
  },
  async save(token: string) {
    this.token = token;
    await secure.set(TOKEN, token);
  },
  async clear() {
    this.token = null;
    await Promise.all([secure.remove(TOKEN), secure.remove(ACCOUNT)]);
  },
  /** The last known account, so the app opens on the right data before the server answers. */
  async loadAccount<T>(): Promise<T | null> {
    try {
      const raw = await secure.get(ACCOUNT);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  async saveAccount(account: unknown) {
    if (account) await secure.set(ACCOUNT, JSON.stringify(account)).catch(() => undefined);
    else await secure.remove(ACCOUNT);
  },
};

/** Small non-secret preferences (the customer's area, seen tips). */
export const prefs = {
  get: (key: string) => AsyncStorage.getItem(`vm.pref.${key}`).catch(() => null),
  set: (key: string, value: string) => AsyncStorage.setItem(`vm.pref.${key}`, value).catch(() => undefined),
  remove: (key: string) => AsyncStorage.removeItem(`vm.pref.${key}`).catch(() => undefined),
};
