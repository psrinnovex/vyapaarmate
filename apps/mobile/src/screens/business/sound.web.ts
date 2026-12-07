/**
 * Sounds for the counter in the browser (Expo web): the website's chime (Web Audio, no file) and
 * speech (speechSynthesis), as screens/console/parts/live.tsx and more-settings.tsx play them.
 */

let audio: AudioContext | null = null;

function context() {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio ??= new Ctx();
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

// Browsers start sound only after a tap or key press.
if (typeof window !== "undefined") {
  const unlock = () => {
    context();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** Two notes for a new order, a low pair for calling a token, a bright one for money in. */
export function chime(kind: "order" | "call" | "paid") {
  const ctx = context();
  if (!ctx || ctx.state !== "running") return;
  const notes = kind === "order" ? [880, 1318.5] : kind === "call" ? [659.3, 523.3] : [1046.5, 1568];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.18;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}

export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, lang: string) {
  if (!canSpeak) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  window.speechSynthesis.speak(u);
  return true;
}

export async function soundNote(_title: string, _body: string) {
  return false;
}
