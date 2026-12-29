# VyapaarMate design system v2 — "Live Counter"

Built from scratch for the 2026 rebuild. Nothing here reuses the earlier Clay & Glass or
Marigold Bazaar systems.

## Subject and idea

VyapaarMate runs the counter of an Indian local shop: orders arrive from the shop's own link,
UPI money lands, customers get WhatsApp updates and come back. Owners glance at it between
customers on a budget Android phone, often in sunlight. The interface behaves like a **live
counter display**: real-time, glanceable, multilingual, honest.

Things from the subject's world that shape the design:

- **The payment soundbox** that announces "₹240 received": live events show a soundwave ring.
- **The UPI QR standee** at every counter: the rounded-top standee frames shop links and QR codes.
- **Bilingual shop signboards** (English with ಕನ್ನಡ, తెలుగు or हिन्दी): shop names are set
  on black boards in Anek, whose Indian scripts were drawn together by Ek Type, Mumbai.
- **Counter numbers**: money, counts and times use Anek's condensed width so they read at a glance.

## Colour

| Token | Hex | Use |
| --- | --- | --- |
| `ink` | #000000 | Text, the one dark stage per page, signboards. True black, from the logo. |
| `paper` | #FFFFFF | The dominant field: pages, cards, sheets. |
| `signal` | #1EC926 | Logo green. Fills only: primary buttons (black text), live dots, sync waves, paid states. Never text on white (2.4:1). |
| `leaf` | #06702A | Green text and icons on white/counter (6.3:1 / 5.7:1). |
| `counter` | #F2F4F0 | Secondary surfaces: panels, inputs, rows. Cool, not cream. |
| `rule` | #DFE3DC | Hairlines and borders. |
| `smoke` | #5B6259 | Secondary text (6.3:1 on white). |

States (always with a word, never colour alone): pending `#8A5A00` on `#FFF1D6`, alert `#C21F1F`
on `#FDE7E7`, info `#0B5CAD` on `#E5F0FB`, done `#06702A` on `#E7F8E5`.

Night stage (one per page, and the app's dark mode): background `ink`, raised `#111611`, rule
`#262D25`, text white, secondary `#A6ADA3`, green `signal`.

## Type

- **Anek Latin** (variable, width 75–125, weight 100–800): headlines at width 112–118 and weight
  760–800; counter numbers at width 75–88 with tabular figures; buttons and labels at width 100,
  weight 600. Indian scripts for signboards: Anek Kannada, Anek Telugu, Anek Devanagari.
- **Instrument Sans** (variable): body, forms, tables, help text. Body 17px/1.55 on the web, 16px
  in dense app screens; line length under 70 characters.
- Scale (1.25): 13, 16, 20, 25, 31, 39, 49, 61, 76, 95 px. Hero headline `clamp(3rem, 9vw, 7.25rem)`.
- Sentence case everywhere. No all-caps labels, no letter-spaced eyebrows, no monospace, no
  middle-dot strings, no arrows appended to button text, no single highlighted word in headlines.

## Shape and depth

- Radius by role: 6px controls and data rows, 14px cards and sheets, 28px stages and devices,
  full round only for chips and live dots.
- Flat by default with `rule` hairlines; floating things (devices, sheets, toasts) get one crisp
  shadow: `0 1px 0 rgb(0 0 0 / .05), 0 18px 40px -22px rgb(0 0 0 / .35)`.
- Primary button: `signal` fill, black text, 52px tall on mobile, presses down 2px.
  Secondary: black outline. Destructive: `alert` fill, white text.

## Motion

1. Everything that moves stands for something real: an order arriving, money landing, a message
   sent, a change syncing. No decorative fade-ups on every section.
2. One orchestrated moment per page (the landing hero runs a live order once on load).
3. Scroll-scrubbed stories use sticky stages: scroll is the user's action, the stage answers.
4. User actions get an answer within 100ms: press, toggle, accept, sync wave.
5. Durations 120 / 200 / 320 / 600ms; ease-out `cubic-bezier(.2,.8,.2,1)`; springs for physical
   things (stiffness 380, damping 32).
6. `prefers-reduced-motion`: show end states, no loops, no parallax.
7. The festival street below is the only exception to rule 1.

## Festival street

The one place where something moves for the look of it, on the days the team planned a festival (and, below, where there are no shops to show)
(`ui/festival-scene.tsx`, `apps/mobile/src/screens/festival-scene.tsx`; how it is made: [festivals.md](festivals.md)).

- It is the customer's own street: the shops near them, their real names on black signboards, and a
  shutter with the word Closed on each shop that is shut on the festival's day. An owner sees their own shop.
- 3D clay pictures with rooftop water tanks, coconut palms and a painted kerb. Each theme has its own sky,
  time of day, decoration and pieces in the air (kites, gulal, snow, lamps, petals).
- One per screen. Words sit on the sky, black by day and white by night, at 4.5:1 or more on every theme (tested).
- Only transform and opacity move. It rests off the screen and behind another page, and is a still
  picture when the person asks for less motion.
- Consoles keep it to the one strip on the owner's counter; the team sees it as a preview.
- **Where there are no shops to show** the same street has one clay person on it (`ui/soon-street.tsx`,
  `apps/mobile/src/screens/street-person.tsx`, `features/street-people.ts`). Not open there yet: the shopkeeper
  waves beside the shutter that is going up. Open, and no shop reaches: a customer looks around with a
  magnifying glass while pins come up where shops will be. The rules above hold: one per screen, transform and
  opacity only, at rest off the screen, still when asked for less motion, hidden from screen readers.

## Live and sync language

- `Live` — green dot with a soundwave ring; data is current.
- `Syncing` — the ring turns; a change is on its way.
- `Offline, saved` — grey dot; changes are queued and will send when the internet is back.
- Every synced change flashes the changed value once (200ms counter-colour wash).

## Copy

Owner's words, active voice: "Accept order", "Mark sold out", "Send reminder". Indian formats:
₹1,24,560 (lakh grouping), 26 Nov 2026, 12:41 pm, +91 phone numbers. Errors say what happened
and what to do. Demo data is labelled once, plainly.

## 3D icons (customer app and landing page)

- Source: Microsoft Fluent Emoji, 3D style, MIT licence (https://github.com/microsoft/fluentui-emoji). Licence text ships with the icons.
- Used only in the customer app, on the festival street and, lightly, on the landing page (hero, "shops on your street", closing call). The business app, consoles and admin keep the line icons, because they are work tools.
- Sizes: 28 to 40 px in lists and tiles, 64 to 96 px for a screen's one hero moment, up to 150 px on the website. One hero icon per screen at most.
- Each icon is decoration: `alt=""`, never the only way to tell what something is; the words next to it carry the meaning.
- Not from IconScout: its free icons need on-screen credit to each artist and a signed-in download, and its licence is outside our MIT/Apache/BSD/ISC/OFL/CC0 list.
