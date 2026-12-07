import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/** Writes a JSON file to the cache and opens the share sheet, so the customer can save or send it. */
export async function saveJson(name: string, text: string, title: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: title, UTI: "public.json" });
}
