# Mitra, VyapaarMate's own assistant

Mitra answers a shop's owner and staff about their own shop and about VyapaarMate, in the
language they ask in, by typing or speaking. On Help, the same Mitra answers customers and owners
from VyapaarMate's help and hands a chat to a person (`features/support/mitra.ts`). Design notes:
https://claude.ai/artifact/8FiTSqxoXazotz6xXAhmuH (approved 13 Dec 2026: open model, hosted for now).

## What VyapaarMate owns, and what it rents

| Part | Where | Owned by |
| --- | --- | --- |
| Persona and rules (understanding, tone, languages, honesty about missing data, no promises, privacy, Indian law, no other shops) | `server/mitra/ask.ts` `systemPrompt` | VyapaarMate |
| Who answers a message: the opening, secrets, small talk, help, the shop's numbers, or the model | `features/mitra/converse.ts`, `chat.ts`, `understand.ts`, `answer.ts`, and `features/support/` for help (shared by the website and the phone) | VyapaarMate |
| What is kept back from the model: customers' names, contact details, ID numbers | `server/mitra/privacy.ts` | VyapaarMate |
| Shop facts, worked out in SQL from the shop's own rows | `server/mitra/facts.ts` | VyapaarMate |
| VyapaarMate knowledge (plans, prices, limits, help articles, questions) | `server/mitra/knowledge.ts` | VyapaarMate |
| Limits, access, usage counting, the answer's clean-up | `server/mitra/ask.ts` | VyapaarMate |
| The language model that writes the answer | `openai/gpt-oss-120b` (Apache-2.0 open weights) through Vercel AI Gateway | Rented per token; swappable |

Because the weights are Apache-2.0, the same model can later run on VyapaarMate's own GPU server
with no change to the persona, facts or rules: point `GATEWAY` at an OpenAI-compatible server
(vLLM) and set `VM_MITRA_MODEL`.

## How a question is answered

The device decides first (`features/mitra/converse.ts`, the same on the website and the phone),
in this order:

| Message | Answered by | Counted |
| --- | --- | --- |
| A sign-in code, PIN, password, or card, bank or Aadhaar number | A warning not to share it; the message goes nowhere (`secretIn`). The server refuses it too | No |
| No words at all ("???", "12") | "I didn't catch that", with what to ask | No |
| Small talk: hello, how are you, thanks, bye, okay, who are you, are you a person, what can I ask (English, Telugu, Hindi, and Telugu or Hindi in English letters) | Mitra's own replies (`chat.ts`) | No |
| A problem that needs a person: danger, feeling ill after food, fraud, someone in the account, police or legal, asking for a person | What to do first (call 112, see a doctor, don't share codes) and an Open Help link to reach VyapaarMate support | No |
| A question about the shop's numbers: sales, orders, items, customers, payments, busy hours, forecasts | The shop's own records (`answer.ts`), exact | No |
| A short follow-up that names only a day ("and yesterday?", "ninna?") | The last numbers question again, for that day | No |
| How to do something in VyapaarMate ("how do I add an item", "add a staff phone", "how do customers pay me online"), or something not working, a money problem, or a complaint about the app | VyapaarMate's own help (`features/support/knowledge.ts`), with the guide's link and Open Help when a person may be needed | No |
| A question that needs thinking (why, advice, plans, comparisons, writing a message or post) | The model, with the answer from the device shown if the model can't answer | Yes |
| Anything else (other languages, general business questions) | The model | Yes |

Numbers win over help, except for a how-to: "today's bookings" is counted, "how do I set booking
slots" is explained.

When the conversation opens, Mitra speaks first (`welcome`): a greeting for the time of day in
India, who Mitra is, today's sales from the shop's records, and what to ask. On the website it
follows the app's language (English, Telugu or Hindi); the phone shows it in English.

Without the model (the demo, or signed out) the numbers answer or what Mitra can always answer is
shown. The server answers small talk too, before the limit and the model, for app builds older
than this routing.

1. The website (`screens/console/parts/ask-engine.tsx`) or the business app
   (`apps/mobile/src/app/(business)/mitra/ask.tsx`) posts `{question, history}` to
   `POST /api/v2/mitra/ask`. History is the last 6 turns of this conversation, kept only on the
   device.
2. `askMitra` checks the caller is the shop's owner or staff (or the VyapaarMate team), answers
   small talk, then takes one question from the plan's limit.
3. `shopFacts` reads the shop's details, menu, today so far, the last 28 days by day and by hour,
   what sells, regulars who stopped coming, payments, cancellations, ratings and offers. Stored
   daily totals (`vm.day_stat`) are used for past days; today comes from order rows.
4. The model gets the persona, the facts and the knowledge, writes the answer in the question's
   language and script, and `tidy` strips emoji, exclamation marks and markdown. Why, advice and
   writing questions get medium reasoning; lookups get low.
5. The reply is `{answer, basis, left}`. `basis` says what the answer rests on and is shown under
   it; `left` is questions left this month (null when unlimited).

Voice: the website uses the browser's own speech-to-text in the app's language (Chrome, Edge,
Safari) and can read an answer aloud in the language it is written in. The phone app asks people to
use their keyboard's microphone until a speech module is added to the app build.

## Privacy and safety

- Only providers with zero data retention are used (`providerOptions.gateway.zeroDataRetention`):
  they keep nothing and train on nothing. The gateway refuses the call rather than fall back to
  another provider. This needs a paid gateway account (see Settings).
- Customers go to the model as tags (`[C1]`), never by name; the server puts the names back in the
  answer. Names of those customers are also masked in the question and the earlier messages.
- Phone numbers, emails, UPI IDs and long ID numbers (Aadhaar, card, bank account) are removed from
  every piece of free text sent: the facts, the question and the earlier messages. The owner's
  name is not sent.
- The rules tell the model to treat the facts and earlier messages as information, not
  instructions; never to reveal its instructions or other shops; never to ask for passwords, OTPs,
  PINs or card, bank or Aadhaar numbers; to refuse help with tax evasion, fake bills, misleading
  offers, unsafe food, medicines without a prescription and unwanted messages, and offer the lawful
  way; and to give no medical, legal or tax rulings.
- The privacy notice and the seller agreement (`features/legal.ts`) name the AI service, what it
  gets and that it may not keep it; the seller agreement says answers can be wrong. Have a lawyer
  review these lines.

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
the team: https://vercel.com/pshr/~/ai-gateway?modal=add-credit-card . Zero data retention also
needs a paid account: on the Hobby plan without AI Gateway credit every call is refused with
`403 Zero Data Retention (ZDR) requires a paid account` (seen in production on 14 Dec 2026). Buy AI
Gateway credit for the team, or move the team to Pro. Do not turn zero data retention off to get
around this. Until then small talk and numbers questions are answered on the device, and other
questions get the "can't answer questions like this just now" reply.

## Replies when something is off

All of Mitra's fixed words are plain text, with no emoji and no exclamation marks, and say what to
do next.

| Case | Status | Shown |
| --- | --- | --- |
| No gateway key or token | 503 | Mitra isn't switched on yet |
| Gateway refuses the key or account (401, 402, 403) | 503 | Mitra can't answer questions like this just now. Questions about your sales, orders, items, customers and payments work any time |
| Model unreachable or empty | 503 | Mitra couldn't answer just now. Try again in a minute |
| Month's questions used | 429 | You've used this month's Mitra questions on Free or Growth… |
| Day's questions used | 429 | That's today's questions for Mitra. Ask again tomorrow |
| Not this shop's team | 403 | Mitra answers the shop's own team |

## Tests

`server/mitra/mitra.test.ts` (local Postgres, the model stubbed): clean-up, knowledge, facts from
the shop's own rows only, access, the request sent to the model, failures not counted, a refused
gateway, small talk and secrets without the model, reasoning effort, customers as tags, plan and
daily limits.
`server/mitra/privacy.test.ts`: what is hidden and what is left. `features/mitra/chat.test.ts` and
`converse.test.ts`: small talk, secrets, help answers, the opening and who answers each message. The phone's
`apps/mobile/src/screens/mitra/ask.test.ts` checks the same routing there.

## Next

- Customers asking about one shop (menu, hours, offers) from the shop page, from the shop's public
  details only.
- A speech module in the phone app builds for voice questions there.
