import { useEffect } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { API_URL, SYNC_MODE, VARIANT } from "./config";
import { api, currentAccount, switchBusiness } from "./account";
import { authHeaders } from "./runtime";
import { routes } from "../routes";

/**
 * Push notifications: the Expo push token goes to POST /api/v2/devices/push (signed in), and a
 * tap on a notification opens its screen. The server sends `data` such as
 * { kind: "order", orderId, key } (key: the order's public tracking token) or { url: "/..." }.
 */

const supported = Platform.OS !== "web";

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function channel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("orders", {
    name: VARIANT === "business" ? "New orders and payments" : "Order updates",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 120, 250],
    lightColor: "#1EC926",
  });
}

/** Whether notifications are allowed already (no prompt). */
export async function notificationsAllowed() {
  if (!supported) return false;
  const status = await Notifications.getPermissionsAsync();
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

/**
 * Asks to allow notifications (call it from the screen that explains why: CA05, BA04), then
 * registers the token. Resolves true when allowed.
 */
export async function askForNotifications(): Promise<boolean> {
  if (!supported) return false;
  await channel();
  const status = await Notifications.requestPermissionsAsync();
  const allowed = status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (allowed) await registerPushToken();
  return allowed;
}

/** Sends this phone's push token to the server when notifications are allowed and someone is signed in. */
export async function registerPushToken(): Promise<string | null> {
  if (!supported || SYNC_MODE === "demo" || !Device.isDevice) return null;
  if (!(await notificationsAllowed())) return null;
  await channel();
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await api("/api/v2/devices/push", { token, platform: Platform.OS === "ios" ? "ios" : "android", app: VARIANT }).catch((error: { status?: number }) => {
      if (error?.status !== 404) throw error; // The endpoint may not be on every server yet.
    });
    return token;
  } catch {
    return null; // Offline or no Play services: try again next launch.
  }
}

/**
 * Stops this phone's notifications for the signed-in person (DELETE /api/v2/devices/push). Call it
 * before signing out or deleting the account, while the session still works. Best effort: offline or
 * no token means nothing to do, and the server forgets tokens it can't deliver to.
 */
export async function unregisterPushToken(): Promise<void> {
  if (!supported || SYNC_MODE === "demo" || !Device.isDevice) return;
  try {
    if (!(await notificationsAllowed())) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await fetch(`${API_URL}/api/v2/devices/push?token=${encodeURIComponent(token)}`, { method: "DELETE", headers: authHeaders(), credentials: "omit" });
  } catch {
    // Offline or no push service.
  }
}

/** Where a notification's tap goes. */
export function notificationHref(data: Record<string, unknown> | undefined): Href | null {
  if (!data) return null;
  if (typeof data.url === "string" && data.url.startsWith("/")) return data.url as Href;
  // A reply from VyapaarMate support opens that chat in Help.
  if (data.kind === "support" && typeof data.ticketId === "string") return VARIANT === "business" ? routes.business.helpTicket(data.ticketId) : routes.customer.helpTicket(data.ticketId);
  const orderId = typeof data.orderId === "string" ? data.orderId : null;
  const key = typeof data.key === "string" ? data.key : null;
  if (VARIANT === "business" && orderId) return routes.business.order(orderId);
  if (VARIANT === "customer" && (key || orderId)) return routes.customer.track(key ?? orderId!);
  return null;
}

/** Opens the right screen when a notification is tapped (also the one that launched the app). Mounted once at the root. */
export function useNotificationTaps(enabled: boolean) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!supported || !enabled || !last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const data = last.notification.request.content.data as Record<string, unknown> | undefined;
    const href = notificationHref(data);
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    if (!href) return;
    // An alert for another of the owner's businesses opens that business first.
    const shopId = VARIANT === "business" && typeof data?.shopId === "string" ? data.shopId : null;
    const account = currentAccount();
    if (shopId && account?.role === "owner" && account.shopId !== shopId) {
      void switchBusiness(shopId)
        .catch(() => null)
        .then(() => router.push(href));
      return;
    }
    router.push(href);
  }, [last, enabled]);
}
