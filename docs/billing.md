# Plans, billing and payments

How VyapaarMate charges businesses for their plan, and how any shop takes online payments from customers through its own Cashfree account. Everything here runs today on a built-in test gateway that behaves like a real one: the same pages, webhooks, retries, refunds and invoices. Switching to Cashfree is a matter of settings (see [Switching to Cashfree](#switching-to-cashfree)).

The code:

| Where | What |
| --- | --- |
| `features/billing/plans.ts` | Plans, prices, GST, extras, Founding 100, limits per plan. Shared by the website, the apps and the server. |
| `features/billing/place.ts` | The GST state from a GSTIN or PIN code, and the launch region (Bengaluru, Andhra Pradesh). |
| `server/billing/service.ts` | Subscriptions: quotes, checkout, payments, renewals, reminders, plan changes, cancelling, invoices, Founding places. |
| `server/billing/gst.ts`, `links.ts`, `admin.ts` | GSTIN checks and the GST split, signed invoice links, the admin's billing view, refunds and credit notes. |
| `server/payments/provider.ts` | One interface for every gateway: `sandbox` (the test gateway) and `cashfree`. |
| `server/payments/events.ts` | Webhooks: checked, stored once, handled by a job. |
| `server/payments/orders.ts` | The auto-confirm lane: the shop's own Cashfree keys, customers paying an order online, refunds. |
| `server/secrets.ts` | Seals each shop's Cashfree App ID and secret key (AES-256-GCM with `VM_SECRETS_KEY`, bound to the shop). See docs/secrets.md. |
| `server/migrations/0007_billing.sql`, `0015_vm_shop_gateway_keys.sql` | The tables. |
| `server/billing/billing.test.ts` | End-to-end tests on the test gateway. |

## Plans

Prices are per shop, before 18% GST. A year costs 10 months.

| Plan | Month | Year | Main limits |
| --- | --- | --- | --- |
| Free | ₹0 | ₹0 | 100 orders a month (a soft limit), 50 items, owner plus 1 counter screen, no staff phones |
| Growth | ₹199 | ₹1,990 | 1,500 orders, 3 staff phones, offer codes, GST invoices |
| Pro | ₹499 | ₹4,990 | Unlimited orders, 10 staff phones, 3 counter screens, reminders to regulars, payments checked automatically |

Extras on Growth and Pro, a month: staff phone ₹29, counter screen ₹49, kitchen tablet ₹49, outlet ₹199.

The plan is enforced on the server (`shopLimits` in `features/sync/model.ts`, staff seats in `server/team.ts`): items past the cap, offer codes and reminders are refused with a reason; staff phones beyond the plan are not let in.

### Founding 100

100 places: 50 in Bengaluru, 50 in Andhra Pradesh (kept until an area there opens; the website shows only the places in regions with an open area), decided by the shop's address, PIN and GSTIN. A place is given the day a business registers in a launch region, if it has not paid for a plan and its owner's number holds no other place (job `billing.registered`, under a lock so two registrations can't take the last place; `billing.approved` still gives one to a business that registered before this). It gives Pro free for three calendar months from the day it registered, counted on India's calendar, with no card, and issues a ₹0 invoice for them (the Pro price for three months, then the same amount off as the Founding 100 offer). The one shop granted 180 days before this change was cut back to three months by a one-off data fix (`server/dev/founding-three-months.sql`). Reminders go 30, 15 and 3 days before it ends. A month paid for ahead that would start later (the free months were cut short after it was paid) starts when they end. A business sent back keeps its place while it fixes things. Afterwards the shop moves to Free unless it pays; Pro then costs ₹299 a month instead of ₹499 for the 12 months after the free period. The website's sign-up and home pages show the places left (`/api/v2/billing/founding`).

### How many businesses an owner may run

Each business has its own plan. One owner may run 1 business on Free, up to 3 on Growth and up to 10 on Pro, going by the best plan among their businesses (a Founding business counts as Pro); businesses waiting for approval or sent back count too. `LIMITS[plan].businesses` and `businessLimit` (features/sync/businesses.ts) hold the rule; the server checks it when a business is registered, under a lock on the account. When a plan ends, every business stays and no more can be added.

## The life of a subscription

Every shop has one row in `vm.subscription`: plan, cycle, status, the paid period, what happens next, and the AutoPay mandate.

| Status | Meaning |
| --- | --- |
| `trialing` | Founding 100 free period. Nothing is charged. |
| `active` | Paid until `period_end`. |
| `past_due` | The period ended without payment: 7 days of grace on the same plan, with reminders. |
| `free` | On Free. |

- **Buying.** The owner picks a plan and how to pay: UPI AutoPay (a mandate, approved once) or a one-time UPI payment. The server makes a quote, opens a `billing_order` (`bo_…`) and sends the owner to the gateway's page. The plan changes only when the gateway confirms the full amount.
- **Renewing.** With AutoPay, the charge for the next period is raised 3 days before the end (`AUTOPAY_LEAD_DAYS`), for the bank to take on the day the period ends (`payment_schedule_date`; never sooner than 2 days after it is raised). Cashfree sends the UPI pre-debit notice at least 24 hours before the debit, as RBI requires, and we tell the owner when it is raised. One charge at a time: a change of plan, a payment by hand or stopping AutoPay calls off a charge already raised, so a period is never paid twice. A declined charge is tried again, up to 3 tries a day or more apart, within the 7-day grace; until it is decided the shop keeps its plan. Without AutoPay, reminders go 7, 3 and 1 day before the end, and the owner pays from Plan and billing.
- **Grace.** `past_due` lasts 7 days. Paying in that time continues the plan; after it the shop moves to Free.
- **Moving up** starts now. Days already paid count as credit against the new price.
- **Moving down** (or to a shorter cycle) waits for the end of the paid period. It can be undone until then.
- **Cancelling** keeps the plan to the end of the paid period, then Free, with no refund for the days left. The AutoPay mandate is cancelled. Undo is one tap.
- **Paying ahead.** A Founding shop can pay for Pro before its free months end; the paid period starts when they end.

Time moves in `advance(shopId, now)`: period changes, reminders, AutoPay notices and charges, grace and the move to Free. It runs for all shops from the job scheduler (job `billing.tick`, at most once an hour: hourly with the worker or a frequent cron, daily with the cron in `vercel.json`), and for one shop whenever its owner opens Plan and billing. Once a day is enough: the AutoPay window is 3 days, retries are a day apart and grace is 7 days, while payments themselves are handled the moment their webhook arrives. Each reminder is sent once per period (`subscription.reminded`).

The shop's own row (`vm.shops`) gets `plan`, `addons`, `planEnds`, `planStatus` and `autoConfirm` through a system change (`syncShop`), so every screen updates live. The plan fields other than `plan` are hidden from customers.

## Invoices

Every payment gets a GST invoice; every refund a credit note.

- Numbers are gap-free per financial year: `VM/26-27/000001`, credit notes `CN/26-27/000001`. Test payments use their own series, `VMT/` and `CNT/`, so they never use up real numbers.
- CGST and SGST when the shop is in the company's state (`VM_COMPANY_STATE_CODE`, or the state in the company GSTIN), otherwise IGST. The buyer's GSTIN is checked, check digit included. SAC 998314.
- The owner opens them from Plan and billing. Links are signed and last a day (`server/billing/links.ts`); the page prints to A4.

## Gateways

`VM_PAYMENT_PROVIDER` picks one: `sandbox` (default) or `cashfree`. Both do the same things:

| Call | Used for |
| --- | --- |
| `checkout`, `status` | One-time payments (plans, and customer orders on the shop's own account) |
| `mandate`, `mandateStatus`, `charge`, `chargeStatus`, `cancelMandate` | UPI AutoPay |
| `refund`, `refundStatus` | Refunds (cancelled online orders, admin refunds) |
| `checkKeys` | Whether a shop's pasted keys work, and for which environment (test or production) |
| `verify`, `events` | Checking a webhook's signature and reading its events |

A payment is believed only from the gateway: a signed webhook, or the gateway's own status when the payer returns. A return link proves nothing. Each webhook event is stored once in `vm.webhook` (provider and event id), then handled by the job `payments.event`; handlers are idempotent, so a repeated or late event changes nothing. A payment for the wrong amount is not accepted.

### The test gateway

The test gateway (`server/payments/sandbox.ts`) has its own payment page, `/pay/<id>`, with three choices: pay, decline as a bank would, or close without paying. AutoPay can be set to decline later renewals, to test a failed charge. A shop's keys are accepted when the App ID starts with `TEST`. Results arrive as signed webhooks at `/api/v2/webhooks/sandbox`, a few seconds later, as with a real gateway.

No money moves. Invoices go in the `VMT/` series, and screens say "Payments are in test mode". It refuses to run on a production server unless `VM_ALLOW_TEST_PAYMENTS=true`, so a live site can't take test payments by accident.

### The auto-confirm lane: customers paying online, on every plan

Any shop can add its own Cashfree account (Settings, Getting paid). VyapaarMate holds no Cashfree account or key for the shops' money: the owner signs up with Cashfree (Cashfree does the KYC with the shop's PAN and bank account), makes production API keys in Cashfree's dashboard (Developers, API keys), whitelists the site's address (Developers, Whitelisting) and pastes the App ID and secret key. `connectKeys` asks Cashfree whether it accepts them (a lookup of an order that cannot exist: 404 means good keys, 401 means wrong ones), refuses test keys on the live site, then stores the App ID and the secret key sealed with `VM_SECRETS_KEY`. The secret is never sent back to any screen.

Then `autoConfirm` turns on and customers see "Pay online" while paying. Each order payment is created with the shop's keys, so the money settles to the shop. Its `notify_url` is `/api/v2/webhooks/cashfree/<shopId>`: that webhook is checked with the shop's own secret key and may only speak about that shop's own payments and refunds (another shop's key can't mark this shop's order paid). Our own webhook address never accepts a shop's payment. Shops don't set up webhooks in their dashboards, so a payment is also asked about once its link expires (`payments.checkOrder`), and refunds are followed by asking at growing gaps for about five days (`payments.refundCheck`).

A paid order shows Paid by itself (`payment.received`, method `ONLINE`). If the order is cancelled after it was paid, or paid twice, the money goes back through the shop's account (jobs `payments.refundOrder`, `payments.refund`). If Cashfree refuses the keys later (changed or deleted in its dashboard), the account shows Paused, online payments turn off and the owner is told to add current keys. A refund that can't go back automatically tells the owner to send it by UPI.

Without keys, customers pay the shop's UPI ID and the shop confirms, as before.

## Where it shows

| Screen | Website | Business app |
| --- | --- | --- |
| B07 Choose a plan (sign-up), with Founding places | `screens/join/parts/plan.tsx` | `register/plan.tsx` |
| B08 Pay (after sending the business for approval, or from settings) | `LivePayStep` | `LivePay` in `settings/plan-live.tsx` |
| B50 Plan and billing: renewal, AutoPay, invoices | `screens/console/parts/plan-live.tsx` | `settings/plan-live.tsx` |
| B60 Change plan, B61 Cancel | same | same |
| B44 Getting paid: the shop's own Cashfree keys | `screens/console/parts/gateway-card.tsx` | `settings/gateway-card.tsx` |
| C09 Customer pays online | `screens/shop/parts/checkout.tsx` | `(customer)/checkout/waiting.tsx` |
| A09 Admin billing: totals, payments, refunds, grants | `screens/admin/parts/billing-live.tsx` | |

The apps open the gateway's page in the phone's browser and come back through the app's own address (`com.pshrinnovex.vyapaarmate[.business]://payment`), then read the result from the server. On the demo site and in the demo apps, these screens keep their sample data and simulated payments.

## Settings

| Setting | What it does |
| --- | --- |
| `VM_PAYMENT_PROVIDER` | `sandbox` (default) or `cashfree`. |
| `VM_ALLOW_TEST_PAYMENTS` | `true` lets the test gateway run on a production build (a staging site, or a local production build). Never on the live site. |
| `VM_SANDBOX_SECRET` | Signs the test gateway's webhooks. Required when the test gateway runs on a production build; the same value goes to the web server and the worker. Development uses a fixed value. |
| `VM_SANDBOX_SETTLE_SECONDS` | How long the test gateway waits before confirming an AutoPay charge or a refund (default 5). |
| `VM_SANDBOX_DELIVERY` | `inline` delivers test webhooks in the same request (used by the tests). |
| `VM_SANDBOX_CHARGES` | `fail` makes every test AutoPay charge fail. |
| `VM_COMPANY_STATE_CODE` | The company's GST state code (`37` Andhra Pradesh, `29` Karnataka), for CGST and SGST or IGST. The state in the company's GSTIN (Settings, or `NEXT_PUBLIC_COMPANY_GSTIN`) comes first. |
| `NEXT_PUBLIC_APP_URL` (or `VM_APP_URL`) | The site's address, for return links and webhooks. |
| `CASHFREE_ENV` | `sandbox` (Cashfree's test environment) or `production`. |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` | The company's Cashfree keys, for plan payments and AutoPay only. Shops' customers never pay this account. Keys saved on the team console's Settings page win over these and switch Cashfree on by themselves (`server/payments/settings.ts`). |
| `VM_SECRETS_KEY` | 32 or more random characters, saved in Vercel as Sensitive. Seals each shop's Cashfree keys, the admin authenticator secret and phones' push tokens. Required on the live site; to change it, see docs/secrets.md. |
| `CASHFREE_API_VERSION` | The `x-api-version` header (default `2025-01-01`). |

## Changing prices

An Admin changes the monthly price of Growth and Pro on the team console, Settings, Plans and prices
(`server/admin/platform.ts`, `features/platform.ts`). A year stays ten months and Founding shops keep
their locked price. A lower price can start the same day; a higher one starts after the 30 days' notice
the seller agreement promises. Shops on a paid plan are told when the change is set and if it is called
off. A paid period keeps its price; each renewal is charged at the price on the day it starts.

## Trying it

On a local server with real data (`docs/backend-v2.md`, Run it locally):

1. Sign up a business on the website or in the business app and choose Growth. After sending it for approval, the pay step opens: pay on the test page. Plan and billing shows Growth, the renewal date and invoice `VMT/…/000001`.
2. In Plan and billing, cancel, then keep the plan. Change to Pro: the price takes off the days already paid.
3. Register a new shop in Bengaluru or Andhra Pradesh with a number that has no other business: it gets the Founding free period on Pro and its ₹0 invoice at once, before approval.
4. On any plan, Settings, Getting paid: add the test keys `TEST1234567890` and any secret of 8 or more characters. As a customer, order from that shop and pay online: the order shows Paid. Cancel it from the business side: the money goes back by itself and the payment shows Refunded.
5. In the admin's Billing tab: the payments, a refund with its credit note, and granting a plan by hand.

`node --import tsx --test server/billing/billing.test.ts` runs the same flows against local Postgres, including declined, short and repeated payments, forged webhooks, a missed renewal with grace, AutoPay success and failure, and a refund.

## Switching to Cashfree

One Cashfree account, PSHR INNOVEX PRIVATE LIMITED's, takes every payment to VyapaarMate: plans paid once, UPI AutoPay renewals and order fee top-ups. Shops' customers never pay it (each shop uses its own account). Cashfree charges nothing to open or keep the account; it takes a fee per payment.

1. **Open the account.** Sign up at cashfree.com as the company and finish KYC: the company's PAN, certificate of incorporation, GST certificate, a director's PAN and Aadhaar, and the current account's cancelled cheque. Payment Gateway is activated after KYC.
2. **Ask for Subscriptions.** UPI AutoPay (Cashfree Subscriptions) is switched on by Cashfree's team: ask your account manager or support to enable Subscriptions with UPI AutoPay on the account. Plans paid once and top-ups work without it; AutoPay waits for it.
3. **Whitelist the site.** Developers, Whitelisting: add `www.vyapaarmate.com` for Payment Gateway and for Subscriptions, or Cashfree's checkout refuses to open.
4. **Add the webhooks.** The address is on the team console, Settings (`https://www.vyapaarmate.com/api/v2/webhooks/cashfree`). Add it twice: Payment Gateway webhooks (payment success, failed, user dropped; refunds), and Subscriptions webhooks (subscription status changed, auth status, payment success, failed, cancelled, notification initiated). Choose the latest webhook version offered (2025-01-01 or newer).
5. **Try it on Cashfree's test environment first.** In Developers, API keys, make test keys. On a preview or staging site set `VM_PAYMENT_PROVIDER=cashfree`, `CASHFREE_ENV=sandbox`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and walk [Trying it](#trying-it) with Cashfree's test UPI IDs and cards: a plan paid once, a declined payment, an AutoPay mandate and one renewal charge, and a top-up.
6. **Go live.** On the team console, Settings: under Company details, Edit, add the GSTIN; under Online payments, Add keys, paste the production App ID and secret key with a code from your authenticator app. Nothing to redeploy: the server checks the keys with Cashfree first, refuses test keys on the live site, and every Admin gets an email. The page then says On, live payments, and Tax invoices, Ready. (The same can be set in Vercel instead: `VM_PAYMENT_PROVIDER=cashfree`, `CASHFREE_ENV=production`, the two keys and `NEXT_PUBLIC_COMPANY_GSTIN`.) Leave `VM_ALLOW_TEST_PAYMENTS` unset. Invoices from then on use the `VM/` and `VMF/` series.

What the code sends was checked against the request and response models of Cashfree's own SDK (`cashfree-pg`, generated from its API) in `server/payments/cashfree.test.ts`:

- The AutoPay mandate is `ON_DEMAND` with `plan_max_amount` (Cashfree never debits on its own schedule; we raise each renewal), UPI only, and its authorisation is the first period's payment (`authorization_amount`, not refunded).
- A renewal is `POST /pg/subscriptions/pay` with `payment_type: CHARGE` and `payment_schedule_date`; a raised charge is called off with `POST /pg/subscriptions/{id}/payments/{paymentId}/manage` (`CANCEL`).
- The first payment arrives as `SUBSCRIPTION_AUTH_STATUS` (or a `SUBSCRIPTION_PAYMENT_*` with `payment_type: AUTH`) and pays the plan order the subscription is named after; when no webhook came, the status check reads `authorisation_details` on the subscription.
- Plans paid once and top-ups are Payment Gateway orders (`POST /pg/orders`), with refunds on the shops' own accounts.
- Webhook signatures are base64 HMAC-SHA256 of the timestamp and the raw body with the secret key (the shop's own for its payments).

## Not done yet

- WhatsApp updates on Free: the plan says they come with Growth, but sending is not yet gated by plan.
- The company's GSTIN must be set before the first real invoice (team console, Settings, Company details). Until then the live site takes no payment to VyapaarMate, by design.
- No call has yet reached Cashfree itself from this code: step 5 of [Switching to Cashfree](#switching-to-cashfree) is that test.
