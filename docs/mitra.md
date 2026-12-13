# Mitra, VyapaarMate's own assistant

Mitra answers a shop's owner and staff about their own shop and about VyapaarMate, in the
language they ask in, by typing or speaking. Design notes:
https://claude.ai/artifact/8FiTSqxoXazotz6xXAhmuH (approved 13 Dec 2026: open model, hosted for now).

## What VyapaarMate owns, and what it rents

| Part | Where | Owned by |
| --- | --- | --- |
| Persona and rules (tone, languages, never "I don't know", no promises, no other shops) | `server/mitra/ask.ts` `systemPrompt` | VyapaarMate |
| Shop facts, worked out in SQL from the shop's own rows | `server/mitra/facts.ts` | VyapaarMate |
| VyapaarMate knowledge (plans, prices, limits, help articles, questions) | `server/mitra/knowledge.ts` | VyapaarMate |
| Limits, access, usage counting, the answer's clean-up | `server/mitra/ask.ts` | VyapaarMate |
| The language model that writes the answer | `openai/gpt-oss-120b` (Apache-2.0 open weights) through Vercel AI Gateway | Rented per token; swappable |

Because the weights are Apache-2.0, the same model can later run on VyapaarMate's own GPU server
with no change to the persona, facts or rules: point `GATEWAY` at an OpenAI-compatible server
(vLLM) and set `VM_MITRA_MODEL`.

## How a question is answered

1. The website (`screens/console/parts/ask-engine.tsx`) or the business app
   (`apps/mobile/src/app/(business)/mitra/ask.tsx`) posts `{question, history}` to
   `POST /api/v2/mitra/ask`. History is the last 6 turns of this conversation, kept only on the
   device.
2. `askMitra` checks the caller is the shop's owner or staff (or the VyapaarMate team), then the
   plan's limit.
3. `shopFacts` reads the shop's details, menu, today so far, the last 28 days by day and by hour,
   what sells, regulars who stopped coming, payments, cancellations, ratings and offers. Stored
   daily totals (`vm.day_stat`) are used for past days; today comes from order rows.
4. The model gets the persona, the facts and the knowledge, writes the answer in the question's
   language and script, and `tidy` strips emoji, exclamation marks and markdown.
5. The reply is `{answer, basis, left}`. `basis` says what the answer rests on and is shown under
   it; `left` is questions left this month (null when unlimited).

Voice: the website uses the browser's own speech-to-text in the app's language (Chrome, Edge,
Safari) and can read an answer aloud in the language it is written in. The phone app asks people to
use their keyboard's microphone until a speech module is added to the app build.

## Limits and cost

- Questions a month: Free 10, Growth 100, Pro unlimited (`LIMITS[plan].mitraQuestions`).
- Every plan: at most 30 a day per shop (`DAILY_CAP`), as a cost guard.
- Only answered questions count. A failed call to the model does not.
- `vm.mitra_use` keeps who asked and when, never the words. Rows older than 62 days are deleted by
  the daily retention job.
- gpt-oss-120b costs about $0.10 to $0.35 per million input tokens and $0.50 to $0.75 per million
  output tokens, depending on the provider the gateway picks. One question is about 4,000 input
  tokens and 300 to 600 output tokens (with the model's short reasoning), so roughly ₹0.05 to ₹0.20.

## Settings

| Variable | Needed | Meaning |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | No on Vercel | Gateway key. On Vercel the deployment's own OIDC token is used when this is unset. |
| `VM_MITRA_MODEL` | No | Model id at the gateway. Default `openai/gpt-oss-120b`. |

Vercel AI Gateway refuses calls, even on its free monthly credit, until a credit card is added to
the team: https://vercel.com/pshr/~/ai-gateway?modal=add-credit-card . Until then Mitra replies
"Mitra couldn't answer just now" on the website, and the phone app answers from its own engine
(`apps/mobile/src/screens/mitra/ask.ts`) where it can.

## Replies when something is off

| Case | Status | Shown |
| --- | --- | --- |
| No gateway key or token | 503 | Mitra isn't switched on yet |
| Model unreachable or empty | 503 | Mitra couldn't answer just now. Try again in a minute |
| Month's questions used | 429 | You've used this month's Mitra questions on Free or Growth… |
| Day's questions used | 429 | That's today's questions for Mitra. Ask again tomorrow |
| Not this shop's team | 403 | Mitra answers the shop's own team |

## Tests

`server/mitra/mitra.test.ts` (local Postgres, the model stubbed): clean-up, knowledge, facts from
the shop's own rows only, access, the request sent to the model, failures not counted, plan and
daily limits.

## Next

- Customers asking about one shop (menu, hours, offers) from the shop page, from the shop's public
  details only.
- A speech module in the phone app builds for voice questions there.
