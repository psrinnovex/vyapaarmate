import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";

/**
 * Writes a file this screen made (a PDF invoice or standee, a CSV export) to the cache and opens
 * the share sheet, so the owner can save it, print it or send it on WhatsApp.
 */
export async function saveFile(name: string, content: string, kind: "pdf" | "csv", title: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(kind === "csv" ? `\uFEFF${content}` : content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, kind === "pdf" ? { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: title } : { mimeType: "text/csv", UTI: "public.comma-separated-values-text", dialogTitle: title });
    return;
  }
  if (kind === "csv") await Share.share({ message: content, title });
  else throw new Error("This phone can't share files. Try again after updating it.");
}
