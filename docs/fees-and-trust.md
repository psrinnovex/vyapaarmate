# Fees, no-shows and cancellations

How VyapaarMate earns per order without ever chasing money, and how shops are protected from
customers who order, choose to pay at the counter and never come. Code: `features/billing/fees.ts`,
`features/billing/trust.ts`, `server/billing/fees.ts`, `server/trust.ts`, the order mutators in
`features/sync/model.ts`. Migration 0011.

## Who pays what

| | Customer | Business |
| --- | --- | --- |
| Order or booking made through VyapaarMate (link, QR, app) and completed | ₹5 handling fee, on their bill | ₹10 |
| Walk-in counter bill, or an order the shop types in itself | nothing | nothing |
| Cancelled, not collected, or refunded | nothing | nothing |

- The customer's ₹5 is a line of its own on the checkout, the bill, the receipt and the printed bill,
  outside the shop's GST ("for VyapaarMate, which runs this ordering"). The shop takes it with the
  order (UPI to the shop, or cash), so the customer makes one payment.
- "Completed" means handed over or served (DELIVERED), or paid. A refund gives the fees back.
- Amounts include GST. Change them in one place: `features/billing/fees.ts`.

## The prepaid balance: nothing to chase

Each business has a VyapaarMate balance. When an online order completes, ₹15 (the customer's ₹5
the shop collected and the shop's ₹10) comes out of it, once per order (a unique ledger entry), in
the same transaction that updates the balance. New businesses start with ₹150 free (ten orders).

- The balance, the online orders still open and whether online orders are paused ride on the shop
  row, so the owner sees them change live (Money, VyapaarMate balance, with every entry).
- **Online orders pause before the balance can go below zero**: when it can't cover the orders in
  progress plus one more. Customers see "isn't taking orders through VyapaarMate right now, call or
  visit"; the counter keeps billing. Owners get a push and WhatsApp at 10 orders left and when paused,
  and a banner on every console page.
- Top-ups, ₹100 minimum, on the website's Money page and in the Business app's Money tab:
  - **Online** (once our Cashfree account is live): the owner picks an amount and pays on Cashfree's
    page by UPI, card or net banking (`server/billing/topup.ts`, `vm.fee_topup`, ids `ft_…`). The
    webhook, or the next look at Cashfree, adds it to the balance, issues the GST invoice (series VMF;
    VMFT on the test gateway) and unpauses orders, all in one transaction. Nobody has to check a bank
    statement, and a repeated webhook adds nothing.
  - **By hand**: the owner pays our UPI ID (QR for the exact amount) or bank and sends the reference;
    the team checks the bank and records it (Plans and payments, Order fees), with the same result.
- The team can correct a balance with a reason (after a dispute, goodwill); every entry keeps who
  made it.

So the most VyapaarMate can ever be owed is the fees of orders already in progress: there is no
credit and no bill to chase.

## Paying at the counter, without no-shows

A pay-at-counter order means the shop makes food or packs groceries before any money arrives. It is
allowed only when:

1. The customer verified their phone (every online order already needs it).
2. Their record across every shop allows it (`judge` in `features/billing/trust.ts`): a missed
   order is a strike; two late cancels make one; three pay-at-counter orders the customer cancelled
   before the shop accepted them make one (database update 0013); one strike in 90 days is forgiven; with two or more
   they pay by UPI when ordering until three orders after the last strike were collected, or the 90
   days pass. The server decides this when the order is placed; the device can't fake it.
3. The shop's own rule allows it (Ordering rules, Pay at the counter): everyone, regulars only
   (paid here before), or nobody; and an amount above which orders are paid ahead.

Checkout shows only what is allowed, with the reason, and tells the customer up front that orders not
collected stop paying at the counter for a while.

### Not collected

- The shop can mark an unpaid online order **Not collected** 30 minutes after it was ready, or a
  booking **Didn't come** 15 minutes after its time; not earlier (the button says when).
- It closes the order, frees the time, takes no fees, and records a strike (never at clinics).
- The customer gets a message and sees it on the order page with **I collected it**. That opens a
  high-priority ticket for the team, stops the strike counting, and takes the fees (a shop that
  marks collected orders as not collected to avoid fees pays them anyway, and the team sees it).

### Cancelling

- Orders: free until the shop accepts. Once accepted, the shop is making it, so the customer can't
  cancel from the app, paid or not (owner's decision, Dec 2026); they call the shop, which can cancel with a
  reason. With "Accept orders by itself" on, orders are accepted the moment they are placed.
- Bookings: free until two hours before; an **unpaid** booking can still be cancelled after that
  (telling the salon is better than not coming), marked late (half a strike). Clinic appointments
  any time.
- When the shop cancels a paid order, the whole amount goes back, the ₹5 too, and the fees are given
  back: online (gateway) payments are refunded automatically; UPI paid straight to the shop is sent
  back by the owner from their UPI app ("Open UPI app to refund"), and the refund's reference is kept
  in Payments check so the customer can trace it.
- Shops cancel with a reason; cancelled orders never take fees.

## Clinics

- Patients pay the ₹5 handling fee on a booking, clinics ₹10 per completed consultation.
- A missed appointment frees the time and **never** counts against a patient, and a patient is never
  refused booking or paying at the clinic because of missed orders elsewhere.
- A clinic that loses time to no-shows can ask new patients to pay the consultation fee when booking
  (Regulars only) or set an amount above which bookings are paid ahead.
- Only bookings and payments are kept; no medical records.

## Loopholes closed

| Risk | What stops it |
| --- | --- |
| Customer orders, picks pay at counter, never comes | Verified phone, strikes across all shops, shop's rule and limit, easy cancel instead |
| Customer cancels after the shop started making it | No customer cancel once the shop accepts; they call the shop |
| Customer places and cancels pay-at-counter orders again and again | Every three such cancels are a strike, so repeat cancellers pay by UPI when ordering |
| Shop marks a collected order "not collected" to skip fees | Only after 30 minutes, customer is told and can say "I collected it", which takes the fees and opens a ticket; the team sees shops with many disputes |
| Shop never marks orders done to skip fees | Fees are also taken when an order is paid; unpaid ones left open keep counting as open orders against the balance |
| Shop enters online customers as counter bills | Customers who order online create app orders themselves; counter bills need the customer at the counter |
| Shop stops paying VyapaarMate | Prepaid balance; online orders pause before it goes below zero |
| A fee taken twice, or a refund not given back | One ledger entry per order and kind (unique index), all in one transaction; refunds add a reversal |
| Two jobs racing on one balance | The account row is locked for each change; the screen reads the account as it is now |
| Customer fakes being trusted | The server works it out from the verified phone; a device can't send it |
| Same UPI reference used twice for top-ups or plans | Rejected at recording |

## Before launch, with your CA and lawyer

- GST on the ₹5 handling fee (we supply it to the customer, the shop collects it for us) and on
  prepaid balances (we invoice at top-up). Confirm the invoicing and the place of supply.
- Whether collecting the customer's fee through the shop needs wording in the seller agreement (it
  is there) and the customer terms (it is there).
- 30 days' notice before changing fees (in the seller agreement).
- Consider waiving the ₹5 on very small orders (set `CUSTOMER_FEE_FROM`, for example ₹50).
