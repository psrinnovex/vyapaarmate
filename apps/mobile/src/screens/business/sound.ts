import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { haptic } from "@/ui";
import { notificationsAllowed } from "@/sync";

/**
 * Sounds for the counter on phones. The app has no audio or speech engine yet (expo-audio and
 * expo-speech are not in the project), so a ring is a buzz, and the soundbox rings a notification
 * with the phone's own sound. sound.web.ts plays real chimes and speech in the browser.
 */

/** New order (warning buzz), a token called, money in (success buzz). */
export function chime(kind: "order" | "call" | "paid") {
  if (kind === "paid") haptic.success();
  else haptic.warning();
}

/** Speech: not on phones yet. */
export const canSpeak = false;

export function speak(_text: string, _lang: string) {
  return false;
}

/** A notification with the phone's sound, for the soundbox (only when notifications are allowed). */
export async function soundNote(title: string, body: string) {
  if (!(await notificationsAllowed())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: "default" },
    trigger: Platform.OS === "android" ? { channelId: "orders" } : null,
  }).catch(() => undefined);
  return true;
}
