# Keys, codes and private data: where each one lives

Rule: a secret VyapaarMate must use again is **sealed**; a secret it only has to check is
**hashed**; anything else private is shown only to the people it belongs to. No secret is ever
sent back to a screen, printed in a live-site log, or sent to Mitra's model.

## In the database (Supabase, schema `vm`)

| What | How it is kept | Code |
| --- | --- | --- |
| A shop's Cashfree App ID and secret key | Sealed, bound to the shop; the screen shows the App ID masked (TEST••••7890); removing the keys wipes both | `server/payments/orders.ts` |
| The company's Cashfree App ID and secret key, when saved in Settings | Sealed; the screen shows only the last four characters of the App ID; saving or removing them needs a fresh authenticator code and emails every Admin | `server/admin/platform.ts`, `server/payments/settings.ts` |
| VyapaarMate's WhatsApp App secret, access token, webhook verify token and number PIN, when connected in Settings | Sealed, each on its own; never shown again, except the verify token while an Admin has to paste it at Meta by hand; changing or removing them needs a fresh authenticator code and emails every Admin | `server/admin/whatsapp.ts`, `server/notify/whatsapp-settings.ts` |
| Admin authenticator (two-step) secret | Sealed, bound to the account; an older plain one is sealed the first time it is used. A new admin adds theirs at first sign-in (`/api/v2/auth/two-step/setup`): the server makes the secret, saves it only after a code from the app checks out, and never replaces one already set | `server/auth/flows.ts` |
| Phones' push tokens | Sealed; the row is found by a SHA-256 of the token | `server/notify/push.ts`, migration 0017 |
| Passwords | bcrypt hash (cost 12) | `server/auth/passwords.ts` |
| Sign-in sessions, reset links | SHA-256 of a random token; the browser keeps its token in an httpOnly cookie, the apps in the phone's Keychain or Keystore | `server/auth/session.ts` |
| Sign-in codes, recovery codes | SHA-256 with a server pepper (`VM_AUTH_SECRET`), so a copied table can't be checked offline | `server/auth/otp.ts`, `server/auth/tokens.ts` |
| Gateway callbacks | Only the parsed event is kept, not the raw body | `server/payments/events.ts` |
| Mitra usage | Who asked and when, never the words; deleted after 62 days | `server/mitra/ask.ts` |

**Sealed** means AES-256-GCM with a key made from `VM_SECRETS_KEY` (`server/secrets.ts`). That
key lives only in Vercel, as a Sensitive variable, so neither a copy of the database nor someone
with database access can open a sealed value. Each value is bound to its row (the shop or the
account), so a sealed value copied to another row does not open.

The Supabase Data API can't read these tables. The `vm` schema isn't exposed; even if it were,
every `vm` table has row level security on with no policies and Supabase's API roles (`anon`,
`authenticated`) hold no rights on the schema (migration 0018, checked by
`server/migrations.test.ts`). Only VyapaarMate's server, which owns the tables, reads them. Every
table in `public` also has row level security on with no policies, so the public key reads nothing.

## Settings in Vercel

Every key is added as **Sensitive** (Settings, Environment Variables, Sensitive): once saved,
nobody can read it back, not in the dashboard and not through the API; only the running site can.

## Changing the sealing key

1. Put the current value of `VM_SECRETS_KEY` into `VM_SECRETS_KEY_PREVIOUS` (Sensitive).
2. Set `VM_SECRETS_KEY` to a new value of 32 or more random characters (Sensitive), and redeploy.

Values sealed with the old key still open; new ones use the new key. The daily clean-up (4 AM
IST, `server/reseal.ts`) seals every stored key again with the new one: shop and company Cashfree App IDs and
secrets, the WhatsApp keys, admin authenticators and phone push tokens. An admin's authenticator is also sealed again
at their next sign-in.

3. After the next daily clean-up has run, remove `VM_SECRETS_KEY_PREVIOUS` and redeploy.

If `VM_SECRETS_KEY` is lost, sealed values can't be opened:
shops paste their Cashfree keys again, an Admin connects WhatsApp again, the admin sets up the authenticator again, and phones
register again on their next launch.

## Logs

On the live site, the log drivers print only that a code or message went, to a masked number or
address (••••••3210, s•••@example.com), never the code or the text (`server/notify/senders.ts`).
Errors are recorded without request bodies (`server/http.ts`, `server/ops/issues.ts`).

## Mitra

Mitra's questions go through Vercel AI Gateway only to providers with zero data retention that
don't train on the data (`providerOptions.gateway.zeroDataRetention`). The shop facts it sends have
no phone numbers and nothing from other shops (`server/mitra/facts.ts`).
