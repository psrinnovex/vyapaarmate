# Building the native phone apps

The phone apps are native (Expo, React Native), built from the approved phone boards. This guide is
the working agreement for everyone (people and agents) building them. Read `CLAUDE.md`,
`docs/design-system-v2.md`, `docs/backend-v2.md` and `apps/mobile/AGENTS.md` first.

## Two apps, one project

`apps/mobile` is one Expo SDK 57 project that builds two store apps, picked by `APP_VARIANT`:

| Variant | Name | Bundle / package id | Starts at |
| --- | --- | --- | --- |
| `customer` | VyapaarMate | `com.pshrinnovex.vyapaarmate` | `/(customer)` |
| `business` | VyapaarMate Business | `com.pshrinnovex.vyapaarmate.business` | `/(business)` |

The earlier screens in `apps/mobile/src` (the old Marigold design) are replaced. Keep
`app.config.ts` (extend it for the variants), `eas.json`, `plugins/`, `scripts/` and the store
privacy settings.

## Where things are

| What | Where |
| --- | --- |
| Design source for each board | `/home/claude/designs/frag/<board>.html`, rendered with `/home/claude/designs/project/vm.css`; `python3 /home/claude/designs/preview.py --shots <board>` makes a PNG |
| The same screen on the web (behaviour, copy, data hooks) | `screens/<area>/<board>.tsx` and `screens/<area>/parts/*` (see `scripts/design/routes.py` for board → web route) |
| Shared engine (imported, never copied) | `features/sync/{model,client,remote,hub,seed,format}.ts`, `features/sync/react.tsx`, `features/media/ref.ts`, via the `@shared/*` alias |
| App code | `apps/mobile/src/app/(customer)/**`, `apps/mobile/src/app/(business)/**` (expo-router), `apps/mobile/src/ui/*` (kit), `apps/mobile/src/sync/*` (runtime, auth, uploads) |

## Boards per app

- Customer app: CA01 to CA11 (splash, welcome, language, location, notifications, home, search,
  scan, alerts, update, offline) and the customer boards C01 to C32 (shop, item, services, booking
  time, cart, checkout, code, pay, waiting, failed, placed, track, booking, receipt, cancel, report,
  rate, sign-in, account, orders, bookings, saved shops, privacy, data, delete, settings, help,
  queue, best time), plus W21 (legal) and W26 (offline).
- Business app: BA01 to BA09 (splash, sign-in, email, code, choose shop, permissions, soundbox,
  changes waiting, update, welcome, reset), B14-counter-phone and the business boards B15 to B63 in
  their phone layout, registration B01 to B13, staff PIN B59, and Mitra AI1 to AI11.

## Rules

1. **The board is the spec.** Same copy, order, sizes, colours and spacing as the phone board. Make
   it work; don't restyle it. Where a board is desktop-only on the web, use its phone layout.
2. **Real data first.** Screens read and change data only through the shared engine
   (`useSnapshot`, `useClient().mutate(...)`, `useSyncEvents`, `Flash`) and the app runtime
   (`src/sync`). With `EXPO_PUBLIC_SYNC_MODE=demo` the same screens run on the in-memory demo
   (`features/sync/hub.ts`), so every screen can be opened without a server.
3. **Every screen links on.** Buttons and rows go where the board says (the web screen shows where).
   Back gestures and the Android back button work everywhere.
4. **Native feel.** Reanimated for motion (screen transitions, list arrivals with
   `entering`/`layout`, sheet springs, the live green flash); `expo-haptics` on accept, paid and
   errors; pull to refresh on lists; respect Reduce Motion.
5. **Keyboard.** Each field sets `returnKeyType` and moves to the next with `onSubmitEditing`; the
   last one submits. Bottom docks and sheets ride above the keyboard and settle back when it closes
   (`react-native-keyboard-controller`). Nothing hides behind the keyboard.
6. **Photos.** `Photo` (expo-image) for every stored photo; uploads through `src/sync/upload.ts`
   (pick or take, shrink on the phone, upload with progress and retry). Documents stay private.
7. **Shared files belong to the lead.** Screen agents don't edit `src/ui/*`, `src/sync/*`,
   `app.config.ts`, `metro.config.js`, `package.json` or anything outside `apps/mobile`. Ask for
   kit changes in your report; put screen-only pieces in `src/screens/<area>/`.
8. **No commits.** Don't run `git commit` or `git push`.
9. **Checks before you stop.** In `apps/mobile`: `npx tsc --noEmit`, `npx expo lint`, `npx jest`
   for logic you add, and open your screens on Expo web at 390 x 844 (see below) and compare them
   with the board PNGs. List anything you could not finish.

## Running

```bash
cd apps/mobile
npm install                      # once
# Demo data, no server (customer on 8081, business on 8082):
EXPO_PUBLIC_SYNC_MODE=demo APP_VARIANT=customer npx expo start --web --port 8081
EXPO_PUBLIC_SYNC_MODE=demo APP_VARIANT=business npx expo start --web --port 8082
# Real data: the API from docs/backend-v2.md on :3100 (it must trust the Expo web origins,
# TRUSTED_ORIGINS=http://localhost:8081,http://localhost:8082), then
EXPO_PUBLIC_API_URL=http://localhost:3100 APP_VARIANT=business npx expo start --web --port 8082
# Business sign-in: 9000000101 (Sri Sai Tiffins); the code shows on screen ("Testing: your code is ...").
```

Check a screen at phone size and compare it with its board:

```bash
python3 scripts/web-shot.py http://localhost:8081/home /tmp/CA06.png
python3 /home/claude/designs/preview.py --shots CA06-home   # -> /home/claude/designs/shots/CA06-home.png
```

The routes on web drop the group names: `/(customer)/(tabs)/home` is `/home`. Each variant has its
own Metro cache; after changing `app.config.ts` or `metro.config.js`, start with `-c`.

Checks: `npx tsc --noEmit`, `npx expo lint`, `npx jest`, and `npx expo export -p ios -p android`
(the store bundles; `APP_VARIANT=business` for the business app). Fonts are made by
`python3 scripts/build-fonts.py`, icons by `node scripts/gen-icons.mjs`.

Expo web is for checking layouts and flows here; the store apps are the iOS and Android builds
(`eas build --profile preview` or `preview-business`).

Every build carries the festival icons and the everyday icon the team uploaded ([festivals.md](festivals.md)). The
home-screen icon switches with a native module in this repo (`apps/mobile/modules/app-icon`), so it needs a store or APK
build; Expo Go and the web preview leave it out.

Store build settings (EAS environment):

- `EXPO_PUBLIC_API_URL`: the API's address (`https://www.vyapaarmate.com` by default).
- `EXPO_PUBLIC_COMPANY_*` and `EXPO_PUBLIC_GRIEVANCE_*`: the company facts for the in-app legal pages.
  They are the same facts as the website's `NEXT_PUBLIC_*` settings (`features/company.ts`). A fact
  that is not set is left out. What an Admin saves on the team console, Settings, replaces them in the
  app without a new build (`apps/mobile/src/sync/platform.ts`).
- Password reset links open in the customer app once the website serves its link files. Set
  `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` on the website (docs/backend-v2.md).
