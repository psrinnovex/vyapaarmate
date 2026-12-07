import { Platform } from "react-native";
import { toast } from "@/ui";

interface Speech {
  cancel: () => void;
  speak: (u: unknown) => void;
}

/**
 * Reads Mitra's words aloud in Telugu. On Expo web this is the browser's speech, as on the
 * website; the phone builds need expo-speech (not in this app yet), so they say so instead.
 */
export function speakTelugu(text: string) {
  const g = globalThis as unknown as { speechSynthesis?: Speech; SpeechSynthesisUtterance?: new (text: string) => { lang: string } };
  if (Platform.OS === "web" && g.speechSynthesis && g.SpeechSynthesisUtterance) {
    g.speechSynthesis.cancel();
    const u = new g.SpeechSynthesisUtterance(text);
    u.lang = "te-IN";
    g.speechSynthesis.speak(u);
    toast("Reading aloud in Telugu", { tone: "info" });
    return;
  }
  toast("Reading aloud isn't in this version of the app yet", { tone: "info" });
}
