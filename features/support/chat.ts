import { useCallback, useState } from "react";
import { greeting, numbersQuestion, supportReply, type Asker, type SupportReply } from "./mitra";

/** One line of the Help chat: the asker's message, or Mitra's reply. */
export interface ChatLine {
  from: "me" | "mitra";
  text: string;
  reply?: SupportReply;
}

/** The most messages to Mitra a handover carries (the rules keep the last 8). */
export const CHAT_MAX = 8;

/**
 * The Help chat with Mitra, shared by the website and the phone apps. `fromShop` answers an owner's
 * question about their own numbers from the shop's records (features/mitra) when Mitra's help
 * doesn't place it; it returns null when it can't either.
 */
export function useMitraChat(asker: Asker, fromShop?: (question: string) => string | null) {
  const [lines, setLines] = useState<ChatLine[]>(() => [{ from: "mitra", text: greeting(asker) }]);
  const asked = lines.filter((l) => l.from === "me").map((l) => l.text);
  const replies = lines.flatMap((l) => (l.reply ? [l.reply] : []));
  const last = replies.length ? replies[replies.length - 1] : null;

  const ask = useCallback(
    (raw: string) => {
      const question = raw.replace(/\s+/g, " ").trim().slice(0, 300);
      if (!question) return;
      setLines((now): ChatLine[] => {
        const earlier = now.flatMap((l) => (l.reply ? [l.reply] : []));
        let reply = supportReply(question, asker, earlier);
        const shop = reply.reason === "unknown" && fromShop && numbersQuestion(question) ? fromShop(question) : null;
        if (shop) reply = { text: shop, entry: null, title: "Question about the shop's numbers", handoff: "none" };
        const added: ChatLine[] = [
          { from: "me", text: question },
          { from: "mitra", text: reply.text, reply }
        ];
        return [...now, ...added].slice(-(CHAT_MAX * 2 + 1));
      });
    },
    [asker, fromShop]
  );

  const reset = useCallback(() => setLines([{ from: "mitra", text: greeting(asker) }]), [asker]);

  return { lines, ask, reset, asked: asked.slice(-CHAT_MAX), last };
}
