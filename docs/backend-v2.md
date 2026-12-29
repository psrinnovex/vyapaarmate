# VyapaarMate v2 backend

The web apps and the phone apps share one sync engine (`features/sync`). In the demo it runs in
the browser; with `NEXT_PUBLIC_SYNC_MODE=remote` it talks to this server.

With real data the demo still lives on the same site, under `/demo` (`/demo/console`,
`/demo/s/sri-sai-tiffins`): every page that opens there runs on sample data in the browser and
sends nothing to this server, while the real addresses keep real sign-in and data
(`features/sync/demo-scope.ts`). The demo pages are one-line copies of the real ones under
`app/(demo)/demo`, written by `node scripts/demo-routes.mjs`; the build stops when a console or
shop page has no copy. Links go through `@/ui/link` (lint enforces it), so a link never carries a
page from one side to the other without a fresh load. The demo has no sign-in: its visitor is
always the sample owner and the sample customer Priya Sharma, and a link to signing in, a new
account, registering a shop, a plan payment or deleting an account shows a short note instead
(as do the sign-out buttons).

## Pieces

| Part | Where | What it does |
| --- | --- | --- |
| Rules | `features/sync/model.ts` | Every change (place order, accept, price, register shop...) is a mutation. The device runs it at once for a quick answer; the server runs the same code again against Postgres and its answer is final. |
| Store | `server/migrations/*.sql`, schema `vm` | Current rows (`vm.row`), one gap-free event log per business (`vm.event`, `vm.shop_head`), every change id seen (`vm.mutation`), accounts, sessions, codes, jobs, images. |
| Sync API | `app/api/v2/sync/*` | `push` (run queued changes, each once), `snapshot` (what this person may see), `pull` (events after each cursor), `stream` (server-sent events: each change as it commits, see Live sync at scale). |
| Who sees what | `server/sync/visibility.ts` | A business's people and admins see all of it; anyone else sees menus and their own orders (by verified phone or tracking link). |
| Sign-in | `server/auth/*`, `app/api/v2/auth/*` | Customers: phone code, or email and password. Businesses: phone code or email and password. While phone codes are not set up (`GET /api/v2/auth/code` answers `{ phone, email }`), customers, businesses and new registrations get the code by email instead: such an account has no checked phone, orders on the number it types, owns its orders through the account (`order.account`), and pays by UPI first. Admins: email, password and an authenticator code (or a recovery code). Sessions are random tokens; only their SHA-256 is stored. Web uses an httpOnly cookie, the apps a bearer token. |
| Client link | `features/sync/remote.ts` | Gives the SyncClient one local sequence over many businesses' logs, follows more as screens need them, reconnects, and keeps unsent changes in storage. |

## Live sync at scale

Every change commits with its event, then `pg_notify('vm_event', 'shop:seq:flags')`. Each server
instance holds one LISTEN connection (`server/live.ts`); for every event it reads the event row
once and hands it to each stream it serves for that business. Each stream shapes it for its viewer
(`shapeEvent`) and sends it down as `ev`, or `{e: null}` when nothing in it is theirs, so the device
only moves its place on. A device applies the next event at once and pulls only when it finds a
gap.

| What | Before | Now |
| --- | --- | --- |
| A change seen by 1,000 open phones | 1,000 pulls | 1 read per server instance, 1,000 small messages |
| A device with a working stream | a pull every 30 s | a safety pull every 3 min; none while the screen is hidden |
| Reconnecting every 4 minutes | always a pull | a pull only when `ready` shows a business moved |
| After sending a change | always a pull | the stream confirms it; a pull only if it hasn't within 1.5 s |
| A shop link that goes viral | 1 menu read per visitor | 1 read per change of that shop (cached by log position) |
| The server is down or busy | every device retried each second | retries spread out, 1 s doubling to 30 s with jitter; 429 waits as told |
| A change that queued no WhatsApp or push | ran the job runner anyway | no extra work |

`dir=1` streams carry shop rows that changed (open, closed, renamed) to the shops directory. If an
instance loses its database link, its streams get `resync` and catch up. Old app versions (no `v=2`)
still get `head` and pull, so nothing breaks while people update.

Per device: pushes 8/s, pulls 4/s, snapshots 1/s, stream opens 1 per 2 s (bursts allowed); ten
times that per network address, because many phones share one on Indian mobile networks. Over the
limit answers 429 with `Retry-After`.

## System health and support

| Part | Where |
| --- | --- |
| Devices report problems | `features/ops/report.ts` (web and apps): crashes, requests that keep failing, live updates that keep dropping, saves slower than 8 s, after-release chunk errors. Same problem once per 10 minutes with a count, at most 30 per 10 minutes, sent every 15 s or when the page hides. |
| The server reports its own | `route()` records every 500 and counts every request per minute; jobs that fail twice or give up become issues. |
| Stored | `vm.issue` (one row per problem, reopens by itself if a resolved one comes back), `vm.issue_hit` (who, which shop, version, 30 days), `vm.metric` (per minute, 14 days), `vm.instance` (live streams per instance). Phone numbers, emails, UPI IDs and tokens are scrubbed first. |
| Seen | Team console, System health: apps open now, requests and failures, how fast a save reaches everyone, background work, payment callbacks, and the problems people hit with who and which shops. Admin shop pages link to their own problems. |
| Asked | Business Help sends a real question (`ticket.ask`) with a device report; the team replies from the Support inbox (`ticket.reply`) and the business sees it live with a phone notification. Customers see replies to their order reports in Help. |

`0009_vm_ops.sql` adds these tables: apply it with `scripts/db/migrate.ts`. Until then the page says
so and nothing else is affected.

## Money paid straight to the shop

Customers pay the shop's own UPI ID; no gateway sits in between, so nothing tells the server the
money arrived by itself. Three ways close the loop, all live on every screen:

- The customer taps I've paid on the waiting page, with the 12-digit UPI reference when they have
  it (`payment.claim`). The order shows "Shop is checking"; every console page shows Payments to
  check with Received and Not yet, and the shop's phones get a push.
- The shop taps Received (`payment.record`, the reference carried over) or Not yet
  (`payment.unconfirmed`, the customer is told on WhatsApp if they agreed to updates). A customer's
  word alone never marks an order paid.
- A payment alert from the shop's UPI or bank app, pasted into Payments to check, is read by
  `features/pay/alerts.ts` and matched to the order: by reference first, then by the one unpaid UPI
  order of that exact amount from the last two hours. Two orders of the same amount are never
  guessed between. The same reader is ready for the Android app to read alerts by itself.

## Plans paid directly to VyapaarMate

Owners can pay us from their UPI app or bank with no gateway fee (`server/billing/direct.ts`). Plan
and billing shows the exact amount, a UPI QR for it (the UPI ID on the team console, Settings, or `VM_PAY_UPI_ID`) and bank details, and takes the
reference (`POST /api/v2/billing/claim`). The team sees it at once under Plans and payments, checks
the bank and taps Found it, record (`POST /api/v2/admin/billing/record`), or Not in the bank with a
reason. Recording goes through `onPayment` like a gateway payment: GST invoice, plan started or
extended from its end date (late renewals continue from where they lapsed), the shop row updated
live, a push and WhatsApp to the owner. Cash and cheques collected in person are recorded the same
way. The team console also lists plans ending in the next 10 days with a WhatsApp reminder link.
Migration 0010 adds the claim table and the columns for who recorded what.

## Team and access

The team console opens by role. `features/team.ts` holds the whole rule and both sides use it: the
teams, the ready-made roles, about 25 things a role may see or do, which page needs which, and which
sync change needs which.

- An Admin adds people, gives roles and makes roles on Team and access (`server/admin/team.ts`,
  `server/admin/team-roles.ts`, `/api/v2/admin/team`, `/api/v2/admin/team/roles`). Admin itself is fixed
  and can do everything; adding people, changing roles and the payment keys stay with it.
- `vm.account.job` is the role's name. `vm.team_role` (migration 0027) keeps only the roles an Admin made
  or changed; a ready-made role with no row is as it is in the code.
- The server decides, never the page: `requireTeamSees` and `requireTeamAction` on the API routes,
  `teamSees` for every row the sync sends (`server/sync/visibility.ts`), `teamCan` for every change.
- A new role, or a change to what a role may do, signs those people out and returns tickets they can no
  longer answer to the inbox. At least one Admin always stays.

## What the team sets (Settings)

Those whose role covers each part edit these on the team console, Settings, with no redeploy (`screens/admin/parts/settings.tsx`,
`server/admin/platform.ts`; table `vm.platform_setting`, migration 0025):

- Company details, plan prices, each app's oldest version and download link, and a notice for the apps.
  They are public (`GET /api/v2/platform`): the website and both apps read them through
  `features/platform.ts`, on load, when they come back to the front and every five minutes.
- The company's Cashfree keys (sealed) and where shops pay us directly. These need a fresh code from the
  Admin's authenticator app, and every Admin gets an email.
- VyapaarMate's WhatsApp (sealed keys, `server/admin/whatsapp.ts`, migration 0028): connecting sets up the
  number, the webhook and the templates at Meta ([whatsapp.md](whatsapp.md)).
- The switches: orders from customers, new customer accounts, business registrations, WhatsApp offers.
- The open areas (`server/admin/areas.ts`, migration 0030; [reach.md](reach.md), Open areas).
- Launch: closed until the team opens it. Before that only invited numbers and emails come in. The sign-in
  screens and the shop form ask `POST /api/v2/launch {who}` first and open nothing for anyone else;
  `/signup` stays shut, because an invited person gets an account by signing in with their code. The codes
  and every API call check the list again (`server/launch.ts`), so a screen can't be talked round.
- Each app's icon and the festivals, on their own page, Icon and festivals (`server/admin/look.ts`, migration 0029;
  [festivals.md](festivals.md)). Uploaded icons are served as PNG by `GET /api/v2/icon/<ref>/<size>.png`.

A saved value wins over its setting below; the setting stays as the fallback. Every change is in the
audit log.

## Printing

One document model (`features/print/receipt.ts`) for tax invoices, kitchen tickets, day summaries
and plan receipts becomes HTML for the print dialog (`html.ts`: 58 mm, 80 mm or A4, also Save as PDF)
or a picture sent as ESC/POS raster to a thermal printer (`escpos.ts`), so Telugu, Hindi and every
script print on the cheapest printer. Each counter sets its own printer in Printer and bills
(`features/print/web.ts`): print dialog, Bluetooth (Web Bluetooth, BLE printers), USB (WebUSB) or
the RawBT app on Android for classic Bluetooth printers; automatic bills, kitchen tickets on accept,
copies, a UPI QR on unpaid bills and the bill's last line.

## Languages

Every web screen switches live between English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi,
Bengali and Gujarati (`features/i18n`). The screens stay written in English; `engine.ts` swaps the
words on the page as they appear, after React has drawn it, and keeps each node's English so React's
updates and the next switch work. Text marked `translate="no"` (shop names, people, signboards) and
the names in `KEEP` (VyapaarMate, WhatsApp, UPI) are left alone. Numbers stay as they are: a phrase
such as `{0} to {1}` matches "60 to 70" and each language puts the numbers where it says them.

Where people choose: the language button in the website header (and the first block of the phone
menu, and a row in the footer), on joining, on business sign-in, on Find a shop, in the console's
side panel and Settings, and on each shop's page (its own language, one tap). The choice is kept on
the device (`vm.lang` and the `vm_lang` cookie). A returning visitor's page waits up to 1.6 s for its
words instead of flashing English (the early script in `app/layout.tsx`).

Words come from, best first:

1. The hand-checked dictionaries: `dict.ts` (the most used app screens) and `dict-site.ts` with
   `site/*.ts` (the website's header, footer, home, demo and plans). Each row has all eight
   languages. `npx tsx scripts/i18n/words.ts` writes them to `words/<lang>.json`, the one small file
   (about 14 KB gzipped) a browser loads when someone picks that language; nobody on English loads
   any. `i18n.test.ts` fails if the files are stale or a row is missing a language or a number.
2. The shared cache (`GET /api/v2/i18n?lang=te`, one CDN-cached response per language, from
   `vm.translation`, migration 0010).
3. For a phrase nobody has asked for yet, one request that translates it once for everyone with
   Bhashini (`BHASHINI_API_KEY`) or Google Cloud Translation (`GOOGLE_CLOUD_TRANSLATION_API_KEY`).
   Only phrases in `catalog.json` (the screens' own English, made by `node scripts/i18n/catalog.mjs`)
   are ever sent, so names, notes and numbers never leave the app, and never one the dictionaries
   already have. The daily job (`i18n.fill`) translates the rest of the catalog ahead of anyone
   asking, a batch at a time.

Cost guards: a paid service is called only while `vm.translation` answers, so no phrase is paid for
twice, and each server stops for the day after `TRANSLATE_MAX_CHARS_DAY` characters (default
300,000). The whole catalog in all eight languages is about 750,000 characters, once; Google's first
500,000 a month are free. Desktop Chrome's on-device translator fills anything still missing there.
Legal pages are translated the same way for reading; the English text is the one that applies. The
phone apps keep English for now.

## Counter bills (walk-ins)

`order.counter` is a bill the shop's own people make for someone at the counter: a walk-in buying
food or groceries, a table eating in, a salon client served without a booking. It is one change, so
the bill, its payment and the handover land together or not at all.

| Part | What it does |
| --- | --- |
| Lines | Any item on the shop's list, 1 to 999 each, up to 100 lines. Prices come from the list. Tracked stock goes down and stops at 0. |
| Customer | Optional. With a 10-digit number they become a regular (orders, spent) and can get the bill on WhatsApp when they ask for it. Without one the bill says Walk-in and only the shop sees it. |
| Money | Paid now (`CASH` or `UPI`, with a payment row) or `null` to collect later from the order page. A flat discount comes off before GST. |
| Handover | `done: true` closes it at once; `false` puts it on the counter board as accepted. |
| Screen | `/console/bill` (B64): items with photos, search and sections, the bill, UPI QR, then print, WhatsApp or the next bill. The counter's quick sale uses the same change. |

The event is `order.billed`, so it never rings as a customer's new order and sends no push.

## Photos and documents

| Step | Where |
| --- | --- |
| The device shrinks the photo (upright, at most 2048 px, WebP or JPEG) | `features/media/upload.ts` |
| It asks for a slot (`POST /api/v2/media`), uploads straight to storage with progress and retries, then calls `POST /api/v2/media/<id>/done` | same |
| The server checks the bytes (JPG, PNG, WebP; PDF for documents), makes copies at 160/320/640/960/1280 px (and the photo's own width when it falls well between two, so a 1200 px photo keeps 1200) as WebP and, for public photos, AVIF (quality 58, about a quarter smaller at the same clarity; browsers that read it get it through `<picture>`), plus a 16 px blur, removes all metadata (location, camera), records the average colour and deletes the original | `server/media/service.ts` |
| Rows store `m_<id>.<w>x<h>.<colour>`; `<Photo>` lays it out at that shape, paints the colour and blur, and lets the browser pick a size | `features/media/ref.ts`, `ui/vm/photo.tsx` |
| A change naming a photo is refused unless it is a finished upload of the same business | `checkRefs` |
| Business documents (PAN, bank proof, licences) stay private; the business and admins open them through five-minute links | `/api/v2/media/<id>/url`, `/api/v2/shops/<id>/documents` |

Storage: `VM_STORAGE_DRIVER=local` (files under `.data/media`, served by the app) or `s3` (Supabase
Storage, AWS S3, R2, MinIO) with `VM_S3_ENDPOINT`, `VM_S3_REGION`, `VM_S3_ACCESS_KEY`,
`VM_S3_SECRET_KEY`, `VM_S3_PUBLIC_BUCKET`, `VM_S3_PRIVATE_BUCKET` and `NEXT_PUBLIC_MEDIA_BASE` (the
public bucket's URL or a CDN in front of it). The private bucket needs CORS allowing `PUT` from the
app's origins.

On vyapaarmate.com (Supabase project `xtxiigpsysomqhfhriie`, region `ap-south-1`, Mumbai), set up on
14 Dec 2026. The first project, `leavfxauztmjgftipvuc` in Seoul, is retired: nothing may point at it.

| Bucket | Access | Limit | Types |
| --- | --- | --- | --- |
| `vm-public` | Public: anyone with a photo's link can open it; nobody can list the bucket | 5 MB | `image/webp`, `image/avif` (the server's copies) |
| `vm-private` | Private: only through the server's signed links | 15 MB | `image/jpeg`, `image/png`, `image/webp`, `application/pdf` (originals, documents) |

Only the server touches them, with Supabase's S3 access keys, which bypass row level security. A
restrictive policy keeps the Storage API closed to `anon` and signed-in users even if a broad
policy is added later; public photo links still work because a public bucket serves files without
it. To recreate them:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vm-public', 'vm-public', true, 5242880, array['image/webp', 'image/avif']),
  ('vm-private', 'vm-private', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
create policy "VyapaarMate buckets: server only" on storage.objects as restrictive for all
  to anon, authenticated
  using (bucket_id not in ('vm-public', 'vm-private'))
  with check (bucket_id not in ('vm-public', 'vm-private'));
```

Production settings: `VM_STORAGE_DRIVER=s3`,
`VM_S3_ENDPOINT=https://xtxiigpsysomqhfhriie.storage.supabase.co/storage/v1/s3`,
`VM_S3_REGION=ap-south-1`, `VM_S3_PUBLIC_BUCKET=vm-public`, `VM_S3_PRIVATE_BUCKET=vm-private`,
`NEXT_PUBLIC_MEDIA_BASE=https://xtxiigpsysomqhfhriie.supabase.co/storage/v1/object/public/vm-public`,
and the access key pair from Storage settings (S3 connection) as Sensitive `VM_S3_ACCESS_KEY` and
`VM_S3_SECRET_KEY`.

## Background work

Work that follows a change is saved in the same transaction as a job (`vm.job`), so nothing is
lost if a server stops; workers claim jobs with `FOR UPDATE SKIP LOCKED`, retry with backoff (30 s
doubling to an hour, 8 tries) and record what failed.

| Job | Does |
| --- | --- |
| `message.send` | Sends a WhatsApp update to the customer; the message's status changes live on the business's screens (sent, or not sent after the last try). |
| `push.send` | Phone notifications through Expo's push service: new orders and customer cancellations to the business's phones, order progress and payments to the customer's. Dead tokens are removed. |
| `payments.event` | One checked gateway webhook (stored once in `vm.webhook`): plan payments, AutoPay, refunds, a shop's own account. Plans change only for the full amount ([billing.md](billing.md)). |
| `billing.tick` | Hourly: renewals, reminders, AutoPay notices and charges, grace, the move to Free. |
| `billing.registered`, `billing.approved`, `billing.notify`, `billing.sync` | Founding 100 places on registering (and on approval for businesses that registered earlier); billing messages to the owner; the plan onto the shop. |
| `payments.refundOrder`, `payments.refund` | Refunds a paid online order that was cancelled or paid twice. |
| `whatsapp.check` | Asks Meta how our WhatsApp number, webhook, templates and account stand, and emails the Admins what changed ([whatsapp.md](whatsapp.md)). |
| `retention` | Daily: prunes log entries older than 30 days (devices further behind reload), old change ids, sessions, codes, and failed uploads. |

Jobs run right after the change that queued them (`after()` in the push route), from the daily
scheduler (`/api/v2/jobs/run`, needs `CRON_SECRET`; on a Vercel plan with minute crons, run it
every minute for faster retries), or continuously with `npx tsx scripts/jobs/worker.ts` when
self-hosting. Phones register for notifications at `POST /api/v2/devices/push`.

A device's snapshot of its own business holds every open order and, from the last 14 days, the
newest 4,000 closed orders and payments, 3,000 messages, 4,000 customers (by last visit) and 500
tickets; an admin looking across many businesses gets a lighter set for each. The next token of the
day reads only today's highest one. `0008_vm_scale_indexes.sql` backs the directory and customer
lookups: apply it with `scripts/db/migrate.ts` like the others.

Changes to one business run one at a time (its `vm.shop_head` row is locked), so tokens and the
log never collide; different businesses run in parallel. A retried change id gets the stored
answer, never a second run.

## Run it locally

```bash
# A local Postgres 16 (never point these scripts at a shared or production database)
export VM_DATABASE_URL=postgres://vm:vm-local-only@localhost:5432/vyapaarmate
npx tsx scripts/db/migrate.ts          # apply server/migrations
VM_SEED_ADMIN_PASSWORD=admin-local-pass npx tsx scripts/db/seed.ts   # demo businesses and accounts

NEXT_PUBLIC_SYNC_MODE=remote npx next dev --webpack -p 3100
```

The seed prints the admin's authenticator secret and recovery codes. On a real database a new admin
account is only a row in `vm.account` (role `admin`, an email, no password): the person sets a
password from the emailed link (Can't sign in on /admin/sign-in), then the two-step page has them
scan a new authenticator and save 10 recovery codes before the console opens. In development, sign-in codes
are printed by the server and shown on screen as "Testing: your code is ...".

## Checks

```bash
node --import tsx --test features/sync/sync.test.ts            # the shared rules
node --import tsx --test server/sync/service.test.ts           # the server against local Postgres
node --import tsx --test server/sync/team-records.test.ts      # the team's records and powers, local Postgres
node --import tsx --test server/intake.test.ts                 # complaints, listing reports and contact messages, local Postgres
node --import tsx --test server/admin/team.test.ts             # the team (invites, roles, removal) and the audit log, local Postgres
node --import tsx --test features/team.test.ts                 # what each role may see and do
node --import tsx --test server/admin/access.test.ts           # each role held to it by the server, local Postgres
node --import tsx --test server/admin/console.test.ts          # the console's settings facts and gateway events, local Postgres
node --import tsx --test server/admin/whatsapp.test.ts         # WhatsApp connected from Settings, against a stand-in for Meta, local Postgres
node --import tsx --test server/admin/look.test.ts             # app icons and festivals, local Postgres
node --import tsx --test server/media/*.test.ts                # uploads, S3 signing
node --import tsx --test server/jobs/jobs.test.ts              # messages, notifications, retries, clean-up
node --import tsx --test server/billing/billing.test.ts        # plans, payments, renewals, invoices, codes (docs/billing.md)
node --import tsx --test server/auth/two-step.test.ts         # the admin's sealed authenticator and first-time setup
node --import tsx --test server/reseal.test.ts                 # stored keys sealed again after a key change (docs/secrets.md)
node --import tsx --test server/migrations.test.ts             # every v2 table closed to Supabase's API roles
npx tsx scripts/qa/v2-api-smoke.ts                             # the API as the apps call it
python3 scripts/qa/remote_flow.py                              # two people in two browsers
```

## Settings

| Variable | Use |
| --- | --- |
| `VM_DATABASE_URL` | Postgres for the `vm` schema (falls back to `DATABASE_URL`). |
| `VM_DATABASE_DIRECT_URL` | A direct (session) connection for the live stream's LISTEN, when `VM_DATABASE_URL` is a transaction pooler. When v2 shares the main database (no `VM_DATABASE_URL`), the stream listens on `DIRECT_URL` instead of `DATABASE_URL`, whose transaction pooler drops LISTEN (`server/db.ts` `listenUrl`). |
| `VM_MIGRATE_ON_DEPLOY` | `1` makes each Production build apply the waiting v2 database updates (`server/migrations`) before building, over `VM_DATABASE_DIRECT_URL`, else `VM_DATABASE_URL`, else `DIRECT_URL` (when v2 shares the main database). A transaction pooler URL (port 6543) stops the build: set `VM_DATABASE_DIRECT_URL` then. Off by default: then they are applied by hand with `scripts/db/migrate.ts`. |
| `VM_DATABASE_CA` | Supabase's CA certificate (Database settings, SSL configuration, Download certificate), as PEM text or with `\n` for line breaks. Needed with Supabase: node-postgres checks the certificate for `sslmode=require`, and Supabase's is signed by its own CA, so without this the v2 server, live stream, job worker and `scripts/db/migrate.ts` fail with "self-signed certificate in certificate chain". With it the connection stays encrypted and verified (`server/db-url.ts`). |
| `VM_AUTH_SECRET` | Pepper for one-time codes. |
| `VM_OTP_DRIVER` | `log` (development) or `whatsapp` (authentication template), used only while WhatsApp is not connected in Settings. Without `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN`, phone codes are off and sign-in codes go by email. |
| `VM_EMAIL_DRIVER` | `log` or `resend` (with `RESEND_API_KEY`, `VM_EMAIL_FROM`, optional `VM_EMAIL_REPLY_TO`). Every email uses one layout, `server/notify/email.ts`: sign-in codes, password resets and owner notices (plan, payments, refunds). |
| `VM_MSG_DRIVER` | `log` or `whatsapp`, used only while WhatsApp is not connected in Settings (with `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, and for receipts, STOP and replies `WHATSAPP_APP_SECRET` and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`). Templates, campaigns and the Meta setup: [whatsapp.md](whatsapp.md). |
| `NEXT_PUBLIC_SYNC_MODE` | `remote` for real data; anything else keeps the in-browser demo. Pages under `/demo/` always run the demo. |
| `VM_PUSH_DRIVER` | `log` or `expo` (optional `EXPO_ACCESS_TOKEN`). |
| `CRON_SECRET` | Lets the scheduler call `/api/v2/jobs/run`. |
| `VM_PAYMENT_PROVIDER`, `VM_ALLOW_TEST_PAYMENTS`, `VM_COMPANY_STATE_CODE`, `CASHFREE_*` | Plans, payments and invoices: the test gateway or Cashfree. All of them are in [billing.md](billing.md#settings). |
| `NEXT_PUBLIC_COMPANY_CIN`, `_GSTIN`, `_ADDRESS`, `_EMAIL`, `_PHONE` | Company facts on the contact, about and legal pages (`features/site/company.tsx`). A fact that is not set is left off public pages; the admin shows it as Not set. |
| `NEXT_PUBLIC_GRIEVANCE_NAME`, `_EMAIL`, `_PHONE` | The grievance officer, shown on the complaints, about, contact and privacy pages. |
| `NEXT_PUBLIC_COURTS_CITY` | The city named in the terms' jurisdiction clause. |
| `NEXT_PUBLIC_SUPPORT_PHONE` | The urgent support line on the help pages (web and business app as `EXPO_PUBLIC_SUPPORT_PHONE`). Hidden when not set. |
| `NEXT_PUBLIC_TEAM` | The about page's team, as `Name: Role; Name: Role`. The team block is hidden when not set. |
| `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256` | Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, so password reset links open in the customer app. |
| `VM_MIN_APP_VERSION` | The oldest phone-app version that may still order and pay, until Settings has one for each app (default 1.0.0). Older apps show CA10 or BA07 and keep checkout closed. |
