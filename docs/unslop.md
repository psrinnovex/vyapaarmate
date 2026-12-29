# Unslop rules for VyapaarMate

VyapaarMate runs the [unslop](../.claude/skills/unslop/SKILL.md) skill by Damir Sokolovsky
([@heydamir](https://x.com/heydamir), CC BY 4.0) over every screen: the website, the shop pages, the
console, the admin, the join flow and both phone apps. The audit found light slop, so the skill runs in
polish mode. The Live Counter design system stays as it is (palette, Anek and Instrument type,
signboards, layouts). Only the leftover signs were fixed.

## Direction

- **Product.** Orders, UPI payments and WhatsApp updates for local shops in Andhra Pradesh, and the
  pages their customers order from.
- **Character.** Loud at the counter, exact with money, never fussy.
- **World.** A shop counter at rush hour: painted signboards, printed slips, the soundbox that says
  "received".
- **Moments.** The live order and payment, such as the soundbox ring and the slip that turns paid,
  and the shop's own food photos.
- **Signature.** The green live dot. It pulses only while something really is live.

The heavy Anek display (760, slightly stretched) is the signboard face, a real brand choice. It stays,
even though unslop asks for 400 to 500 headings on other products. Only display text uses it.

## Rules every screen follows

- **Copy.**
  - No exclamation marks and no greeting headlines. A title names the context, such as the shop,
    the place or the day.
  - No hype words.
  - A change says what it is compared with, for example "+12% vs last week".
  - One-sentence strings end without a period. This covers headings, labels, buttons, chips, hints
    under fields, captions, toasts and empty states. Text of two sentences or more keeps its periods,
    and so do articles (legal, about, technology).
  - No invented facts. Company facts come from `features/site/company.tsx` and the environment. A
    fact that is not set is left off public pages.
- **Icons.**
  - No emoji in the interface.
  - Line icons from the kit's Icon set, in the colour of the text beside them.
  - Clay objects appear only as illustrations, never inside text.
- **Type.**
  - Sentence case, no uppercase tracked labels and no italic.
  - Interface text uses weights 400 to 600. A weight of 700 renders as 600 in the phone kit.
  - No negative letter spacing under 20 px.
  - Figures are tabular, with ₹ and Indian digit grouping.
- **Spacing.**
  - Everything sits on the 4 px grid. Steps of 2 px are only for nudges inside small controls.
  - Equal things are equal.
  - Gaps inside a group are smaller than the gaps between groups.
- **Colour and details.**
  - No hue gradients, glows, coloured shadows or blobs. Borders are hairlines.
  - Nested radii follow inner = outer − padding, and are never below 4.
- **Motion.**
  - One ease-out curve and the 120 / 200 / 320 / 600 ms durations.
  - Springs are critically damped: they settle and never bounce.
  - Nothing loops unless it is live: the live dot, a new order waiting, a review in progress, a
    loading state.
  - One short entrance per screen.
  - The festival street is the one exception, for the days of a festival and where there are no shops to show
    ([design-system-v2.md](design-system-v2.md)).
