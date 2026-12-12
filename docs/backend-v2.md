# VyapaarMate v2 backend

The web apps and the phone apps share one sync engine (`features/sync`). In the demo it runs in
the browser; with `NEXT_PUBLIC_SYNC_MODE=remote` it talks to this server.

## Pieces

| Part | Where | What it does |
| --- | --- | --- |
| Rules | `features/sync/model.ts` | Every change (place order, accept, price, register shop...) is a mutation. The device runs it at once for a quick answer; the server runs the same code again against Postgres and its answer is final. |
| Store | `server/migrations/*.sql`, schema `vm` | Current rows (`vm.row`), one gap-free event log per business (`vm.event`, `vm.shop_head`), every change id seen (`vm.mutation`), accounts, sessions, codes, jobs, images. |
| Sync API | `app/api/v2/sync/*` | `push` (run queued changes, each once), `snapshot` (what this person may see), `pull` (events after each cursor), `stream` (server-sent events: each change as it commits, see Live sync at scale). |
| Who sees what | `server/sync/visibility.ts` | A business's people and admins see all of it; anyone else sees menus and their own orders (by verified phone or tracking link). |
| Sign-in | `server/auth/*`, `app/api/v2/auth/*` | Customers: phone code, or email and password. Businesses: phone code or email and password. Admins: email, password and an authenticator code (or a recovery code). Sessions are random tokens; only their SHA-256 is stored. Web uses an httpOnly cookie, the apps a bearer token. |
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
| The server checks the bytes (JPG, PNG, WebP; PDF for documents), makes WebP copies at 160/320/640/1280 px plus a 16 px blur, removes all metadata (location, camera), records the average colour and deletes the original | `server/media/service.ts` |
| Rows store `m_<id>.<w>x<h>.<colour>`; `<Photo>` lays it out at that shape, paints the colour and blur, and lets the browser pick a size | `features/media/ref.ts`, `ui/vm/photo.tsx` |
| A change naming a photo is refused unless it is a finished upload of the same business | `checkRefs` |
| Business documents (PAN, bank proof, licences) stay private; the business and admins open them through five-minute links | `/api/v2/media/<id>/url`, `/api/v2/shops/<id>/documents` |

Storage: `VM_STORAGE_DRIVER=local` (files under `.data/media`, served by the app) or `s3` (Supabase
Storage, AWS S3, R2, MinIO) with `VM_S3_ENDPOINT`, `VM_S3_REGION`, `VM_S3_ACCESS_KEY`,
`VM_S3_SECRET_KEY`, `VM_S3_PUBLIC_BUCKET`, `VM_S3_PRIVATE_BUCKET` and `NEXT_PUBLIC_MEDIA_BASE` (the
public bucket's URL or a CDN in front of it). The private bucket needs CORS allowing `PUT` from the
app's origins.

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
| `billing.approved`, `billing.notify`, `billing.sync` | Founding 100 places on approval; billing messages to the owner; the plan onto the shop. |
| `payments.refundOrder`, `payments.refund` | Refunds a paid online order that was cancelled or paid twice. |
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

The seed prints the admin's authenticator secret and recovery codes. In development, sign-in codes
are printed by the server and shown on screen as "Testing: your code is ...".

## Checks

```bash
node --import tsx --test features/sync/sync.test.ts            # the shared rules
node --import tsx --test server/sync/service.test.ts           # the server against local Postgres
node --import tsx --test server/media/*.test.ts                # uploads, S3 signing
node --import tsx --test server/jobs/jobs.test.ts              # messages, notifications, retries, clean-up
node --import tsx --test server/billing/billing.test.ts        # plans, payments, renewals, invoices (docs/billing.md)
npx tsx scripts/qa/v2-api-smoke.ts                             # the API as the apps call it
python3 scripts/qa/remote_flow.py                              # two people in two browsers
```

## Settings

| Variable | Use |
| --- | --- |
| `VM_DATABASE_URL` | Postgres for the `vm` schema (falls back to `DATABASE_URL`). |
| `VM_DATABASE_DIRECT_URL` | A direct (session) connection for the live stream's LISTEN, when `VM_DATABASE_URL` is a transaction pooler. |
| `VM_AUTH_SECRET` | Pepper for one-time codes. |
| `VM_OTP_DRIVER` | `log` (development) or `whatsapp` (authentication template). |
| `VM_EMAIL_DRIVER` | `log` or `resend` (with `RESEND_API_KEY`, `VM_EMAIL_FROM`). |
| `VM_MSG_DRIVER` | `log` or `whatsapp` (with `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`). |
| `NEXT_PUBLIC_SYNC_MODE` | `remote` for real data; anything else keeps the in-browser demo. |
| `VM_PUSH_DRIVER` | `log` or `expo` (optional `EXPO_ACCESS_TOKEN`). |
| `CRON_SECRET` | Lets the scheduler call `/api/v2/jobs/run`. |
| `VM_PAYMENT_PROVIDER`, `VM_ALLOW_TEST_PAYMENTS`, `VM_COMPANY_STATE_CODE`, `CASHFREE_*` | Plans, payments and invoices: the test gateway or Cashfree. All of them are in [billing.md](billing.md#settings). |
| `NEXT_PUBLIC_COMPANY_CIN`, `_GSTIN`, `_ADDRESS`, `_EMAIL`, `_PHONE` | Company facts on the contact, about and legal pages (`features/site/company.tsx`). A fact that is not set is left off public pages; the admin shows it as Not set. |
| `NEXT_PUBLIC_GRIEVANCE_NAME`, `_EMAIL`, `_PHONE` | The grievance officer, shown on the complaints, about, contact and privacy pages. |
| `NEXT_PUBLIC_COURTS_CITY` | The city named in the terms' jurisdiction clause. |
| `NEXT_PUBLIC_SUPPORT_PHONE` | The urgent support line on the help pages (web and business app as `EXPO_PUBLIC_SUPPORT_PHONE`). Hidden when not set. |
| `NEXT_PUBLIC_TEAM` | The about page's team, as `Name: Role; Name: Role`. The team block is hidden when not set. |
| `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256` | Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, so password reset links open in the customer app. |
| `VM_MIN_APP_VERSION` | The oldest phone-app version that may still order and pay (`/api/v2/app/version`, default 1.0.0). Older apps show CA10 or BA07 and keep checkout closed. |
