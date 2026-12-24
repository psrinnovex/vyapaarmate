# App icon and festivals

The team console's page **Icon and festivals** (`/admin/festivals`, board A26) sets each app's icon and plans the festivals that change it. Admins and the Growth manager can change things there; whoever sees Settings can read it. Every change is in the audit log.

## What changes, and when

| Where | An uploaded picture | A festival's icon |
|---|---|---|
| Website header, sign-in pages, browser tab, inside both apps | At once (an open page or app asks again every 5 minutes) | On its days, in India time |
| Emails and the website's own home-screen icon | At once for new emails and new installs | Never: a copy added during a festival would keep that icon |
| Phone home screen | With the next app version (`apps/mobile/scripts/live-icon.mjs` puts it in the build) | On its days, after the person taps Use it |

Android and iOS take no home-screen icon from the internet: an app can only switch between icons it was built with. Apple also asks that the person starts each change and can undo it in the app, so:

- the app asks once per festival, on its first tab, and never changes the icon silently;
- Android closes an app whose icon changes while it is open, so there the change waits until the person leaves the app from the first tab or settings;
- after the festival Android goes back to the everyday icon the next time the app is used and left; an iPhone asks for a tap;
- settings (customer app) and More (Business app) have a row to go back at any time.

A phone that had version 1.0.10 or older may keep its old home-screen shortcut, which doesn't change icon. Adding the app to the home screen again fixes it.

## A festival

One festival is one entry in `vm.platform_setting`, row `festivals` (migration 0029): name, day, theme, an icon for each app, the days the icon and the customers' card show, a line for customers with the kind of shop its button opens, a line for businesses and how many days before the day they are told. `features/festivals.ts` decides what shows for the website, both apps and the server; it starts and ends by itself. When two overlap, the next one to come shows.

- **Customers** see their own street, dressed for the festival, above the shops near them: up to eight real shops with their names on the signs, the festival's kind of shop first. A shop that is closed that day has its shutter down. Each shop opens its page. The team's line is on the sky, and under the street a button to that kind of shop.
- **Owners** see their own shop on that street on their counter, with Get ready: open or closed that day, an offer with the festival's code, and a WhatsApp message to customers who agreed to offers. Each shows Done when it is (`features/festival-prep.ts` reads the shop's own holidays, offers and campaigns). Closing for the day brings the shutter down there and on every customer's street. They can hide it.
- No notification is sent to anyone.

**Plan all** plans every ready festival still to come. Festivals kept mostly in some states are planned one by one, because every customer would see them.

## The themes

`features/festival-icons.json` has 45 themes. Each is VyapaarMate's mark, an object and a tile colour (light for the customer app, dark for the Business app). `npm run brand:festivals` draws the website's files into `public/icons/festival`; the app build draws its own (`apps/mobile/plugins/with-app-icons.js`).

To add one: put its object in `assets/festival`, add an entry at the end of the JSON and one in `features/festival-scenes.json`, run `npm run brand:festivals` and `npm run brand:scenes`, and add its day to `READY_FESTIVALS`. Phones have its home-screen icon from the next app version.

**Never remove or rename a theme that has shipped.** A phone showing that icon would lose the app from its home screen with the update. A test in `features/festivals.test.ts` holds the list.

The objects are Microsoft Fluent Emoji, 3D style, under the MIT licence (the text is beside them). `colour_splash.png` and `rakhi.png` are put together from pieces of that set.

Before uploading a picture or adding a theme:

- use only art VyapaarMate owns or has a licence for;
- no national flag, Ashoka emblem, or name or picture of Gandhi, Nehru, Shivaji Maharaj or a serving President, Prime Minister or Governor (Emblems and Names (Prevention of Improper Use) Act, 1950);
- no political party's symbol, such as a lotus, a hand, an elephant or a broom. The kite (Sankranti), the sun (Chhath) and the bow and arrow (Dasara) are the festivals' own signs, and parties use them too: near an election, choose another theme for that festival;
- no picture of a deity or a holy text on an icon, because people press, delete and move icons.

## The street

`features/festival-street.ts` puts the shops on it and places the moving pieces; the website and the apps draw it (`ui/festival-scene.tsx`, `apps/mobile/src/screens/festival-scene.tsx`). `features/festival-scenes.json` gives each theme its light (day, dusk or night), sky, houses, what hangs across the street (marigolds, paper flags, lanterns or bulbs) and what is in the air.

The pictures are ours, drawn in 3D by `scripts/scenes/street.js` with three.js (MIT, used only to draw them) and saved in `public/festival`. The goods on the counters and some pieces are the same Fluent Emoji objects as the icons. The apps load the pictures from the website, so a redrawn street needs no new app version; a new theme does.

```bash
npm i --no-save three
npm run brand:scenes -- streets ugadi     # one street; without words after it, everything (about 15 minutes)
```

After adding or changing a theme, run `features/festival-street.test.ts`: it checks that every picture is there and that the words can be read on the sky, on a phone and on a desktop.

## The days

`READY_FESTIVALS` has 2027. The days come from the central government's list (DoPT, 16 July 2026), Andhra Pradesh's (G.O.Rt.No.2231, 30 November 2026) and Karnataka's list, and published calendars for the festivals that are on none of them. The lunar days were checked by calculation.

Check these before planning, and change the day on the page if needed:

- **Set by the moon:** Ramzan (10 March), Bakrid (17 May), Milad-un-Nabi (15 August). The day is announced a day or two before.
- **Calendars differ:** Mahavir Jayanti (19 April, some say 18), Vishu (15 April, some say 14).
- **States differ:** a state's own holiday list can have another day than the central one.

Each December, add the next year's days once the government lists are out, and take out the year that is over.

## Checks

```bash
node --import tsx --test features/festivals.test.ts features/festival-prep.test.ts features/festival-street.test.ts
node --import tsx --test server/admin/look.test.ts      # local Postgres
cd apps/mobile && npx jest src/sync/home-icon.test.ts src/sync/app-icons-plugin.test.ts
```
