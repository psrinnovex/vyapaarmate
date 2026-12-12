# Reach: which customers find which shops

VyapaarMate is for the shops on a customer's own street. A customer finds only the shops that serve where they are.

## The rule

- Every business has a **pin** (where the shop is) and a **reach**: 3, 5, 10 or 15 km. New shops start at 10 km.
- **15 km is the most on the platform** (`MAX_REACH_KM` in `features/geo.ts`). Pickups and visits stay close, so orders get collected, no-shows stay rare and the ₹5 and ₹10 fees are earned.
- A customer sees a shop in Find a shop, Home and Search only when they are within that shop's reach.
- A shop without a pin is not shown to anyone in discovery.
- **Discovery is limited; relationships are not.** A shop's own link and QR open from anywhere. So do saved shops, past orders and tracking links. The shop brought that customer itself.

## Where the customer is

- The website asks the browser for the location (`features/sync/here.ts`). The phone app uses the phone's location (`apps/mobile/src/sync/here.ts`). Either way the customer can type or choose an area instead.
- The exact place stays on the device. The server only gets it rounded to about 1 km (`roundNear`): close enough to find shops within 15 km, too rough to find a home.
- The server answers with a 0.8 km margin (`ROUNDING_KM`), and the device decides with the exact place. Nobody misses a shop because of the rounding (tested in `features/geo.test.ts`).
- A GPS place older than 30 minutes is read again quietly when the browser already allows location.
- Typed areas come from `/api/v2/areas`: the areas of approved, pinned shops and the middle of their pins. No map service, no key and no cost. The phone app tries the phone's own geocoder first.

## Where the shop is

- Owners set the pin when they join (web `/join/shop`, phone B03). They either stand at the shop and tap "I'm at the shop now", or paste a Google Maps link or the numbers.
- Shop profile (web console Settings, phone B41) shows the pin and the reach. A banner on the console and the phone counter asks owners who have no pin.
- **The team checks the pin before approving.** `shop.review` refuses to approve without one. The approval screen and the team's shop page show the pin, link to the map and let the team set it.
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
