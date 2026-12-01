# src/sync: the app runtime

One sync device per app, sign-in, uploads and push. Import from `@/sync`. Screen agents don't edit
these files: ask the lead for changes.

## Reading and changing data

Screens use the shared engine (`features/sync`) through these, never `fetch` for data:

| Export | What |
| --- | --- |
| `useSnapshot()` | `{ ready, world, status, pending, flashes, notices, ... }` from `features/sync/react.tsx`. `world` is the rows: shops, items, orders, payments, customers... |
| `useClient()` | `client.mutate(name, args)` runs a change at once (optimistic) and queues it for the server (`features/sync/model.ts` lists the mutations). Returns `{ ok, id }` or `{ ok: false, error }`; refusals already show as a toast. |
| `useSyncEvents((event, own) => ..., deps)` | each confirmed event after mounting (`event.kind`: "order.placed", "payment.received"...). |
| `useFollow(scope)` | loads and follows part of the data while the screen is open; true once loaded (always true in the demo). Scope: `{ shops, slugs, directory, mine, tokens }`. |
| `follow(scope)` | the same, outside React. |
| `refresh()` | for `Screen onRefresh`: pulls anything new, resolves when the server answered. |
| `useClock(ms)` | the time, ticking (default 15 s). |
| `useBusinessId()` | the business the business app works on (signed-in owner's or staff member's shop; the demo shop in the demo). |
| `Flash` (in `@/ui`) | the green wash for rows another device changed. |

How it runs (`runtime.ts`): `SyncRoot` (root layout) starts the device and shows the splash until
it is ready.

- `EXPO_PUBLIC_SYNC_MODE=remote` (default): a `RemoteLink` (`features/sync/remote.ts`) to
  `EXPO_PUBLIC_API_URL` (default https://www.vyapaarmate.com) with this install's device id
  (`x-vm-device`) and the bearer token; no cookies. Live: server-sent events read over
  XMLHttpRequest (`stream.ts`), reconnecting with backoff (1 s to 30 s) and pulling every 5 s
  while no stream works. Unsent changes wait in AsyncStorage (`queue.ts`) and send on reconnect.
  Coming back to the foreground pulls and reconnects at once.
- `EXPO_PUBLIC_SYNC_MODE=demo`: the in-memory demo server (`features/sync/hub.ts`), as on the
  website's demo. New demo orders arrive at the counter every 40 to 70 s.
- `features/sync/react.tsx` imports the website's `runtime.ts`; Metro hands it
  `shared-runtime.ts` instead (see `metro.config.js`), so its hooks use this app's client.

## Signing in (`account.ts`)

`/api/v2/auth/*` with `kind: "app"`: the server answers with a token, kept in SecureStore
(localStorage on Expo web). A fresh install forgets any Keychain leftovers. After sign-in the
device reloads as the new person (customer: `{ mine: true }`; owner or staff:
`{ shops: [shopId], mine: true }`).

| Export | What |
| --- | --- |
| `useAccount()` | `{ loaded, account }` (`account.role` customer \| owner \| staff, `shopId`, `phone`, `name`). |
| `requestCode(phone, purpose)` | purpose customer \| business \| join. Returns `{ otpId, resendIn, devCode? }` (`devCode` only from development servers: show "Testing: your code is ..."). |
| `confirmCode({ otpId, phone, code, purpose, name?, email? })` | signs in; returns the account. |
| `passwordSignIn(login, password, app)` | app customer \| business. |
| `signOut()`, `deleteAccount()` | |
| `requestEmailCode(email)`, `confirmEmailCode(otpId, email, code)` | add or change an email. |
| `requestReset(email)`, `resetPassword(token, password)` | `resetPassword` returns `{ signedIn }`: false until the server returns app tokens there (then ask to sign in). |
| `becomeOwnerOf(shopId)` | after registering a business: waits for the account to own it, then reloads. |
| `isBusiness(account)`, `currentAccount()`, `refreshAccount()`, `api(path, body?)`, `ApiError` | |

Admins and the two-step code are web-only. Demo mode needs no server: any number and any 6 digits
work; the customer app starts signed in as the demo customer (Kavya Rao), the business app signed
out.

## Photos and documents (`upload.ts`)

| Export | What |
| --- | --- |
| `usePhotoUpload(purpose, shopId, label?)` | `{ state, pick(source), upload(file), retry(), reset() }`. `pick("camera" \| "library" \| "document")` resolves to the stored ref (or null). `state`: status, progress 0–1, stage, error, preview (an on-device URI for `Photo`), ref. Pair with `UploadVeil`. |
| `pickPhoto(source)`, `pickDocument()` | the pickers alone. |
| `uploadMedia(file, options)` | shrink on the phone (upright, at most 2048 px, WebP or JPEG 0.86), then `POST /api/v2/media`, PUT with progress, `POST /api/v2/media/<id>/done`. Retries a dropped connection three times. |

Purposes: shop-logo, shop-cover, shop-photo, item, avatar, document (with `label`: pan, bank,
fssai, gst, clinic, renewal). Documents stay private.

## Push (`push.ts`; no-op on web)

| Export | What |
| --- | --- |
| `askForNotifications()` | asks (call it from the screen that explains why: CA05, BA04) and registers the token. |
| `registerPushToken()` | sends the Expo push token to `POST /api/v2/devices/push { token, platform, app }` when allowed and signed in (the root layout calls it after sign-in). |
| `useNotificationTaps` | mounted in the root layout: a tap opens `data.url`, or the order (business: `routes.business.order(orderId)`; customer: `routes.customer.track(key)`). |

## Routes

`src/routes.ts` holds the paths screens link to. Add the route there when you add its file.
Screens not built yet open the "This screen is coming" page.

## Tests

`npx jest`: the queue store, the stream parser and reconnects, upload retries.
