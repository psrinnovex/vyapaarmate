import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";

/**
 * Writes a text file (a bill, a CSV list, the day's report) to the cache and opens the share sheet,
 * so the owner can send it on WhatsApp or save it. Falls back to sharing the words when files can't
 * be shared on this phone.
 */
export async function shareFile(name: string, text: string, mimeType: string, title: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title, UTI: mimeType === "text/csv" ? "public.comma-separated-values-text" : "public.plain-text" });
    return;
  }
  await Share.share({ message: text, title });
}
