import type { Href } from "expo-router";

/** Expo web (for checking screens only) has no push notifications: the same API, doing nothing. */
export const notificationsAllowed = async () => false;
export const askForNotifications = async () => false;
export const registerPushToken = async (): Promise<string | null> => null;
export const unregisterPushToken = async (): Promise<void> => undefined;
export const notificationHref = (_data: Record<string, unknown> | undefined): Href | null => null;
export function useNotificationTaps(_enabled: boolean) {}
