import { Platform, Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { phone as fmtPhone } from "@shared/sync/format";
import type { Order, Shop } from "@shared/sync/model";

/**
 * Hands a small file (a receipt, a calendar entry) to the phone's share sheet with expo-sharing:
 * written to the app's cache first. Where files can't be shared (Expo web), the text goes instead.
 */
export async function shareFile(name: string, content: string, mimeType: string, UTI: string, fallbackText: string) {
  if (Platform.OS !== "web" && (await Sharing.isAvailableAsync().catch(() => false))) {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: name });
    return;
  }
  await Share.share({ message: fallbackText });
}

const stamp = (at: number) =>
  new Date(at)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** A calendar entry for a booking (.ics), as the website's "Add to calendar" downloads it. */
export function bookingIcs(shop: Shop, order: Order, minutes: number, now: number) {
  const start = order.slot ?? order.createdAt;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VyapaarMate//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${order.id}@vyapaarmate`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + minutes * 60_000)}`,
    `SUMMARY:${order.lines.map((l) => l.name).join(", ")} at ${shop.name}`,
    `LOCATION:${shop.address.replace(/,/g, "\\,")}`,
    `DESCRIPTION:Booking #${order.token}. Call ${fmtPhone(shop.phone)} to change it.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
