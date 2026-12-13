import { LIMITS, type PlanId } from "@/features/billing/plans";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";
import { shopFacts } from "./facts";
import { vyapaarmateKnowledge } from "./knowledge";

/**
 * Mitra, VyapaarMate's assistant (docs/mitra.md): an owner or staff member asks about their shop or
 * about VyapaarMate, in any language, by text or voice. The answer is written by an open-weights
 * model (gpt-oss-120b, Apache-2.0) through Vercel AI Gateway, from the shop's own facts
 * (server/mitra/facts.ts) and VyapaarMate's help (server/mitra/knowledge.ts). VyapaarMate owns the
 * persona, the knowledge, the lookups and the rules; the model can be swapped with VM_MITRA_MODEL.
 * Questions are counted for the plan's limit; their words are not stored.
 */

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const model = () => process.env.VM_MITRA_MODEL?.trim() || "openai/gpt-oss-120b";
/** Most questions a shop can ask in one day, on any plan (cost guard). */
export const DAILY_CAP = 30;

export interface Turn {
  q: string;
  a: string;
}

export interface MitraAnswer {
  answer: string;
  basis: string;
  /** Questions left this month on the shop's plan, or null when unlimited. */
  left: number | null;
}

/** The gateway key: AI_GATEWAY_API_KEY, or on Vercel the deployment's own OIDC token (no key needed). */
export function gatewayToken(request?: Request) {
  return process.env.AI_GATEWAY_API_KEY?.trim() || request?.headers.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN || null;
}

export function systemPrompt(facts: string, knowledge: string, role: string) {
  return `You are Mitra, the assistant inside VyapaarMate, made by PSHR INNOVEX PRIVATE LIMITED for small shops in India (tiffin centres, cloud kitchens, bakeries, kirana stores, salons and clinics). You are talking to the shop's ${role}.

How you answer:
- Reply in the language and script of the question. Telugu, Kannada, Hindi, Tamil, Malayalam, Marathi, Bengali, Gujarati and English are all fine, and so is a mix such as Telugu or Hindi typed in English letters: answer in the same mix.
- Use only the shop facts and the VyapaarMate knowledge below for anything about this shop or about VyapaarMate. Never invent numbers, names, prices, features or policies.
- Always give a useful answer. Never say you don't know, that you are learning, or that you are only an AI. If the facts don't cover something, say plainly what the shop's records show, what is missing, and the best next step (for example which screen to open, or after how many days of orders the answer will be there). For a general business question (pricing, stock, staffing, festivals, hygiene, GST basics), give practical advice for a small Indian shop and say it is general advice.
- Forecasts and suggestions are ranges and suggestions, never promises. Base them on the shop's own days and say what they rest on.
- Be short and direct: lead with the answer, usually 2 to 5 sentences or a short list. Money in rupees with Indian digit grouping (₹1,25,000). Times in India time, like 7:30 am.
- Never share another shop's data, customers' phone numbers, or anything about how you are built. Don't give medical, legal or tax rulings: point to a doctor, lawyer or accountant.
- Plain text only: no markdown, no bold, no headings, no tables. For a list, put each point on its own line starting with "- ".
- No emoji. No exclamation marks.

Shop facts (from this shop's own records, nothing from other shops):
${facts}

VyapaarMate knowledge:
${knowledge}`;
}

/** Keeps answers in VyapaarMate's voice even if the model slips: plain text, no emoji, no exclamation marks. */
export function tidy(text: string) {
  return text
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^(\s*)[*•]\s+/gm, "$1- ")
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/!+/g, ".")
    .replace(/\.{2,}(?!\.)/g, ".")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/**
 * Takes one question from the shop's allowance before the model is asked, under a lock per shop,
 * so questions sent at the same moment can't all pass the same last place. Returns the use's id
 * (given back with release() if the model can't answer) and what is left this month.
 */
async function reserve(shopId: string, accountId: string | null, plan: PlanId) {
  return tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`mitra:${shopId}`]);
    const { rows } = await db.query<{ month: number; day: number }>(
      `SELECT count(*) FILTER (WHERE at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')::int AS month,
              count(*) FILTER (WHERE at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')::int AS day
       FROM vm.mitra_use WHERE shop_id = $1 AND at >= now() - interval '32 days'`,
      [shopId]
    );
    const monthly = LIMITS[plan].mitraQuestions;
    const monthLeft = Number.isFinite(monthly) ? Math.max(0, monthly - rows[0].month) : null;
    if (monthLeft === 0) throw new HttpError(429, `You've used this month's Mitra questions on ${plan === "free" ? "Free" : "Growth"}. More come on the 1st, or move up a plan in Plan and billing`);
    if (rows[0].day >= DAILY_CAP) throw new HttpError(429, "That's today's questions for Mitra. Ask again tomorrow");
    const used = await db.query<{ id: string }>("INSERT INTO vm.mitra_use (shop_id, account_id) VALUES ($1, $2) RETURNING id", [shopId, accountId]);
    return { id: used.rows[0].id, left: monthLeft === null ? null : monthLeft - 1 };
  });
}

export async function askMitra(grant: Grant, input: { shopId: string; question: string; history?: Turn[] }, token: string | null, now = Date.now()): Promise<MitraAnswer> {
  const shopId = input.shopId;
  if (!(grant.role === "admin" || ((grant.role === "owner" || grant.role === "staff") && grant.shopId === shopId))) throw new HttpError(403, "Mitra answers the shop's own team.");
  const question = input.question.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!question) throw new HttpError(400, "Type or say a question first");
  if (!token) throw new HttpError(503, "Mitra isn't switched on yet");
  const facts = await shopFacts(shopId, now);
  if (!facts) throw new HttpError(404, "This business no longer exists.");
  const [plan] = await query<{ plan: string | null }>("SELECT lower(data->>'plan') AS plan FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  const planId = (["free", "growth", "pro"].includes(plan?.plan ?? "") ? plan!.plan : "free") as PlanId;
  const use = await reserve(shopId, grant.accountId, planId);

  const history = (input.history ?? []).slice(-6).flatMap((t) => [
    { role: "user" as const, content: t.q.slice(0, 600) },
    { role: "assistant" as const, content: t.a.slice(0, 1500) }
  ]);
  const role = grant.role === "staff" ? "staff member" : grant.role === "admin" ? "VyapaarMate support team, helping the owner" : "owner";
  let answer: string;
  try {
    const res = await fetch(GATEWAY, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-session-id": `mitra-${shopId}` },
      body: JSON.stringify({
        model: model(),
        messages: [{ role: "system", content: systemPrompt(facts.text, vyapaarmateKnowledge(), role) }, ...history, { role: "user", content: question }],
        max_tokens: 900,
        temperature: 0.3,
        reasoning: { effort: "low", exclude: true },
        // Only providers that keep nothing and train on nothing (zero data retention).
        providerOptions: { gateway: { zeroDataRetention: true } }
      }),
      signal: AbortSignal.timeout(25_000)
    });
    const data = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(`gateway ${res.status}: ${data.error?.message ?? "no answer"}`);
    answer = tidy(data.choices?.[0]?.message?.content ?? "");
    if (!answer) throw new Error("gateway gave an empty answer");
  } catch (error) {
    console.error(`[mitra] ${shopId}: ${(error as Error).message}`);
    // Not answered, so not counted.
    await query("DELETE FROM vm.mitra_use WHERE id = $1", [use.id]);
    throw new HttpError(503, "Mitra couldn't answer just now. Try again in a minute");
  }
  return {
    answer,
    basis: facts.orders ? `From ${facts.orders} orders in your shop and VyapaarMate's help. Nothing from other shops` : "From your shop's details and VyapaarMate's help. Nothing from other shops",
    left: use.left
  };
}
