# VyapaarMate v2 backend

The web apps and the phone apps share one sync engine (`features/sync`). In the demo it runs in
the browser; with `NEXT_PUBLIC_SYNC_MODE=remote` it talks to this server.

## Pieces

| Part | Where | What it does |
| --- | --- | --- |
| Rules | `features/sync/model.ts` | Every change (place order, accept, price, register shop...) is a mutation. The device runs it at once for a quick answer; the server runs the same code again against Postgres and its answer is final. |
| Store | `server/migrations/*.sql`, schema `vm` | Current rows (`vm.row`), one gap-free event log per business (`vm.event`, `vm.shop_head`), every change id seen (`vm.mutation`), accounts, sessions, codes, jobs, images. |
| Sync API | `app/api/v2/sync/*` | `push` (run queued changes, each once), `snapshot` (what this person may see), `pull` (events after each cursor), `stream` (server-sent events: "this business's log moved"). |
| Who sees what | `server/sync/visibility.ts` | A business's people and admins see all of it; anyone else sees menus and their own orders (by verified phone or tracking link). |
| Sign-in | `server/auth/*`, `app/api/v2/auth/*` | Customers: phone code, or email and password. Businesses: phone code or email and password. Admins: email, password and an authenticator code (or a recovery code). Sessions are random tokens; only their SHA-256 is stored. Web uses an httpOnly cookie, the apps a bearer token. |
| Client link | `features/sync/remote.ts` | Gives the SyncClient one local sequence over many businesses' logs, follows more as screens need them, reconnects, and keeps unsent changes in storage. |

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
