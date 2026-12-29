# Reach: which customers find which shops

VyapaarMate is for the shops on a customer's own street. A customer finds only the shops that serve where they are.

## The rule

- Every business has a **pin** (where the shop is) and a **reach**: 3, 5, 10 or 15 km. New shops start at 10 km.
- **15 km is the most on the platform** (`MAX_REACH_KM` in `features/geo.ts`). Pickups and visits stay close, so orders get collected, no-shows stay rare and the ₹5 and ₹10 fees are earned.
- A customer sees a shop in Find a shop, Home and Search only when they are within that shop's reach.
- A shop without a pin is not shown to anyone in discovery.
- **Discovery is limited; relationships are not.** A shop's own link and QR open from anywhere. So do saved shops, past orders and tracking links. The shop brought that customer itself.

## Open areas

VyapaarMate opens one area at a time, like HSR Layout in Bengaluru (`features/areas.ts`). Until the team changes it, **all of Bengaluru is open and nothing else**: 35 km around its middle, PIN codes starting 560 and 562.

- **An area is its own shape**, not a circle: its corners on the map (`shape`, 3 to 40 of them, `features/shape.ts`), so it stops at the streets it stops at. **The streets just around it count as in it** (`near`, 500 m unless the team chooses otherwise, 0 to 3 km): customers there find shops and shops there can join. Past that band nobody is in. All of Bengaluru, as it was opened, stays a circle until someone marks its edge.
- **Customers outside every open area** see "We will be here soon" with their area on the signboard and the shopkeeper waving, in place of the shop list (web `/shops`, app Home and Search). They can join the waiting list there or choose another area. It is strictly area by area: someone past the band around an open area sees this even when a shop inside it could reach them. The server lists no shops for them either (`directoryNear`, the live stream).
- **Customers inside an open area that no shop reaches yet** see "No shops near you yet" with someone looking around, and can choose another area. The app shows the same person before an area is chosen.
- **Shops outside** can't send a registration. After the pin step they see that we will be there soon and join the waiting list with what they typed already filled in. The server refuses them too (`shop.register`), and the team can't approve one (`shop.review`) without opening its area first.
- **Shops approved before this, outside the open areas,** keep their console, link, QR, saved customers and orders. Customers nearby don't find them, and the owner sees a notice saying so.
- A shop's own link and QR open from anywhere, and past orders and tracking stay.
- The map pin decides. PIN codes are used to sort the waiting list and to show the founding places left.
- The waiting list is pre-registration (`/pre-register`, and a form inside each app). It stays open after launch for every place that isn't open.
- **The team opens and closes areas** in Settings, Areas: search an area, and its edge comes from the map where the map has one. Drag its corners, tap to add one, tap a corner to take it away, or draw it from the start; then choose how much around it counts too and give its PIN codes. It works at once on the website and both apps, with no release. Pre-registrations shows how many people wait at each PIN code, with a link that opens the area.
- **To go from all of Bengaluru to area by area:** open the areas you start with, then close "All of Bengaluru". Nothing changes for anyone until that last step. A whole city can't be opened again as one; "Open all over India" ends the limit.
- The demo is never limited.
- Saved in `vm.platform_setting` under `cities` (migration 0030), the name open pages and installed apps read. With nothing saved, or the database out of reach, it is all of Bengaluru. Each area also keeps a middle and `km`, the circle that holds its shape and the band around it (`shaped`), for apps from before shapes; the server still answers those by the shape.

## Where the customer is

- The website asks the browser for the location (`features/sync/here.ts`). The phone app uses the phone's location (`apps/mobile/src/sync/here.ts`). Either way the customer can type or choose an area instead.
- Someone who searches or picks a kind of shop before choosing an area is told to choose it first, on the website and in the phone app. Their words stay, so the shops that match show once they have.
- The exact place stays on the device. The server only gets it rounded to about 1 km (`roundNear`): close enough to find shops within 15 km, too rough to find a home.
- The server answers with a 0.8 km margin (`ROUNDING_KM`), and the device decides with the exact place. Nobody misses a shop because of the rounding (tested in `features/geo.test.ts`).
- A GPS place older than 30 minutes is read again quietly when the browser already allows location.
- Typed areas come from `/api/v2/areas`: the areas of approved, pinned shops and the middle of their pins. No map service, no key and no cost. The phone app tries the phone's own geocoder first.

## Where the shop is

- Owners set the pin when they join (web `/join/shop`, phone B03). They either stand at the shop and tap "I'm at the shop now", or paste a Google Maps link or the numbers.
- **Set the pin on the map.** The same real map on the website, in sheets, and in both phone apps, which open `/map/pick` in the app (`features/map-bridge.ts`). The map moves under a fixed pin: drag it, tap a spot, or search a street or landmark. With no pin yet it opens at the address typed so far. The street under the pin shows below, to compare with the address, and a pin can't be taken zoomed out further than street level.
- **Map, search and costs.** OpenStreetMap through OpenFreeMap's vector tiles (no key, no cost, attribution in the map's corner), drawn by MapLibre (BSD-3, `ui/map`). Search and the street under the pin come from Photon through this server (`/api/v2/geo/search` and `/api/v2/geo/place`, `server/geo/places.ts`), kept a day by the server and the CDN. An area's edge comes from Nominatim, the same map data (`/api/v2/admin/area-edge`, the team only). To change provider, change `MAP_STYLE` in `ui/map/pin-map.tsx`, the Photon and Nominatim addresses in `server/geo/places.ts`, and the CSP in `next.config.mjs`.
- **Free and legal.** Nothing is paid: no key, no subscription, no per-view charge. OpenFreeMap asks for no sign-up and sets no limit; Photon's public service asks for fair use, so the server caches each search and lookup for a day, limits each visitor, and names itself in its requests. Nominatim's public service allows one question a second, which one person opening an area stays far below. The OpenStreetMap credit (ODbL) shows on every map when it opens and stays behind the map's "i" button. Maps shown in India must draw India's borders as the Survey of India does, and OpenStreetMap draws disputed borders its own way, so the map draws no borders at all and stays over India (`ui/map/borders.ts`).
- MapLibre's worker is served from `public/vendor`; after updating `maplibre-gl`, copy `node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` there again (a test checks it).
- Shop profile (web console Settings, phone B41) shows the pin and the reach. A banner on the console and the phone counter asks owners who have no pin.
- **The team checks the pin before approving.** `shop.review` refuses to approve without one. On the approval screen the pin row has "View on map" (the pin on the map, the street under it, and the address given), and each document row has "Open". The team's shop page shows the pin too and lets the team set it.
- **No moving into another area's customers.** Once approved, the owner can fine-tune the pin only within 3 km of the pin the team checked (`OWNER_MOVE_KM`). A new address goes through the team in Help, and only the team can clear a pin.
- Every pin change is an event (`shop.pinned`, "moved its pin 450 m"). The team's shop page shows "Moved 1.2 km since checked" until someone presses "The new pin is right".
- The checked pin (`geoAnchor`) is private. Customers only get the pin and the reach.

## How the server stays light

- `vm.row_shop_pin` (migration 0012) indexes approved shops' pins. A directory lookup is a box search around the place, then each shop's own reach.
- Answers are cached for 15 seconds per 1 km square. A whole neighbourhood opening the app costs a handful of queries.
- The live stream sends a shop's changes only to customers within its reach. A shop's pin and reach are cached for 10 minutes, and a change to them clears that.
- The areas list is one query every 5 minutes, whatever the traffic.

## Running it

- Shops that joined before this need a pin before customers find them again. Owners see the banner. The team can also set pins from the shop page, using the address and Google Maps.
- Apply database update 0012 with the other updates (`Apply database updates.cmd`). It only adds an index; without it everything still works, just slower.
- To change the platform limit, change `MAX_REACH_KM` and `REACH_CHOICES` in `features/geo.ts`, and the `max(15)` in `server/sync/args.ts`.
