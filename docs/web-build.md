# Building the web apps from the approved designs

The website, the customer web pages, the business console and the team console are built from the
design boards approved on the review canvas (https://claude.ai/artifact/HfjSthQTJSLH5XdEd8apDk).
This guide is the working agreement for everyone (people and agents) building them.

## Where things are

| What | Where |
|---|---|
| Design source for each board | `/home/claude/designs/frag/<board>.html` (HTML fragment; the canvas renders it with `app/vm.css`) |
| Render a board to compare | `python3 /home/claude/designs/preview.py --shots <board>` (headless Chrome) |
| Board → route map | `scripts/design/routes.py` (also lists phone-app-only boards and where their links go) |
| Converter (design → screen) | `scripts/design/convert.py`; it skips any screen whose first line is no longer the generated marker |
| Route checker | `python3 scripts/design/crawl.py --width 390 [routes]` and `--width 1366`; `--links` also opens every link |
| Screens | `screens/<area>/<board>.tsx`, one per board; routes in `app/**/page.tsx` import them |
| Screen kit | `ui/vm` (see below), styles in `app/vm.css` |
| Shells | `features/shell/site-chrome.tsx` (website header and footer), `features/shell/console-shell.tsx` (business and team consoles) |
| Demo data and live sync | `features/sync` (event log, seed shops, mutations, React hooks `useSnapshot`, `useWorld`, `useClient`, `useSyncEvents`, `Flash`) |

Areas and shells: `app/(site)` website, `app/(shop)` customer column, `app/(join)` shop registration,
`app/console/(main)` business console with side menu, `app/console/(bare)` sign-in and staff PIN,
`app/admin/(main)` team console, `app/admin/(bare)` team sign-in, `app/(bare)` full-screen pages.

## Rules

1. **The design is the spec.** Keep the markup, copy, sizes and colours of the board. Make it work;
   don't restyle it. Where a desktop board must also work on a phone (or the reverse), adapt layout
   only: stack columns, scale display type with `clamp()`, put wide tables in a horizontal scroller.
2. **Once you edit a screen, delete its first line** (the generated marker) so the converter never
   overwrites it.
3. **Server first.** Keep screen files as server components; put interactive parts in client
   components under `screens/<area>/parts/`. If a whole screen must be a client component, move its
   `title` string into the route's `page.tsx` (a value exported from a `"use client"` file is not a
   string on the server).
4. **Links already work.** The converter mapped every design link to its route. Links marked
   `transitionTypes={["nav-forward"]}` / `["nav-back"]` slide; keep them on new links you add.
5. **Demo mode.** Pages run on the demo data in `features/sync` (simulated payments, no real money,
   no real messages). Don't call `app/api` or the database from screens yet.
6. **Shared files belong to the lead.** Don't edit `ui/vm/*`, `app/vm.css`, `app/layout.tsx`,
   `features/shell/*` (except the site agent: `site-chrome.tsx`), `features/sync/*`,
   `scripts/design/*`, `app/api/*`, `prisma/*`, `lib/*`. Put area styles in
   `screens/<area>/<area>.css` imported from that area's layout. List any change you need in shared
   files in your report.
7. **No commits, no builds.** Don't run `git commit` or `next build`. Use the shared dev server at
   http://localhost:3100. If it doesn't answer (`curl -s localhost:3100`), and `pgrep -f "next dev"`
   finds nothing, start it: `nohup npx next dev -p 3100 > /tmp/next-dev.log 2>&1 &`.

## The screen kit (`@/ui/vm`)

- `Icon`, `Qr`: design icons and demo QR codes.
- `Inp`: text field in the designed box (`pre`, `post` adornments, `multiline`, `invalid`, all input props).
  Show errors with `invalid` plus `<p className="field-error" role="alert">`.
- `Switch`, `Tick`, `Otp`, `Seg`, `ChipFilter`: controlled or uncontrolled (`on`/`onChange`,
  `index`/`onChange`, `onComplete` for `Otp`).
- `Act`: an `<a>` that acts on the page (no navigation), for designed text links.
- `Sheet`: bottom sheet / dialog (spring, drag to close, Escape, focus trap). `SheetScreen`: a board
  that is a sheet over a dimmed screen.
- `toast(text, { tone, action })`: short confirmations ("Order accepted", with Undo).
- `Reveal`, `CountUp`: scroll-triggered arrival and counting numbers.
- `useShortcuts({ "a": fn, "g o": fn, "mod+k": fn })`: page shortcuts, ignored while typing.
- `PhoneScreen`, `ConsoleMain`, `SitePage`, `Screen`, `Responsive`, `CustomerTabs`: the wrappers the converter uses.

## Motion (from the design system: "everything that moves stands for something real")

- Tokens: 120 / 200 / 320 / 600 ms, ease `var(--ease)`, springs for physical things (sheets, switches, cards).
- One orchestrated moment per page at most (the home hero, an order arriving, a payment confirming).
  No fade-up on every section.
- Things that arrive slide in and push the list (framer-motion `AnimatePresence` + `layout`).
  Changed values flash green once (`Flash` or class `flash`). Numbers count, they don't fade.
- Scroll-scrubbed stories use sticky stages driven by `useScroll` / IntersectionObserver.
- Respect `prefers-reduced-motion` (framer-motion `useReducedMotion`; CSS already does).

## Keyboard and the phone keyboard

`KeyboardManager` (root layout) already: lifts docks, sheets and toasts above the phone keyboard
(`--kb`, `data-kb="open"`), scrolls the focused field into view, moves Enter to the next field and
presses the form's main button on the last one, and sets Enter labels ("Next"/"Done").
Your screens add:

- Validation on blur and on submit, focus the first invalid field, `aria-invalid`, inline error text.
- Escape closes sheets and menus; focus returns to what opened them (the kit does this).
- Lists in consoles: ArrowUp/ArrowDown move a highlighted row, Enter opens it, `/` focuses search.
- Page actions with single keys where the designs show a primary action (counter: `a` accept the
  newest order, `r` mark ready); show the key in the button's `title` ("Accept (A)").
- Any element you pin to the bottom yourself: `transform: translateY(calc(var(--kb) * -1))`.

## Done means

- `npx tsc --noEmit -p .` passes; `npx eslint <your files>` passes.
- `python3 scripts/design/crawl.py --width 390 <your routes>` and `--width 1366` report nothing.
- Every control on every board you own does what it says (or shows a clear demo message), every
  flow reaches its last screen and back, and the screen still looks like its board.
