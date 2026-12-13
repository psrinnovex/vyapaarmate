/** Mitra's answer from the server (server/mitra/ask.ts). */
export interface MitraReply {
  answer: string;
  /** What the answer rests on, shown under it. */
  basis: string;
  /** Questions left this month on the shop's plan, or null when unlimited. */
  left: number | null;
}

/** An earlier question and answer in the same conversation, so follow-ups make sense. */
export interface MitraTurn {
  q: string;
  a: string;
}

export class MitraError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** The website's call: the signed-in owner or staff member asks about their own shop. */
export async function askMitra(question: string, history: MitraTurn[] = []): Promise<MitraReply> {
  let res: Response;
  try {
    res = await fetch("/api/v2/mitra/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question, history: history.slice(-6) }),
      credentials: "same-origin",
      cache: "no-store"
    });
  } catch {
    throw new MitraError(0, "No internet connection. Check it and try again");
  }
  const data = (await res.json().catch(() => ({}))) as Partial<MitraReply> & { error?: string };
  if (!res.ok || typeof data.answer !== "string") throw new MitraError(res.status, data.error ?? "Mitra couldn't answer just now. Try again in a minute");
  return { answer: data.answer, basis: data.basis ?? "", left: data.left ?? null };
}

/** The speech language for a piece of text, by its script (read-aloud and listening). */
export function speechLang(text: string, fallback = "en-IN") {
  if (/[ఀ-౿]/.test(text)) return "te-IN";
  if (/[ಀ-೿]/.test(text)) return "kn-IN";
  if (/[஀-௿]/.test(text)) return "ta-IN";
  if (/[ഀ-ൿ]/.test(text)) return "ml-IN";
  if (/[ঀ-৿]/.test(text)) return "bn-IN";
  if (/[઀-૿]/.test(text)) return "gu-IN";
  if (/[ऀ-ॿ]/.test(text)) return "hi-IN";
  return fallback;
}
