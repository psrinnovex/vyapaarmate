import type { MitraReply, MitraTurn } from "@shared/mitra/client";
import { api } from "./account";

export type { MitraReply, MitraTurn };

/** The business app's call to Mitra (server/mitra): the signed-in owner or staff member asks about their own shop. */
export const askMitra = (question: string, history: MitraTurn[] = []) => api<MitraReply>("/api/v2/mitra/ask", { question, history: history.slice(-6) });
