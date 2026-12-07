# src/ui: the native screen kit

Everything a phone board is built from. It mirrors the web kit (`ui/vm/*`, `app/vm.css`) and the
tokens in `docs/design-system-v2.md`. Import from `@/ui`. Screen agents don't edit these files: ask
the lead for changes.

Rules that come with it:

- Text only through `Text` and its variants. Never set `fontWeight` or `fontFamily` by hand: each
  weight is its own font file (`weight={600}` picks Instrument Sans 600).
- Colours from `color` (or `useTheme()` inside a night stage). Radii from `radius`.
- Board padding goes on `Screen` (`pad`), not on a wrapper View.
- `client.mutate(...)` refusals already show as a toast (SyncRoot); don't toast `result.error` again.
- Tappable surfaces (Card, Slip, Panel, Night, Row with `onPress`) read as links; buttons inside
  them stay buttons.
- Every screen follows `docs/unslop.md`:
  - No emoji, no exclamation marks and no greeting headlines.
  - One-sentence strings end without a period.
  - Weights 400 to 600 (`weight={700}` renders as 600).
  - Spacing on the 4 px grid.
  - Springs that settle without a bounce.

## Tokens (`theme.ts`)

| Export | What |
| --- | --- |
| `color` | ink, paper, signal (fills only), leaf (green text), counter, rule, smoke, state pairs (pending/pendingBg, alert/alertBg, info/infoBg, done/doneBg), night stage (nightRaised, nightRule, nightMuted), veg, nonVeg |
| `radius` | control 6, button 8, buttonLg 10, card 14, sheet 22, stage 28, round |
| `shadow` | the one floating shadow (sheets, toasts) |
| `font` | family names: headline (Anek 108/760, `.d`), sign (114/700), counter (82/650, `.num`), label (100/600), anek (100/500), body / body500 / body600 / body700 (Instrument Sans), te / kn / hi (Anek Telugu, Kannada, Devanagari 700) |
| `motion` | t1 120, t2 200, t3 320, t4 600 ms, `ease`, `spring` (stiffness 380, damping 32) |
| `light`, `night`, `useTheme()`, `ThemeContext` | palettes; components inside `<Night>` or `<Screen night>` read the night one |
| `FONTS` | the font map `useFonts` loads (root layout) |

## Text (`text.tsx`)

| Component | Props |
| --- | --- |
| `Text` | `variant` body \| headline \| num \| label \| anek, `size` (px), `weight` 400–700 (body), `muted`, `green`, `color`, `lh` (line height × size), `center`, plus RN Text props. Nested Text keeps the outer size and colour. |
| `Headline` | `.d` headline (role header). Default 28 px, line height 1. |
| `Num` | `.num` counter numbers: money, tokens, counts, times (tabular figures). |
| `Label` | Anek 600 (button text). |
| `Muted` | secondary text. |
| `ErrorText` | a field's error line (14 px, alert red, role alert). |

## Controls

| Component | Props |
| --- | --- |
| `Button` | `children`, `onPress`, `tone` signal \| ink \| out \| ghost \| danger, `size` sm 40 \| md 48 \| lg 52, `busy`, `disabled`, `full`, `icon`, `haptic` tap \| select \| success \| warning \| error \| none (default tap), `testID`, `style`. Presses down 2 px. |
| `Act` | inline text action ("Change it"): `onPress`, `weight`, `size`, `underline`, `color`. Put inside a `Text`. |
| `IconButton` | 44 px icon target: `name`, `label` (required), `onPress`, `size`, `color`. |
| `Field` | the `.inp` box: `label`, `value`, `onChangeText`, `pre`, `post`, `hint`, `error`, `invalid`, `multiline`, `rows`, `height`, `next` (ref of the next field: Next moves there), `onSubmitEditing` (last field submits), `boxStyle`, all TextInput props; forwards its ref to the TextInput. Focus: 2 px leaf border + ring; error: red. |
| `FieldPrefix` | "+91" before a phone number. |
| `Otp` | 6 code boxes over one real input (typing, Backspace, paste, SMS autofill): `length`, `value`/`defaultValue`, `onChange`, `onComplete` (once per full code), `error` (shakes, buzzes), `height`, `fontSize`, `autoFocus`; ref `{ focus(), clear() }`. |
| `Seg` | segmented choice: `items` (strings), `index`/`defaultIndex`, `onChange`, `label`. The thumb springs. |
| `Switch` | `on`, `onChange`, `label` (required), `disabled`. Knob springs. |
| `Tick` | tick box with words: `on`, `onChange`, `children`. |
| `Chip` | state chip, always with words: `tone` plain \| new \| wait \| ok \| bad \| ink, `children`, `icon`, `height` (28), `size` (13). |
| `ChipFilter` | one-of filter chips, scrolls sideways: `items` `{label, tone?}[]`, `index`/`defaultIndex`, `onChange`, `label`. |
| `FoodMark` | veg / non-veg mark: `food` VEG \| NON_VEG \| EGG. |

## Surfaces and lists

| Component | Props |
| --- | --- |
| `Card` | `.card`: white, hairline, 14 px. `onPress` makes it tappable (presses to 0.99, border goes black); `role` link (default) \| button; `accessibilityLabel`, `style`. |
| `Slip` | `.slip`: the order ticket (2 px black border). Same props. |
| `Panel` | `.panel`: counter-grey block. Same props. |
| `Night` | `.night` stage: black, white text, green = signal; everything inside reads the night palette. Same props. |
| `Raised` | `.raised` block on the night stage. |
| `Rule` | hairline. |
| `Rows` / `Row` | data rows: `left`, `title`, `sub`, `right`, `onPress` (chevron unless `chevron={false}`), `divider` (hairline under it; false on the last), `pad` (8), `role`, `accessibilityLabel`. |
| `Skeleton` | loading block: `w`, `h`, `r`. Breathes (still with Reduce Motion). |
| `ShopBoard` | black bilingual signboard: `shop` (row with local, name, script) or `local`/`name`/`script`, `size` (English, 15), `localSize`. Picks the Telugu, Kannada or Devanagari font. |
| `Photo` | stored photo `value` ("m_<id>.<w>x<h>.<colour>") or a plain/on-device URI: `alt` (required), `ratio`, `fit`, `priority`, `radius`, `fallback`, `style`. Colour + 16 px blur at once, fades in, expo-image picks the size for the view. |
| `UploadVeil` | over a photo tile while it uploads: `state` (from `usePhotoUpload`), `onRetry`. |
| `Clay` | customer-app 3D icon (Fluent Emoji, MIT): `name` (file name in assets/clay), `size`. Decoration only; business app uses `Icon`. |
| `Icon` | line icon, same names as `ui/vm/icons.ts`: `name`, `size` (22), `color`, `strokeWidth`, `title` (makes it an image for screen readers). Regenerate with `node scripts/gen-icons.mjs`. |
| `Qr` | QR code: `value` (shop link, `upi://pay?...`), `size` (220), `label`. |

## Screens, navigation, overlays

| Component | Props |
| --- | --- |
| `Screen` | every screen's frame: `children`, `back` (44 px back button), `backTo`, `onBack`, `night`, `bg`, `pad` [top, sides, bottom] (board padding, default 48/20/0; taller notches add the difference), `scroll` (default true; keyboard-aware: the focused field stays in view), `dock` (actions pinned to the bottom: ride above the keyboard, settle back, keep clear of the tab bar), `onRefresh` (pull to refresh; spinner until the promise settles), `contentStyle`, `testID`. Sets the status bar colour. |
| `TabBar`, `CUSTOMER_TABS`, `BUSINESS_TABS` | the boards' tab bar; pass to expo-router `Tabs` as `tabBar`. Route files must be named as in the specs (home, search, scan, orders, account / counter, orders, menu, money, more). |
| `Sheet` | bottom sheet: `open`, `onClose`, `label` (required), `title`, `children`. Spring, drag the grip down to close, backdrop tap and Android back close it, rides above the keyboard, scrolls when tall. |
| `toast(text, { tone ok \| bad \| info, action { label, onPress }, ms })`, `dismissToast(id)`, `Toaster` | bottom toasts above the keyboard, tab bar and dock; `action` for Undo. `bad` buzzes. `Toaster` is mounted once in the root layout. |

## Motion

| Export | What |
| --- | --- |
| `Arrive` | wraps a live list item: springs in (`from` top \| left \| fade), fades out, neighbours slide. Key it by the row id. |
| `Reveal` | rises in once on mount (`delay`). For things that arrive, not every section. |
| `LiveDot` | green dot with soundwave rings: `size`, `state` live \| syncing \| offline. |
| `Flash` | `id`: washes green once when another device changes that row (sync engine flashes). |
| `FlashOnChange` | `value`: washes green when the value changes (any device). |
| `CountUp` | number that counts to its new value then flashes: `to`, `from`, `format`, `ms`, plus Text props. |
| `Spinner` | the busy ring. |
| `arrive` | Reanimated presets: fromTop, fromLeft, fade, leave, layout. |
| `useReduceMotion` | true when the phone asks for less motion (all kit motion already respects it). |
| `haptic` | tap, select, success (accept, paid), warning (new order), error. Silent on web. |
