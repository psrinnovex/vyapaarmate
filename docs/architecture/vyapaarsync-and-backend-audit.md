# VyapaarSync design and backend audit

| | |
|---|---|
| Date | 2026-11-26 |
| Code snapshot | commit `0da5473`. Of the files cited here, none had uncommitted edits. |
| Method | Static reading of the code only. `node_modules` is absent, so nothing was built, run or tested. Every finding cites the file and line it was read from. |
| Reviewer | `software-architect` agent (`.claude/agents/software-architect.md`) |
| Status | Proposal for review. None of it is implemented yet. |

**Severity**
- **Critical:** an outside party can read another person's data or move money.
- **High:** a money, legal or data-exposure problem that needs one precondition, such as a race, an insider role or a configuration value.
- **Medium:** debt in correctness, reliability or privacy.
- **Low:** hygiene.

> **Next.js 16 note.** `AGENTS.md` warns that this Next.js version differs from older ones and asks readers to check `node_modules/next/dist/docs/`. Those docs were not installed here. The route-handler options in the sketches (`runtime`, `dynamic`, `maxDuration`, `after()`) therefore follow conventions this repo already uses. Verify them against the installed docs before implementing.

## Summary

- **What already works.** Sessions are re-checked against the database on each request. The mobile app uses PKCE with rotating refresh tokens. Order status changes use compare-and-set. Webhooks are signature-checked. The Supabase Data API is locked down. Keep all of these.
- **Where the serious problems are:**
  - linking customers to accounts by an unverified phone (A1)
  - the cancel/refund path and the payout webhooks (A2, A4, A5)
  - business bank details sent to every staff role (A3)
  - web orders without idempotency (A6)
  - a flat 18% GST on every order, with invoice numbering that breaks GST rules (A7)
  - the live-sync, which drops and reorders updates and fights the serverless model (A10, A.2)
- **What VyapaarSync changes.** It replaces database triggers, `NOTIFY` and full-payload streaming with five pieces:
  - an event log written by the application in the same transaction as each change
  - per-business sequence numbers whose order equals commit order
  - short, resumable SSE streams that fit Vercel
  - idempotent commands
  - one client store shared by the web dashboard, the customer web pages and the Expo app.

## Contents

- [Part A: Backend audit](#part-a-backend-audit)
  - [A.1 Findings, most severe first](#a1-findings-most-severe-first)
  - [A.2 Current live-sync: lost, reordered and duplicated updates, and serverless breakage](#a2-current-live-sync-lost-reordered-and-duplicated-updates-and-serverless-breakage)
  - [A.3 Mobile app: routes used and authentication](#a3-mobile-app-routes-used-and-authentication)
  - [A.4 Design decisions I agree or disagree with](#a4-design-decisions-i-agree-or-disagree-with)
- [Part B: VyapaarSync design](#part-b-vyapaarsync-design)
  - [B.0 Guarantees and vocabulary](#b0-guarantees-and-vocabulary)
  - [B.1 Event log and outbox](#b1-event-log-and-outbox)
  - [B.2 Read path](#b2-read-path)
  - [B.3 Write path](#b3-write-path)
  - [B.4 Client](#b4-client)
  - [B.5 Failure modes and test plan](#b5-failure-modes-and-test-plan)
  - [B.6 What may be technically novel](#b6-what-may-be-technically-novel)
  - [B.7 Migration plan from the current live-sync](#b7-migration-plan-from-the-current-live-sync)
- [Appendix: dependencies, licences, open questions](#appendix-dependencies-licences-open-questions)

---

# Part A: Backend audit

## A.1 Findings, most severe first

Each finding uses the form `path:line — problem — concrete fix`.

### Critical

**A1. Taking over another customer's records through an unverified phone number**
`app/api/orders/route.ts:547-578`, `lib/user-portal.ts:67-77`, `lib/account-deletion-service.ts:89-95`, `services/whatsapp-commerce.ts:161-187`

- **Problem.** `Customer` rows are keyed by `(businessId, phone)`. Every web or mobile order upserts that row and overwrites `name` and `email` with the ordering account's values (`:569-578`). The customer portal, the data export and account deletion then find a person's rows by `Customer.email` (`lib/user-portal.ts:69`).
  - With `SMS_VERIFICATION_ENABLED` off, which is the value in `.env.example`, `User.phone` is never verified, yet order placement accepts it (`app/api/orders/route.ts:160-206`).
  - WhatsApp customers have phone-only rows with no account (`services/whatsapp-commerce.ts:165-186`).
  - Attack: register with a WhatsApp customer's number, verify your own email, and place one order at that business. The victim's row now carries the attacker's email. `/user/bookings`, `/api/user/data-export` and `/api/mobile/v1/customer/home` then return the victim's order history, delivery addresses and notes.
  - If the attacker then deletes their own account, `anonymizeCustomerIdentity` erases the victim's history.
- **Fix.**
  - Add `Customer.userId`, a foreign key to `User`, with `@@unique([businessId, userId])` (schema in B.1.1).
  - Logged-in orders upsert by `(businessId, userId)`.
  - Link to an existing phone-keyed row only when `user.phoneVerifiedAt` is set.
  - Never overwrite `Customer.email` on update.
  - The portal, export, deletion and the `u:` sync stream select by `userId` (and by verified phone), never by email.
  - Backfill `userId` only where the email *and* the phone match a verified user. Leave ambiguous rows unlinked.

### High

**A2. Cancelling while the customer pays marks the payment refunded without refunding it**
`services/business-wallet.ts:656-685, 743-781`. Callers:
- `app/api/orders/[publicToken]/payment/route.ts:47`, reachable anonymously with only the link
- `app/api/dashboard/orders/[orderId]/route.ts:80`
- `app/api/dashboard/appointments/route.ts:607`
- `app/api/orders/[publicToken]/cancel/route.ts:68`

- **Problem.** The function reads the payment *before* its transaction. From that read it chooses either "refund at Cashfree" (COMPLETED) or "terminate the checkout" (PENDING).
  - If the success webhook commits in between, the transaction sees COMPLETED. It writes REFUNDED, reverses the wallet credit and cancels the order, but no refund was ever requested at Cashfree. The termination call alone can take up to 15 s, so the window is real.
  - Result: the customer is charged and shown "refunded".
  - Separately, every branch sets `Order.status = CANCELLED` with no precondition (`:717-721, 730-734, 749-753, 768-772, 798-802`). An order marked DELIVERED a moment earlier can therefore be cancelled and refunded.
- **Fix.**
  - Inside the transaction, lock and re-read with `SELECT … FROM "Payment" WHERE id = $1 FOR UPDATE`.
  - If the payment is COMPLETED and this call created no provider refund, do not write REFUNDED. Set a `refundState = REQUESTED`, enqueue an outbox job `cashfree.refund` using the existing deterministic `cashfreeRefundIdForPayment`, and let that job write REFUNDED together with the provider refund ID (pattern in B.1.3).
  - Guard the order update with `status: { notIn: ["DELIVERED","CANCELLED"] }` and return 409 when no row changes.
  - Add the interleaving test described in B.5.2.

**A3. Payout bank details reach every staff role, including the mobile app**
`lib/live-data.ts:882-890` (inside `mapDashboardBusiness`), `:912-916`, `:1202-1209`; also `app/dashboard/layout.tsx:71`, `app/api/mobile/v1/business/home/route.ts:15-21`

- **Problem.** Every dashboard payload contains the full `payoutBankAccountNumber`, `payoutBankIfsc`, `payoutUpiId`, account-holder name, and the WhatsApp phone-number and WABA IDs. That includes the `orders` scope, which needs only `business:orders:read` and is therefore readable by `KITCHEN_STAFF` and `DELIVERY_STAFF` (`lib/rbac.ts:20-21`). The layout embeds the same object in the RSC payload of every dashboard page. The mobile business home sends it to staff phones and refreshes it on every SSE tick.
- **Fix.**
  - Split the record into two DTOs. `business` holds public settings. `businessPayout` is visible to `OWNER` only and is masked: `••••1234`, IFSC, method. Never send a full account number after it has been entered (projection in B.2.5).
  - Encrypt `payoutBankAccountNumber` at rest with the existing `lib/crypto.ts` AES-GCM helper, plus a key ID (see A18).

**A4. Payout webhooks can be accepted unsigned, and a forged "reversed" event pays a business twice**
`services/cashfree-payouts.ts:430-434`, `services/business-wallet.ts:1552-1556, 1108-1165`

- **Problem.** Unsigned payout webhooks are accepted when `CASHFREE_PAYOUTS_WEBHOOK_ALLOW_UNSIGNED` is true, or whenever `NODE_ENV !== "production"`. That includes any staging host running `next dev`, or a custom server without `NODE_ENV`.
  - A `TRANSFER_REVERSED` or `TRANSFER_FAILED` event for a PAID payout calls `reversePaidBusinessPayoutAfterProviderFailure`. That returns the wallet entries to `AVAILABLE`, and the next automatic payout pays them again.
  - Verification also accepts five signature schemes (`:404-422`), has no timestamp window, and keeps no record of processed event IDs.
- **Fix.**
  - Delete the flag. Whenever payout credentials are configured, require a signature plus a timestamp within ±300 s.
  - Accept exactly the scheme Cashfree documents for the configured API version.
  - Store processed events in `WebhookEvent` (B.1.1).
  - Before reversing a PAID payout, confirm with `GET /transfers/{id}` at Cashfree.

**A5. Demo payments can trigger real payouts**
`lib/demo-mode.ts:15-19`, `app/api/demo/payments/route.ts:91-108`, `services/business-wallet.ts:233-275, 1214-1224`, `services/cashfree-payouts.ts:75`

- **Problem.**
  - `isDemoMode()` refuses only when `CASHFREE_ENV=production`. Payouts read a separate `CASHFREE_PAYOUTS_ENV`.
  - In DEMO_MODE the simulated success runs through the real handler and credits a wallet entry, with `cashfreePaymentId = demo_pay_…`. The settlement release and automatic payout jobs then pay that entry out.
  - If a demo deployment ever holds live payout credentials, simulated orders become real bank transfers.
  - This matters now, because the MVP is being run as a demo environment with simulated payments.
- **Fix.**
  - `isDemoMode()` must return false, and boot must fail, when `CASHFREE_PAYOUTS_ENV=production` or any payout credential is set.
  - Payout selection must skip entries whose payment has `dataOrigin != LIVE` or a `demo_` payment ID.
  - Add an assertion test for both.

**A6. Web orders are not idempotent: a double tap or retry creates duplicate orders**
`app/api/orders/route.ts:220-297` (idempotency exists only inside `if (await isMobileBearerRequest())`)

- **Problem.** A retry, double tap or proxy re-send of a web checkout creates a second order. Each duplicate also adds a second payment row, a second coupon redemption (`:582-598`), and doubles `Customer.totalOrders` and `totalSpent` (`:575-577`). It also sends duplicate WhatsApp messages.
- **Fix.** Require `Idempotency-Key` for every client. The web client generates one per checkout attempt. Generalise `mobileRequestKeyHash` into the `IdempotencyRecord` mechanism in B.3.1.

**A7. A flat 18% GST is added to every order whether or not the business is registered, and invoice numbers break GST rules**
`lib/billing.ts:83-87`, `lib/coupons.ts:66-89`, `app/api/orders/route.ts:518`, `prisma/schema.prisma:324-435` (Business has no GSTIN or registration flag), `:620-621`

- **Problem.**
  - Every order adds `ORDER_GST_RATE_BPS`, which defaults to 1800 (18%), on top of the price.
  - A business that is not GST-registered must not collect tax (CGST Act, section 32). Restaurant services are generally taxed at 5%, not 18%. For the target segment of tiffin centres, customers are overcharged by 18% and the merchant takes on legal exposure.
  - Invoice numbers such as `INV-ABC123-VM-20261126-9F2A1C` run to about 29 random characters. CGST Rule 46(b) requires a consecutive serial of at most 16 characters, unique per financial year.
- **Fix.**
  - Add `Business.gstRegistered`, `gstin`, a default `gstRateBps`, and a per-item `MenuItem.gstRateBps`. GST is 0 for unregistered businesses, which issue a "Bill of supply".
  - Compute per line in paise (see A20).
  - Allocate invoice numbers from a per-business, per-financial-year counter row (`UPDATE … RETURNING`, the same technique as B.1.2), for example `VM/25-26/000123`.
  - Have a chartered accountant confirm the rates and formats.

**A8. Kitchen and delivery staff can issue refunds**
`lib/rbac.ts:20-21`, `app/api/dashboard/orders/[orderId]/route.ts:25, 78-91`, `app/api/dashboard/appointments/route.ts:238-264, 605-617`

- **Problem.** Cancelling an order or appointment needs only `business:orders:update`, which `KITCHEN_STAFF` and `DELIVERY_STAFF` hold. On a paid online order, cancelling triggers a Cashfree refund and a wallet reversal.
- **Fix.**
  - Add `business:payments:refund` for `OWNER` and `MANAGER`.
  - When the payment is COMPLETED, cancelling requires it.
  - Staff without it can only "request cancellation". That becomes an event the owner approves.

**A9. A super-admin can hard-delete a live business, cascading away financial and audit records**
`app/api/admin/businesses/[businessId]/route.ts:448-499` (`business.delete` at `:484`); cascades at `prisma/schema.prisma:608, 781, 999, 1027, 1146, 1195`

- **Problem.** One request deletes the business, and the cascades remove its orders, payments, wallet entries, payouts, platform subscription invoices, KYC documents and `AuditLog` rows. The retention and legal-hold workflow in `lib/account-deletion-service.ts:700-718` is bypassed. GST records must be kept for years after filing.
- **Fix.**
  - Allow hard delete only for `dataOrigin != LIVE`. Live businesses go through the deletion and retention workflow.
  - Change `onDelete: Cascade` to `Restrict` on `Order`, `Payment`, `BusinessWalletEntry`, `BusinessPayout`, `Subscription` and `AuditLog`. Keep `SetNull` where a tombstone is enough.

### Medium

**A10. The live-sync loses and reorders updates**
`lib/live-data.ts:1954-1966, 1980`, `hooks/use-live-sync.ts:121-136, 168, 233`

- **Problem.**
  - A change that arrives while a payload query is running is dropped (`isSending`). It shows up only at the next interval: 12 s on the orders scope, 120 s elsewhere.
  - Frames carry no `id:`, so after any disconnect the client reconnects with `skipInitial=1` and receives nothing for the gap.
  - A slow fallback fetch can overwrite a newer pushed snapshot.
  - Full analysis in A.2.
- **Fix.** VyapaarSync (Part B). Before that lands, a stop-gap is to re-queue instead of returning when `isSending`, and drop `skipInitial` on reconnect.

**A11. The LISTEN connection uses TLS without certificate verification**
`lib/postgres-live-events.ts:66-84`

- **Problem.** `rejectUnauthorized` defaults to `false`. Anyone with a network position can intercept the database session, including its credentials and change data.
- **Fix.** Default to verifying, with the Supabase CA in `ssl.ca`. B.2.3 reuses this connection pattern.

**A12. The change-notification trigger leaks personal data, serialises large blobs, and is fragile on serverless**
`prisma/migrations/20260624220000_add_realtime_notifications/migration.sql:20, 76-80, 113-139`, `lib/postgres-live-events.ts:42-56, 138-146`

- **Problem.**
  - The `NOTIFY` payload carries customer email and phone on a channel that any database session can `LISTEN` to.
  - `to_jsonb(NEW)` serialises whole rows, including KYC and image `bytea` columns of up to 5 MB, on every write. The trigger also fires on `AuditLog` and `User`.
  - Each serverless instance opens its own session-mode connection. A frozen listener stops consuming the notification queue. Once that queue is full, `NOTIFY` fails and every write to the roughly 25 triggered tables fails at commit.
- **Fix.** Drop the triggers in migration step 7 (B.7). VyapaarSync writes events from application code, and `NOTIFY` becomes an optional wake-up hint with no personal data.

**A13. Appointment transitions have no compare-and-set, and the two no-show paths disagree on refunds**
`app/api/dashboard/appointments/route.ts:605-647` and `app/api/dashboard/orders/[orderId]/route.ts:99-125`

- **Problem.**
  - Two devices can both pass validation from the same read. One completes the booking, so the order goes to DELIVERED. The other cancels it, so the payment is refunded.
  - A no-show recorded through the appointments route refunds the payment. A no-show recorded through the orders route does not.
- **Fix.**
  - One domain function `transitionBooking()` with `updateMany({ where: { id, status: read.status } })`, used by both routes.
  - An explicit business setting `noShowRefundPolicy`.

**A14. "Mark cash collected" races with cancellation**
`app/api/dashboard/payments/[paymentId]/route.ts:37-53`

- **Problem.** The cancelled check and the update are separate statements with no precondition. The result can be a cancelled order with a COMPLETED payment.
- **Fix.** `updateMany({ where: { id, status: "PENDING", order: { status: { not: "CANCELLED" } } } })` inside one transaction. Return 409 when no row changes.

**A15. Webhook replay and duplicates**
`services/cashfree.ts:406-419`, `services/whatsapp-commerce.ts:993-1047`, `app/api/webhooks/whatsapp/route.ts:51-63`

- **Problem.**
  - Cashfree payment webhooks have no timestamp window, so a captured signed body can be replayed forever. Status compare-and-set limits the damage.
  - Inbound WhatsApp messages are not deduplicated by message ID, so Meta's retries add the same cart item twice or create duplicate native orders.
  - WhatsApp status updates overwrite unconditionally, so a late `SENT` regresses a `DELIVERED`.
- **Fix.**
  - Accept timestamps within ±300 s.
  - Insert into `WebhookEvent` first: unique on `(provider, eventKey)`, where the key is `wamid` or the payment ID plus event type.
  - Rank statuses (QUEUED < SENT < DELIVERED, with FAILED terminal) and only move forward.

**A16. Public order-link endpoints**
`app/api/orders/[publicToken]/route.ts:148-176`, `lib/order-receipt.ts:201-205`, `app/api/orders/[publicToken]/payment/route.ts:21-47`

- **Problem.**
  - Every unauthenticated GET, and every SSE tick, calls Cashfree's order-status API with no rate limit. One link holder can exhaust the merchant's API quota.
  - The anonymous receipt returns the customer's email and delivery address.
  - The token never expires.
  - Anyone holding the link can `DELETE …/payment`, which cancels the whole order even when it is ACCEPTED or PREPARING.
- **Fix.**
  - Rate-limit per token and IP. Call Cashfree only if the payment is PENDING and the last check was more than 30 s ago (`Payment.lastProviderCheckAt`), and rely on webhooks.
  - Mask personal data for anonymous viewers.
  - Add `publicTokenExpiresAt`, 30 days after completion.
  - Require the customer session for cancelling, as `cancel/route.ts` already does, and only while the order is NEW.

**A17. Consent cannot be proven, and it is silently rewritten**
`prisma/schema.prisma:578-579`, `app/api/orders/route.ts:562-563, 573-574`, `services/whatsapp-commerce.ts:178, 184`

- **Problem.**
  - Consent is two booleans with no time, notice version, purpose or channel.
  - Every order overwrites them: an unticked box withdraws consent, and a ticked box re-grants it. Any inbound WhatsApp message sets `whatsappOptIn = true`.
  - The DPDP Act requires a data fiduciary to be able to prove consent.
- **Fix.**
  - An append-only `ConsentEvent` table (B.1.1). Current flags are derived from the latest event per purpose.
  - Checkout never downgrades or upgrades consent implicitly; changes are explicit.
  - An inbound message grants only service messaging within Meta's window, never marketing.

**A18. No retention schedule; bank details and KYC documents unencrypted; personal data in audit metadata**

- **Problem.**
  - Nothing purges `AuditLog` (which stores login IPs, `app/api/auth/login/route.ts:58`), `WhatsappMessage` phones, support messages, revoked `MobileSession` and refresh-token rows, or used reset and verification tokens.
  - Bank account numbers are stored in plain text (`prisma/schema.prisma:385`; written at `app/api/dashboard/settings/route.ts:117` and `app/api/dashboard/setup/route.ts:126`).
  - KYC identity documents are stored as unencrypted `bytea` (`prisma/schema.prisma:491`).
  - Erasure redacts audit rows only where `userId` is the subject (`lib/account-deletion-service.ts:73-78`). Rows written with `userId: null` keep names and phones in their metadata, for example `app/api/dashboard/customers/[customerId]/route.ts:62-66`.
- **Fix.**
  - A retention table per data class, with a daily purge job. The DPDP Rules 2025 require security logs to be kept for at least one year, and their core obligations start 18 months after notification (about May 2027). Confirm periods with counsel.
  - Encrypt bank and KYC fields, or move KYC to a private object-storage bucket with signed URLs.
  - Put only IDs in audit metadata, and redact by `entityId` as well as `userId`.

**A19. Logout does not revoke the 7-day web session**
`app/api/auth/logout/route.ts:4-14`, `lib/session.ts:34`

- **Problem.** Logout only clears the cookie. A copied token stays valid until it expires. Password change and reset do revoke, correctly.
- **Fix.** Increment `User.sessionVersion` on logout, or keep a per-session row with a JTI so logout does not sign out every device. Shorten the session to 24 hours with sliding renewal.

**A20. Money is handled as JavaScript floats**
`lib/billing.ts:62-64`, `app/api/orders/route.ts:434-441, 484`, `lib/coupons.ts:80-88`

- **Problem.**
  - `money()` computes `Math.round(x*100)/100`, which mis-rounds values ending in 5 at the third decimal: 18.405 becomes 18.40 instead of 18.41.
  - It also clamps negatives to 0, which hides refund and adjustment arithmetic.
  - Line totals and subtotals are float sums. The wallet code already uses paise (`services/business-wallet.ts:122-128`).
- **Fix.** Use integer paise end to end. Convert `Prisma.Decimal` with `.mul(100).toNumber()`, round half-up per line, and keep `Decimal(10,2)` in the database. DTOs carry `*Paise` integers (B.2.6). Add rounding tests.

**A21. Reports use the server's midnight (UTC), so the Indian business day is wrong, and revenue is attributed to the order date**
`lib/live-data.ts:378-401`, `:1082`, `:1544-1547`

- **Problem.** "Today" and "this month" begin at server-local midnight. On Vercel that is UTC, so the business day starts at 05:30 IST. "Revenue today" sums payments by `createdAt` (the order time), not `paidAt`.
- **Fix.** Compute boundaries in the business timezone (`appointmentTimezone`, default `Asia/Kolkata`) and aggregate by `paidAt`.

**A22. Audit writes sit outside the transaction they describe**
`lib/audit.ts:4-21`; for example `app/api/dashboard/payments/[paymentId]/route.ts:55-63`

- **Problem.**
  - The money trail can diverge from the money state.
  - If the audit insert fails after the mutation commits, the route returns 500. The client retries, and with A6 the retry can duplicate.
- **Fix.** `recordChanges(tx, { audit })` writes the audit row in the same transaction (B.1.3).

**A23. Personal data reaches logs through error messages**
`lib/security/safe-logger.ts:13-17`; raw `console.error(…, error)` in 10 routes, for example `app/api/orders/[publicToken]/cashfree-checkout/route.ts:105`, `app/api/auth/register/route.ts:169`, `app/api/dashboard/orders/[orderId]/route.ts:192`

- **Problem.** `safeLog` keeps `error.message` as is. Prisma validation errors and provider errors embed query arguments and request bodies, including emails, phones and addresses.
- **Fix.**
  - Log the error name, the Prisma `code`, and a hash of the message.
  - Pass any message text through a regex scrubber for emails, phones, UPI IDs and PANs.
  - Ban raw `console.*` in `app/api/**` with a lint rule.

**A24. Gaps in rate limiting**
`app/api/auth/login/route.ts:13, 22-24`, `lib/rate-limit.ts:16, 82-99`, `app/api/webhooks/whatsapp/route.ts:29-33`

- **Problem.**
  - Login is limited per IP only, so credential stuffing spread across IPs gets through.
  - An unknown email skips bcrypt, so response timing reveals which accounts exist.
  - When Upstash is down, everything fails closed, including signed WhatsApp webhooks (messages are lost after Meta stops retrying) and order placement.
  - Without Upstash, the limiter is an in-memory `Map` per serverless instance that never evicts.
- **Fix.**
  - Add per-account and per-IP buckets, and compare against a dummy bcrypt hash for unknown emails.
  - For webhooks, verify the signature first, then rate-limit failing open.
  - Make Upstash mandatory in the production environment check.

**A25. Critical jobs are not scheduled anywhere in the repo**
`vercel.json:3-8`

- **Problem.** Only `intelligence-refresh` is scheduled. Account deletions (a DPDP duty), payment reconciliation, settlement release, payouts and reminders rely on external schedulers the README mentions but that are not in source control.
- **Fix.** Add the schedules to `vercel.json`, or document the external scheduler. Record each run in a `JobRun` table and alert when a job is overdue.

**A26. Unbounded queries and missing indexes**

- **Problem.**
  - `lib/user-portal.ts:69-73` runs case-insensitive email `ILIKE` and phone-only predicates across every business. The only indexes lead with `businessId`, so these are sequential scans on every customer portal load and every `/api/user/live` ping. The account-deletion matching has the same issue.
  - `lib/live-data.ts:1561-1567` and `:1104-1121` compute top items over the whole order history (the latter joins on item name) on every live refresh.
  - `lib/live-data.ts:1723-1731` runs an unbounded `subscription.findMany` for every admin refresh.
  - `app/api/mobile/v1/businesses/route.ts:30-41` loads every available menu item of every listed business just to classify the business.
- **Fix.**
  - `Customer.userId` with an index (A1). Until then, store `email` lowercased and query with plain `equals`, plus an index on `("phone")`.
  - Materialise top items per day.
  - Bound the admin queries.
  - Precompute `Business.mobileEligible` when the catalogue changes.

### Low

**A27. Input validation gaps**
`lib/validations.ts:230-237` (order `items` has no maximum and no de-duplication, and `menuItemId` has no length limit); `:426` (price up to 999,999 × 99 units can overflow `Decimal(10,2)`); `await request.json()` with no try/catch at `app/api/dashboard/appointments/route.ts:259`, `app/api/auth/reset-password/route.ts:18`, `app/api/auth/change-password/route.ts:23`, which returns 500 instead of 400

- **Fix.**
  - `.max(50)` on items, merge duplicate IDs, and cap the subtotal.
  - Use `parseJsonRequest` everywhere.

**A28. Smaller payment hygiene issues**

- **Problem.**
  - `services/cashfree.ts:252` sends a random `x-idempotency-key` on each call, so a retry is not recognised as the same request.
  - `app/api/dashboard/orders/[orderId]/route.ts:86-88` returns provider error text to the browser.
  - A collision on the random order number (`app/api/orders/route.ts:38-41`) surfaces as an unhandled `P2002` instead of being retried.
- **Fix.**
  - Derive the idempotency key from the payment ID plus the attempt number.
  - Map provider errors to codes.
  - Retry once on a `P2002` against `orderNumber`.

**A29. Production CSP allows inline scripts**
`next.config.mjs:6` (`'unsafe-inline'`)

- **Fix.** Move to nonce-based scripts once third-party tags are reviewed.

## A.2 Current live-sync: lost, reordered and duplicated updates, and serverless breakage

How it works today:
1. A Postgres trigger on about 25 tables sends `NOTIFY` with row metadata.
2. `lib/postgres-live-events.ts` holds one `LISTEN` connection per server instance.
3. Each SSE stream re-runs a full view-model query for its scope whenever a matching notification arrives, and on an interval.
4. The client replaces its whole state with each payload.

| # | Where | What goes wrong | Effect |
|---|---|---|---|
| L1 | `lib/live-data.ts:1954-1966` | A debounced change arriving while `getPayload()` runs returns early on `isSending` and is never re-queued. | **Lost** until the next interval: 12 s for orders, 30 s for public orders, 120 s elsewhere. |
| L2 | `lib/live-data.ts:1949-1952, 1980`; `hooks/use-live-sync.ts:136, 233` | No `id:` field and no heartbeat. Browser reconnects reuse the URL containing `skipInitial=1`. | **Lost** for the whole disconnect gap. The dashboard recovers only through the 60 s fallback (`:168`). `useStreamRefresh` and `useRouteRefreshOnStream` (user portal, admin, businesses page) have no fallback at all. |
| L3 | `hooks/use-live-sync.ts:121-127, 143-149` | Fallback fetches and stream payloads both call `setData(snapshot)` with no ordering (no sequence or `syncedAt` comparison). | **Reordered**: an older fetch resolving later rolls the UI back. Both also overwrite the optimistic edits made with `setData` (`components/dashboard/dashboard-pages.tsx:484, 514`). |
| L4 | `lib/postgres-live-events.ts:46-56, 122-160` | With only the pooler URL, `LISTEN` is silently disabled. After an error the listener reconnects after 2.5 s. `NOTIFY` is not durable and nothing catches up. | **Lost** notifications. The system silently degrades to polling. |
| L5 | `lib/live-data.ts:1985-1989, 1394-1655, 1203` | Every change re-runs the full scope query for *every* open connection of the business, plus a 12 s poll per orders connection. The orders scope is capped at the 80 newest rows. | Database load grows with open tabs × changes. Older scheduled or active orders **vanish** from the list. |
| L6 | `app/api/dashboard/live/route.ts:96-110` (same in admin, user and order routes) | Streams never end on their own and send no heartbeats. On Vercel each open tab occupies a function until its maximum duration, then the platform kills it (leading to L2). Each instance also opens a session-mode `LISTEN` connection. | Connections exhausted. A stalled listener can fill the `NOTIFY` queue, after which writes to triggered tables fail at commit. |
| L7 | `hooks/use-live-sync.ts:197-209`; `components/dashboard/appointments-page.tsx` | A second orders SSE per tab when the user is not on the orders page, plus a 30 s poll on the appointments page. | **Duplicate** load and duplicate alerts. Duplicates are harmless to state (full snapshots) but wasteful. |
| L8 | `app/api/dashboard/live/route.ts:77-82`, `app/api/user/live/route.ts:57-62`; `apps/mobile/src/app/business/(tabs)/orders.tsx:20` | Mobile streams are refused with 409 ("use bounded polling"), but the app sets no `refetchInterval`. | **The mobile app is not live.** Kitchen staff see new orders only on focus or pull-to-refresh. |
| L9 | `lib/live-data.ts:1922-1924, 1723-1731` | The admin stream matches every business table, including `AuditLog`. | Any login or order anywhere rebuilds the full admin payload (with an unbounded query) for every connected admin. |
| L10 | `app/api/user/live/route.ts:31-34`; `hooks/use-live-sync.ts:254-263` | The customer "businesses" scope pings every connected customer on any catalogue change across the platform. Each ping runs `router.refresh()`. | A full server render per customer per change. |
| L11 | `prisma/migrations/20260624220000_add_realtime_notifications/migration.sql:76-80` | Notification payloads carry customer email and phone. | Personal data on a broadcast channel (A12). |
| L12 | `lib/live-data.ts:362-376` | Payloads carry server-formatted relative times such as "2 min ago". | Wrong as soon as they are cached. VyapaarSync sends ISO timestamps and formats on the client. |

## A.3 Mobile app: routes used and authentication

**Authentication** (`lib/mobile-auth.ts`, `apps/mobile/src/auth/*`). This is the strongest part of the backend.

- The app opens `GET /api/mobile/v1/auth/authorize` in the system browser. That route uses the web cookie session and issues a PKCE S256 code, redirecting to the app scheme.
- `POST /api/mobile/v1/auth/token` exchanges the code, or a refresh token, for:
  - an HS256 access JWT: `typ at+jwt`, audience `vyapaarmate-native-api`, 10-minute lifetime, with `sid` checked against `MobileSession` on every request
  - an opaque rotating refresh token, with reuse detection, a 30-second retry grace, a 30-day idle limit and a 90-day absolute limit.
- The refresh token lives in SecureStore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). The access token is kept in memory.
- Requests use `credentials: "omit"`. The server rejects any request that carries both a cookie and a bearer token.
- On a 401 the client refreshes once and retries with the same `Idempotency-Key`.
- Password change, password reset and business deletion revoke all mobile sessions.

| Area | Routes the app calls | Notes |
|---|---|---|
| Auth | `GET /api/mobile/v1/auth/authorize`, `POST /api/mobile/v1/auth/token`, `GET /api/mobile/v1/auth/me`, `POST /api/mobile/v1/auth/revoke`, `POST /api/mobile/v1/auth/revoke-all` (requires current password) | As above. |
| Business | `GET /api/mobile/v1/business/home`, `GET /api/dashboard/live?scope=orders`, `PATCH /api/dashboard/orders/:id`, `GET` and `PATCH /api/dashboard/appointments` | Bearer token through `requireBusinessSession`. The payloads carry bank details (A3). No polling (L8). |
| Customer | `GET /api/mobile/v1/customer/home`, `GET /api/mobile/v1/businesses?q=`, `GET /api/mobile/v1/businesses/:slug`, `POST /api/orders` (requires `Idempotency-Key`; the key stays stable until success or the cart changes), `POST /api/appointments/availability` | Only cash or pay-at-business orders are accepted from the app. |
| Account and DPDP | `GET /api/user/data-export`, `GET` and `POST /api/dashboard/account/deletion-request`, `DELETE /api/user/delete`, `DELETE /api/account/delete`, `POST /api/account-deletion/request` (public) | Export and deletion match records by email (A1). |

**Issues specific to mobile:**
- no live updates (L8)
- business home leaks payout details (A3)
- `isMobileBearerRequest()` (`lib/api-session.ts:54-56`) treats *any* `Authorization` header as mobile; harmless today, but fragile
- the app uses zod 4 while the web uses zod 3.24, so VyapaarSync's shared protocol code avoids zod (B.4.1).

## A.4 Design decisions I agree or disagree with

**Agree, and keep:**
- **Re-checking sessions against the database on each request** (`lib/api-session.ts:25-35`). Role and `businessId` come from the database and `sessionVersion` is compared, so revocation works.
- **Mobile OAuth-style PKCE with rotating refresh tokens and reuse detection.** Textbook, well tested.
- **Compare-and-set state transitions** (`updateMany where status = read`) in the order PATCH route and in payment completion. Double "accept" is already safe there. Extend the pattern everywhere (A13, A14).
- **Deterministic Cashfree refund IDs and deterministic Cashfree order IDs.** These give provider-side idempotency.
- **Database guards for appointments:** an overlap exclusion constraint and tenant-guard triggers.
- **Supabase Data API lock-down with deny-all RLS.** The browser never talks to the database.
- **Same-origin checks on unsafe methods in `proxy.ts`** together with `SameSite=Lax` cookies.

**Disagree, and change:**
- **Triggers plus `NOTIFY` as the change feed.** Notifications are not durable, carry personal data, add cost to every write on every table, and depend on a connection serverless cannot hold. Replace with an application-written event log (Part B).
- **Streaming full view-model snapshots.** Recomputation cost grows with open tabs, and there is no ordering, so the UI can roll back. Replace with entity events and a client-side store.
- **Money as JavaScript floats with a lossy `money()`.** Use integer paise.
- **Side effects in the request path.** WhatsApp sends, emails and Cashfree calls run inside requests and webhook handlers. Make them outbox jobs with leases and idempotency keys (B.1.1, B.1.3).
- **Binary blobs (KYC, images) in Postgres rows.** Prefer private object storage with signed URLs. That removes the `to_jsonb` cost and shrinks backups.
- **Security switches tied to `NODE_ENV`** (webhook signature bypass). Validate explicit configuration at boot instead (A4).

---

# Part B: VyapaarSync design

## B.0 Guarantees and vocabulary

**Guarantees**

1. **One source of truth.** Postgres is authoritative. Clients hold caches with optimistic overlays.
2. **No lost or doubled updates.** Every committed change writes exactly one event per affected stream *in the same transaction*. A rollback writes nothing; a commit always writes its events.
3. **Per-stream total order that equals commit order.** Sequence numbers are gap-free, so `seq > cursor` reads can never skip a later commit.
4. **At-least-once delivery, idempotent apply.** Delivery may repeat, but the client skips anything at or below its cursor and any older entity version, so the resulting state is effectively exactly-once.
5. **Resumable.** Any cursor inside the retention window resumes. An older cursor gets a consistent snapshot plus a new cursor.
6. **Idempotent mutations.** Client-generated IDs make retries replay the stored result instead of acting twice.
7. **Runs on Vercel** with no long-lived connections and no `LISTEN`. On a long-running Node host, latency improves.
8. **Privacy by construction.** No secrets in events. Each role receives a projection. Events are purged after 7 days. Erasure propagates as new versions of the redacted entities.

**Non-goals:** multi-master offline editing (CRDTs), peer-to-peer sync. Push notifications are outlined only, in B.4.3.

**Vocabulary**

- **Stream.** An ordered log per audience:
  - `b:<businessId>` — the business's staff
  - `u:<userId>` — a signed-in customer's own orders and bookings
  - `p` — platform admins; low-frequency entities only.
- **Seq.** A per-stream `bigint`, gap-free.
- **Epoch.** A per-stream counter. Bumping it forces every client to take a fresh snapshot.
- **Cursor.** `"<epoch>.<seq>"`, also used as the SSE `Last-Event-ID`.
- **DTO.** The wire shape of an entity: money in paise, ISO timestamps, no secrets.
- **Version.** A per-entity integer, incremented on every write. Used to merge and to detect conflicts.
- **Command.** A client mutation with a client-generated `id`, which doubles as its idempotency key.
- **Change set.** All events written by one transaction. They share a `changeId`, and clients apply them together.

## B.1 Event log and outbox

### B.1.1 Prisma models

The migration is purely additive. The SQL extras follow the model block.

```prisma
// ---------------- VyapaarSync ----------------

enum SyncOp {
  UPSERT
  DELETE
}

enum OutboxState {
  PENDING
  RUNNING
  DONE
  DEAD
}

/// One row per stream. `lastSeq` advances under this row's lock inside the writer's
/// transaction, which is what makes per-stream seq order equal commit order (B.1.2).
model SyncStream {
  key       String   @id @db.VarChar(64) // "b:<businessId>" | "u:<userId>" | "p"
  epoch     Int      @default(1)          // bump => all clients re-snapshot this stream
  lastSeq   BigInt   @default(0)
  minSeq    BigInt   @default(1)          // oldest seq still stored; raised by pruning
  updatedAt DateTime @default(now()) @updatedAt @db.Timestamptz(3)
}

/// Append-only change log. One row per (stream, changed entity). `data` is the
/// projection for that stream ("b:" = staff view, "u:" = customer view). Never secrets.
model SyncEvent {
  streamKey  String   @db.VarChar(64)
  seq        BigInt
  changeId   String   @db.Uuid        // shared by every row written by one transaction
  businessId String?  @db.VarChar(32) // tenant tag for pruning, erasure, debugging
  entityType String   @db.VarChar(32) // "order" | "payment" | "appointment" | "menuItem" | ...
  entityId   String   @db.VarChar(64)
  op         SyncOp
  version    Int                      // entity version after this change
  data       Json?                    // projected DTO; null for DELETE
  commandId  String?  @db.VarChar(128)
  actorType  String   @db.VarChar(16) // "staff" | "customer" | "admin" | "webhook" | "system"
  actorId    String?  @db.VarChar(64)
  occurredAt DateTime @default(now()) @db.Timestamptz(3)

  @@id([streamKey, seq])
  @@index([occurredAt])
  @@index([businessId, entityType, entityId])
}

/// Transactional outbox for side effects (WhatsApp, email, Cashfree refunds, push).
model OutboxJob {
  id          String      @id @default(cuid())
  topic       String      @db.VarChar(64)
  dedupeKey   String      @unique @db.VarChar(160) // e.g. "cashfree.refund:<paymentId>"
  businessId  String?     @db.VarChar(32)
  payload     Json
  state       OutboxState @default(PENDING)
  attempts    Int         @default(0)
  runAfter    DateTime    @default(now()) @db.Timestamptz(3)
  lockedUntil DateTime?   @db.Timestamptz(3)
  lastError   String?     @db.VarChar(500)
  createdAt   DateTime    @default(now()) @db.Timestamptz(3)
  updatedAt   DateTime    @updatedAt @db.Timestamptz(3)

  @@index([businessId, createdAt])
}

/// Idempotency store for commands and legacy REST mutations (B.3.1).
model IdempotencyRecord {
  keyHash      String   @id @db.Char(64) // sha256("idem\0" + principal + "\0" + key)
  principal    String   @db.VarChar(80)  // "u:<userId>" etc.
  route        String   @db.VarChar(80)  // command type or "POST /api/orders"
  requestHash  String   @db.Char(64)     // sha256(route + canonical body)
  status       Int
  response     Json
  resourceType String?  @db.VarChar(32)
  resourceId   String?  @db.VarChar(64)
  createdAt    DateTime @default(now()) @db.Timestamptz(3)
  expiresAt    DateTime @db.Timestamptz(3)

  @@index([expiresAt])
}

/// Provider webhook de-duplication (A4, A15).
model WebhookEvent {
  id          String    @id @default(cuid())
  provider    String    @db.VarChar(24)  // "cashfree_pg" | "cashfree_payouts" | "whatsapp"
  eventKey    String    @db.VarChar(160) // provider event id or sha256(raw body)
  receivedAt  DateTime  @default(now()) @db.Timestamptz(3)
  processedAt DateTime? @db.Timestamptz(3)

  @@unique([provider, eventKey])
  @@index([receivedAt])
}

/// Append-only consent evidence (A17). Current flags are derived from the latest row per purpose.
model ConsentEvent {
  id            String   @id @default(cuid())
  businessId    String   @db.VarChar(32)
  customerId    String   @db.VarChar(32)
  purpose       String   @db.VarChar(40) // "whatsapp_service" | "whatsapp_marketing"
  granted       Boolean
  noticeVersion String   @db.VarChar(32)
  channel       String   @db.VarChar(24) // "web_checkout" | "mobile_checkout" | "whatsapp_inbound" | "dashboard"
  evidence      Json?                    // notice text hash, message id; no raw IP
  occurredAt    DateTime @default(now()) @db.Timestamptz(3)

  @@index([businessId, customerId, purpose, occurredAt])
}
```

Changes to existing models. The defaults keep the migration additive.

```prisma
model Order {
  // ...existing fields...
  version         Int     @default(1)
  requestKeyHash  String? @unique @db.Char(64) // generalises mobileRequestKeyHash (A6); keep the old column until backfilled
}

model Customer {
  // ...existing fields...
  userId    String?
  user      User?    @relation("CustomerAccount", fields: [userId], references: [id], onDelete: SetNull)
  version   Int      @default(1)
  updatedAt DateTime @default(now()) @updatedAt   // Customer has no updatedAt today

  @@unique([businessId, userId])
  @@index([userId])
}

model MenuCategory {
  // ...existing fields...
  version   Int      @default(1)
  updatedAt DateTime @default(now()) @updatedAt   // missing today
}

// Add `version Int @default(1)` to: Payment, Appointment, MenuItem, BusinessCoupon, Business,
// User (for the staff projection), AppointmentProvider, CampaignDraft.
// Add to User: `customerProfiles Customer[] @relation("CustomerAccount")`.
```

SQL that Prisma cannot express. Put it in the same migration.

```sql
-- Outbox sweeper reads only pending work.
CREATE INDEX "OutboxJob_pending_idx" ON "OutboxJob" ("runAfter") WHERE "state" = 'PENDING';

-- Events are append-only: reject UPDATE (pruning uses DELETE).
CREATE OR REPLACE FUNCTION vyapaarsync_reject_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SyncEvent is append-only'; END $$;
CREATE TRIGGER sync_event_append_only BEFORE UPDATE ON "SyncEvent"
  FOR EACH ROW EXECUTE FUNCTION vyapaarsync_reject_update();

-- Interim lookups until Customer.userId is backfilled (A26).
CREATE INDEX "Customer_phone_idx" ON "Customer" ("phone");
```

### B.1.2 Per-stream ordering and cursors

**Why not a global `bigserial`.** Suppose transaction A takes ID 101 and transaction B takes ID 102. B commits first. A reader polling `id > 100` sees 102 and moves its cursor to 102. Then A commits 101, and the reader never sees it. This is the classic outbox bug.

**How VyapaarSync avoids it.** Sequence allocation is the **last** statement of the writer's transaction:

```sql
INSERT INTO "SyncStream" ("key","lastSeq","epoch","minSeq","updatedAt") VALUES ($1, $n, 1, 1, now())
ON CONFLICT ("key") DO UPDATE SET "lastSeq" = "SyncStream"."lastSeq" + $n, "updatedAt" = now()
RETURNING "lastSeq", "epoch";
```

The row lock is held until COMMIT, which has three consequences:
- The next writer on the same stream cannot allocate until the previous one has committed, so seq order equals commit order.
- If the previous writer aborts, its counter update rolls back, so there are no gaps.
- A reader doing `WHERE "streamKey" = $1 AND seq > $cursor ORDER BY seq` can never skip a commit that lands later.

**Lock-order rules** (no deadlocks):
1. Exactly one `recordChanges` call per transaction, and it is the last thing before commit.
2. When one transaction touches several streams (for example `b:` and `u:` for a customer order), lock them in sorted key order.
3. No statement after allocation takes another row lock.

The domain writes (orders, payments) lock their own rows *before* the counter. No transaction that holds a counter ever waits on an entity row, so no cycle can form.

**Cost.** Writers on the same business are serialised only for the last few milliseconds of their transaction: the counter update, one `createMany` and the commit. Even a busy tiffin centre produces under 5 writes per second, and the ceiling is in the hundreds per business. Watch `pg_stat_activity` lock waits on `SyncStream` (F27).

**The `p` stream** must stay low-frequency: business lifecycle, KYC, subscriptions, payouts, support tickets. **Never** fan orders out to `p`, because that would serialise every business behind one row. Admin metrics are polled instead (B.2.1).

**Cursor format.** `"<epoch>.<seq>"`, for example `"3.128734"`. The same string is the SSE `id:`. Epoch bumps:
- restoring a backup
- rebuilding a stream
- a breaking change to the DTO schema.

All of these force a snapshot.

### B.1.3 Writing events in the same transaction

`lib/vyapaarsync/server/record.ts`:

```ts
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { loadDtos, type EntityRef, type SyncDto } from "./dto";
import { projectForStream, streamsFor } from "./routing";

export type Actor =
  | { type: "staff"; userId: string }
  | { type: "customer"; userId: string }
  | { type: "admin"; userId: string }
  | { type: "webhook"; provider: "cashfree" | "cashfree_payouts" | "whatsapp" }
  | { type: "system"; job: string };

export type OutboxEffect = {
  topic: string;                 // "whatsapp.order_update" | "email.invoice" | "cashfree.refund" | "push.new_order"
  dedupeKey: string;             // unique: the same key enqueues once
  payload: Prisma.InputJsonValue;
  runAfter?: Date;
};

export type ChangeContext = {
  businessId: string;
  actor: Actor;
  commandId?: string | null;     // client mutation id; echoed in events for optimistic reconciliation
  audit?: { action: string; entity: string; entityId: string; metadata?: Prisma.InputJsonObject };
  effects?: OutboxEffect[];
};

const sealed = new WeakSet<object>();

/**
 * Call exactly once per transaction, as its LAST statement. Writes audit, outbox jobs and
 * sync events atomically with the domain change, then allocates per-stream sequence numbers
 * (counter-row locks are held only until COMMIT).
 */
export async function recordChanges(tx: Prisma.TransactionClient, ctx: ChangeContext, refs: EntityRef[]) {
  if (sealed.has(tx)) throw new Error("recordChanges() must be called once per transaction");
  sealed.add(tx);

  // 1. Post-images, read inside the transaction so they include this transaction's writes.
  //    loadDtos scopes every query by businessId: a ref from another tenant throws.
  const dtos: SyncDto[] = await loadDtos(tx, ctx.businessId, refs);

  // 2. Audit and side effects commit or roll back with the change (fixes A22).
  const actorId = "userId" in ctx.actor ? ctx.actor.userId : null;
  if (ctx.audit) {
    await tx.auditLog.create({ data: { businessId: ctx.businessId, userId: actorId, ...ctx.audit } });
  }
  if (ctx.effects?.length) {
    await tx.outboxJob.createMany({
      data: ctx.effects.map((e) => ({ ...e, businessId: ctx.businessId })),
      skipDuplicates: true
    });
  }

  // 3. Fan out: one row per (stream, entity), each with that stream's projection.
  const rows: Array<{ streamKey: string; dto: SyncDto }> = [];
  for (const dto of dtos) for (const streamKey of streamsFor(dto, ctx.businessId)) rows.push({ streamKey, dto });
  if (rows.length === 0) return { cursors: {} as Record<string, string> };

  // 4. Allocate sequence numbers LAST, in sorted stream order (one global lock order).
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.streamKey, (counts.get(r.streamKey) ?? 0) + 1);
  const nextSeq = new Map<string, bigint>();
  const cursors: Record<string, string> = {};
  for (const key of [...counts.keys()].sort()) {
    const n = counts.get(key)!;
    const [head] = await tx.$queryRaw<Array<{ lastSeq: bigint; epoch: number }>>`
      INSERT INTO "SyncStream" ("key", "lastSeq", "epoch", "minSeq", "updatedAt")
      VALUES (${key}, ${n}::bigint, 1, 1, now())
      ON CONFLICT ("key") DO UPDATE
        SET "lastSeq" = "SyncStream"."lastSeq" + ${n}::bigint, "updatedAt" = now()
      RETURNING "lastSeq", "epoch"`;
    nextSeq.set(key, head.lastSeq - BigInt(n) + BigInt(1));
    cursors[key] = `${head.epoch}.${head.lastSeq.toString()}`;
  }

  const changeId = randomUUID();
  await tx.syncEvent.createMany({
    data: rows.map(({ streamKey, dto }) => {
      const seq = nextSeq.get(streamKey)!;
      nextSeq.set(streamKey, seq + BigInt(1));
      return {
        streamKey,
        seq,
        changeId,
        businessId: ctx.businessId,
        entityType: dto.type,
        entityId: dto.id,
        op: dto.deleted ? "DELETE" : "UPSERT",
        version: dto.version,
        data: dto.deleted ? Prisma.DbNull : (projectForStream(streamKey, dto) as Prisma.InputJsonValue),
        commandId: ctx.commandId ?? null,
        actorType: ctx.actor.type,
        actorId
      };
    })
  });

  // 5. Optional wake-up hint for long-running hosts (B.2.3). Delivered only on COMMIT,
  //    and it carries only the stream key and cursor, no personal data. pg_notify works
  //    through the transaction pooler; only LISTEN needs a session connection.
  for (const [key, cursor] of Object.entries(cursors)) {
    await tx.$executeRaw`SELECT pg_notify('vyapaarsync', ${`${key} ${cursor}`})`;
  }
  return { cursors };   // returned to the client as X-Sync-Cursor (read-your-writes, B.3.1)
}
```

DTO loading and routing, in `lib/vyapaarsync/server/dto.ts` and `routing.ts`:

```ts
export type SyncEntityType =
  | "order" | "payment" | "appointment" | "menuItem" | "menuCategory" | "customer" | "coupon"
  | "staff" | "business" | "businessPayout" | "walletSummary" | "appointmentProvider" | "campaignDraft";

export type EntityRef =
  | { type: SyncEntityType; id: string }
  | { type: SyncEntityType; id: string; deleted: true; version: number };   // row already gone: tombstone

const toPaise = (d: Prisma.Decimal) => d.mul(100).toNumber();   // exact for Decimal(10,2)
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function loadOrderDtos(tx: Prisma.TransactionClient, businessId: string, ids: string[]): Promise<OrderDto[]> {
  const rows = await tx.order.findMany({
    where: { id: { in: ids }, businessId },                       // tenant scope enforced here
    select: {
      id: true, version: true, orderNumber: true, status: true, paymentStatus: true, orderType: true,
      subtotal: true, deliveryFee: true, discountAmount: true, gstAmount: true, totalAmount: true,
      notes: true, deliveryAddress: true, scheduledFor: true, createdAt: true, updatedAt: true,
      completedAt: true, cancelledAt: true, cancellationReason: true, noShowAt: true,
      customer: { select: { id: true, name: true, phone: true, userId: true } },
      items: { select: { id: true, itemName: true, quantity: true, price: true, total: true }, orderBy: { id: "asc" } },
      payment: { select: { id: true } },
      appointment: { select: { id: true } }
    }
  });
  if (rows.length !== ids.length) throw new Error("recordChanges: order ref outside tenant or missing");
  return rows.map((o) => ({
    type: "order", id: o.id, version: o.version, customerUserId: o.customer.userId,
    orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, orderType: o.orderType,
    items: o.items.map((i) => ({ id: i.id, name: i.itemName, qty: i.quantity, unitPaise: toPaise(i.price), totalPaise: toPaise(i.total) })),
    subtotalPaise: toPaise(o.subtotal), feePaise: toPaise(o.deliveryFee), discountPaise: toPaise(o.discountAmount),
    gstPaise: toPaise(o.gstAmount), totalPaise: toPaise(o.totalAmount),
    customer: { id: o.customer.id, name: o.customer.name, phone: o.customer.phone },
    deliveryAddress: o.deliveryAddress, notes: o.notes,
    paymentId: o.payment?.id ?? null, appointmentId: o.appointment?.id ?? null,
    createdAt: o.createdAt.toISOString(), updatedAt: o.updatedAt.toISOString(), scheduledFor: iso(o.scheduledFor),
    completedAt: iso(o.completedAt), cancelledAt: iso(o.cancelledAt), cancellationReason: o.cancellationReason, noShowAt: iso(o.noShowAt)
  }));
}

// routing.ts
const PLATFORM_TYPES = new Set<SyncEntityType>(["business", "businessPayout"]);   // never orders: see B.1.2

export function streamsFor(dto: SyncDto, businessId: string): string[] {
  const keys = [`b:${businessId}`];
  if ("customerUserId" in dto && dto.customerUserId) keys.push(`u:${dto.customerUserId}`);
  if (PLATFORM_TYPES.has(dto.type)) keys.push("p");
  return keys;
}

export function projectForStream(streamKey: string, dto: SyncDto): unknown {
  if (streamKey.startsWith("u:")) return toCustomerView(dto);   // own order/booking/payment status, public business info
  if (streamKey === "p") return toPlatformView(dto);
  return toStaffView(dto);   // widest staff view (never secrets); per-role filtering at read time (B.2.5)
}
```

**Example domain function:** an order status transition with compare-and-set, used by both the command endpoint and the existing PATCH route.

```ts
const NEXT: Record<OrderStatus, OrderStatus | null> = {
  NEW: "ACCEPTED", ACCEPTED: "PREPARING", PREPARING: "READY", READY: "DELIVERED", DELIVERED: null, CANCELLED: null
};

export async function advanceOrder(tx: Prisma.TransactionClient, input: {
  businessId: string; orderId: string; to: Exclude<OrderStatus, "CANCELLED" | "NEW">; actor: Actor; commandId: string;
}) {
  const order = await tx.order.findFirst({
    where: { id: input.orderId, businessId: input.businessId },
    select: { id: true, status: true, appointment: { select: { id: true, status: true } } }
  });
  if (!order) throw new DomainError("NOT_FOUND", 404);
  if (order.status === input.to) return { outcome: "already" as const };              // the intent is already true
  if (NEXT[order.status] !== input.to) throw new DomainError("INVALID_TRANSITION", 409, { current: order.status });

  const moved = await tx.order.updateMany({                                            // compare-and-set
    where: { id: order.id, businessId: input.businessId, status: order.status },
    data: { status: input.to, version: { increment: 1 }, ...(input.to === "DELIVERED" ? { completedAt: new Date() } : {}) }
  });
  if (moved.count !== 1) throw new DomainError("CONCURRENT_UPDATE", 409);

  const refs: EntityRef[] = [{ type: "order", id: order.id }];
  if (order.appointment && !["CANCELLED", "NO_SHOW"].includes(order.appointment.status)) {
    await tx.appointment.update({
      where: { id: order.appointment.id },
      data: { status: appointmentStatusFor(input.to), version: { increment: 1 } }
    });
    refs.push({ type: "appointment", id: order.appointment.id });
  }
  await recordChanges(tx, {
    businessId: input.businessId, actor: input.actor, commandId: input.commandId,
    audit: { action: "ORDER_STATUS_UPDATED", entity: "Order", entityId: order.id, metadata: { from: order.status, to: input.to } },
    effects: [{ topic: "whatsapp.order_update", dedupeKey: `wa.order:${order.id}:${input.to}`, payload: { orderId: order.id } }]
  }, refs);
  return { outcome: "applied" as const };
}
```

**External calls never run inside, or before, the decision transaction.** The pattern, which also fixes A2:
1. Transaction 1 records the *intent*, for example `refundState = REQUESTED`, plus an outbox job and its events.
2. A dispatcher calls the provider with a deterministic idempotency key.
3. Transaction 2 records the result with the provider's reference, plus its events.

**Dispatcher** (`/api/jobs/outbox` and `after()`):
- The request that enqueued a job tries it at once with `after()` (verify in the Next 16 docs).
- A sweeper runs every minute, or as often as the plan allows, and claims jobs with:

```sql
UPDATE "OutboxJob" SET "state"='RUNNING', "lockedUntil"=now()+interval '2 minutes', "attempts"="attempts"+1
WHERE "id" IN (SELECT "id" FROM "OutboxJob" WHERE ("state"='PENDING' AND "runAfter"<=now())
                  OR ("state"='RUNNING' AND "lockedUntil"<now())
               ORDER BY "runAfter" LIMIT 20 FOR UPDATE SKIP LOCKED)
RETURNING *;
```

- On failure the job returns to `PENDING` with exponential `runAfter`. It becomes `DEAD` after 8 attempts, and a dead job raises an admin event.

### B.1.4 Which existing mutations must call it

Each route becomes a thin adapter around a domain function in `lib/domain/**` that opens a transaction and ends with `recordChanges`. A test enforces this (B.5.2 U9).

| Domain | Mutation sites today | Refs to record |
|---|---|---|
| Orders: create | `app/api/orders/route.ts:535-681` (transaction), `:735-744`, `:763-777` (payment request); `services/whatsapp-commerce.ts:579` (`clearPendingWhatsAppOrder`), `:630` (`addItemToWhatsAppOrder`), `:929` (`handleNativeCatalogOrder`) | order, payment, customer, coupon (redeemedCount), appointment |
| Order status | `app/api/dashboard/orders/[orderId]/route.ts:99-166` (PATCH), `:220-259` (DELETE, demo only) | order, appointment (tombstones for deletes) |
| Cancellation and refunds | `services/business-wallet.ts:650-822`; callers `app/api/orders/[publicToken]/cancel/route.ts:68`, `app/api/orders/[publicToken]/payment/route.ts:47`, `app/api/dashboard/appointments/route.ts:607` | order, payment, appointment, walletSummary |
| Payments | `services/business-wallet.ts:305-448` (gateway completion), `:450-544` (platform UPI), `:546-586` (failure), `:824-877` (credit and release); `app/api/dashboard/payments/[paymentId]/route.ts`; `app/api/admin/payments/[paymentId]/route.ts`; `services/cashfree-payment-events.ts`; `services/payment-reconciliation.ts`; `app/api/orders/[publicToken]/route.ts:24-146` | payment, order, walletSummary |
| Payouts (owner and platform) | `services/business-wallet.ts:924-1199, 1519-1562`; `app/api/admin/businesses/[businessId]/payouts/route.ts` | businessPayout, walletSummary (`b:` owner-only, plus `p`) |
| Bookings and appointments | `app/api/dashboard/appointments/route.ts:254-851`, every action: settings, providers, availability, time off, reschedule, status, create | appointment, order, appointmentProvider, business (appointment settings) |
| Menu and catalogue | `app/api/dashboard/menu/route.ts` (POST), `menu/[itemId]/route.ts` (PATCH, DELETE), `menu/categories/route.ts` (POST), `menu/categories/[categoryId]/route.ts` (DELETE) | menuItem, menuCategory |
| Stock | There is no stock column today, only `isAvailable`. If `MenuItem.stockQty` is added, decrement it inside the order transaction with `updateMany({ where: { id, stockQty: { gte: qty } } })` and emit `menuItem`. | menuItem |
| Business settings | `app/api/dashboard/settings/route.ts` (PATCH), `app/api/dashboard/setup/route.ts` (PATCH), `app/api/admin/businesses/[businessId]/route.ts` (PATCH), `app/api/dashboard/billing/*` (POST), `app/api/dashboard/kyc/documents/route.ts` (POST) | business, businessPayout (owner), subscription summary |
| Customers | order create (upsert), `services/whatsapp-commerce.ts:161-187`, `app/api/dashboard/customers/[customerId]/route.ts` (DELETE), `lib/account-deletion-service.ts:80-172, 480-505` (anonymisation, emitted as new redacted versions) | customer, order (redacted) |
| Coupons | `app/api/dashboard/coupons/route.ts` (POST), `coupons/[couponId]/route.ts` (PATCH, DELETE), `app/api/admin/business-coupons/*`, redemption inside order create | coupon |
| Staff | `app/api/dashboard/staff/route.ts` (POST), `staff/[userId]/route.ts` (PATCH, POST, DELETE), staff anonymisation in `lib/account-deletion-service.ts:174-206` | staff |
| Campaign drafts | `app/api/dashboard/campaigns/route.ts` (POST), `campaigns/[draftId]/route.ts` (PATCH, DELETE) | campaignDraft |

### B.1.5 Retention, pruning and erasure

- **Daily job `/api/jobs/sync-maintenance`** (add it to `vercel.json`):
  - delete `SyncEvent` rows with `occurredAt < now() - 7 days` in batches of 10,000, then set each stream's `minSeq` to the smallest remaining seq
  - delete expired `IdempotencyRecord` rows (24 h on web, 7 days for queued mobile commands)
  - delete `DONE` outbox jobs older than 30 days and `WebhookEvent` rows older than 90 days.
- **Erasure.** The deletion service anonymises entities *through domain functions*, so the redacted entities go out as new versions and devices overwrite cached personal data. It then deletes the `u:<userId>` stream and the subject's older `b:` events (by `businessId` and `entityId`).
- **Clients prune themselves too.** Terminal orders older than 48 h and past appointments older than 7 days are dropped locally, and everything is wiped on logout (B.4.4).

## B.2 Read path

### B.2.1 Endpoints

| Endpoint | Purpose | Authentication |
|---|---|---|
| `GET /api/sync/v1/snapshot?stream=me&scopes=orders,appointments,catalog` | A consistent snapshot plus the cursor it corresponds to (B.2.7) | Cookie (web) or Bearer (Expo) |
| `GET /api/sync/v1/stream?stream=me&cursor=3.1287` | Server-sent events, at most 25 s per connection, resumed with `Last-Event-ID` (B.2.2) | Same |
| `GET /api/sync/v1/changes?stream=me&cursor=3.1287&wait=20` | JSON catch-up and long-poll for Expo in the background or on restricted networks (B.2.4) | Same |
| `POST /api/sync/v1/commands` | Batch of idempotent mutations (B.3.1) | Same; each command carries its own `id` |
| `GET /api/sync/v1/order/:publicToken/stream` | Anonymous order tracking: the business stream filtered server-side to one order, with a public projection | Link token; rate-limited per token and IP |

**`stream=me` resolves on the server** from the principal:
- a business role gets `b:<businessId>`
- a customer gets `u:<userId>`
- `SUPER_ADMIN` gets `p`.

The admin dashboard's aggregate metrics are not streamed. They are polled every 30 s with `ETag` (fixes L9).

**Rate limits:**

| Endpoint | Limit |
|---|---|
| stream connects | 40 per minute per principal |
| `changes` | 120 per minute |
| `snapshot` | 20 per minute |
| `commands` | 120 per minute |
| anonymous order streams | 20 connects per minute per token |

### B.2.2 SSE on Vercel: short streams resumed with Last-Event-ID

Wire format. The server emits LF line endings only.

```
retry: 1000

id: 3.1288
event: change
data: {"v":1,"s":"b:ck9…","q":"1288","e":3,"c":"5b0…","t":"order","id":"ck2…","op":"upsert","ver":7,"cmd":"01JD…","at":"2026-11-26T09:01:02.123Z","d":{…}}

event: hb
data: {}

id: 3.1291
event: cursor
data: {}

event: rotate
data: {}
```

- `cursor` frames advance `Last-Event-ID` past events this principal may not see. They are batched to heartbeat cadence, so a filtered viewer does not learn how busy the stream is.
- `rotate` ends a stream cleanly before the platform limit. EventSource reconnects by itself after `retry` with `Last-Event-ID`.
- `resync` tells the client its cursor is older than retention or from an old epoch.

`app/api/sync/v1/stream/route.ts`:

```ts
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { authenticateSyncRequest, resolveStream, syncError } from "@/lib/vyapaarsync/server/auth";
import { formatCursor, parseCursor } from "@/lib/vyapaarsync/server/cursor";
import { toWireEvent } from "@/lib/vyapaarsync/server/projection";
import { waitForHead } from "@/lib/vyapaarsync/server/wake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;                 // budget below stays well under it; verify in Next 16 docs

const BUDGET_MS = Number(process.env.SYNC_STREAM_BUDGET_MS ?? 25_000);   // long-running host: 15 min
const HEARTBEAT_MS = 10_000;
const BATCH = 200;
const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
  Connection: "keep-alive"
};

export async function GET(request: Request) {
  const principal = await authenticateSyncRequest(request);   // cookie or Bearer; DB-revalidated (sessionVersion / MobileSession)
  if (!principal) return syncError(401, "UNAUTHENTICATED");
  const url = new URL(request.url);
  const stream = resolveStream(url.searchParams.get("stream") ?? "me", principal);
  if (!stream) return syncError(403, "FORBIDDEN");
  const bucket = await rateLimit(`sync-stream:${principal.key}`, 40, 60_000);
  if (!bucket.allowed) return syncError(429, "RATE_LIMITED", { retryAfterMs: 5_000 });

  // The header wins: on auto-reconnect the URL still holds the original cursor.
  const cursor = parseCursor(request.headers.get("last-event-id") ?? url.searchParams.get("cursor"));
  const head = await prisma.syncStream.findUnique({ where: { key: stream.key }, select: { epoch: true, minSeq: true } });
  const epoch = head?.epoch ?? 1;
  if (!cursor || cursor.epoch !== epoch || (head && cursor.seq < head.minSeq - BigInt(1))) {
    const reason = !cursor ? "no_cursor" : cursor.epoch !== epoch ? "epoch_changed" : "cursor_expired";
    return new Response(`event: resync\ndata: {"reason":"${reason}"}\n\n`, { headers: SSE_HEADERS });
  }

  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const write = (frame: string) => writer.write(encoder.encode(frame));   // awaits => respects backpressure

  void (async () => {
    let last = cursor.seq;
    let lastFrameAt = Date.now();
    let cursorDirty = false;                                   // filtered events advanced `last` silently
    const deadline = Date.now() + BUDGET_MS;
    try {
      await write("retry: 1000\n\n");
      while (!request.signal.aborted && Date.now() < deadline) {
        const events = await prisma.syncEvent.findMany({
          where: { streamKey: stream.key, seq: { gt: last } },
          orderBy: { seq: "asc" },
          take: BATCH
        });
        for (const ev of events) {
          last = ev.seq;
          const wire = toWireEvent(ev, epoch, principal);     // null => role may not see this entity type
          if (!wire) { cursorDirty = true; continue; }
          await write(`id: ${formatCursor(epoch, ev.seq)}\nevent: change\ndata: ${JSON.stringify(wire)}\n\n`);
          cursorDirty = false;
          lastFrameAt = Date.now();
        }
        if (events.length === BATCH) continue;                 // backlog: keep draining
        if (Date.now() - lastFrameAt >= HEARTBEAT_MS) {
          await write(cursorDirty ? `id: ${formatCursor(epoch, last)}\nevent: cursor\ndata: {}\n\n` : "event: hb\ndata: {}\n\n");
          cursorDirty = false;
          lastFrameAt = Date.now();
        }
        await waitForHead(stream.key, last, Math.min(1_000, Math.max(0, deadline - Date.now())), request.signal);
      }
      if (!request.signal.aborted) {
        if (cursorDirty) await write(`id: ${formatCursor(epoch, last)}\nevent: cursor\ndata: {}\n\n`);
        await write("event: rotate\ndata: {}\n\n");
      }
    } catch {
      await write('event: error\ndata: {"code":"STREAM_FAILED"}\n\n').catch(() => undefined);
    } finally {
      await writer.close().catch(() => undefined);
    }
  })();

  return new Response(readable, { headers: SSE_HEADERS });
}
```

**Waking streams cheaply on serverless.** Each instance polls once for all of its open streams, so the database cost does not grow with the number of tabs. This is a process-wide singleton holding no request or user data, the "safe exception" in the `server-no-shared-module-state` rule. It lives in `lib/vyapaarsync/server/wake.ts`:

```ts
type Waiter = { after: bigint; resolve: () => void };
const waiters = new Map<string, Set<Waiter>>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function waitForHead(key: string, after: bigint, timeoutMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const waiter: Waiter = { after, resolve: () => finish() };
    const timeout = setTimeout(() => finish(), timeoutMs);
    const onAbort = () => finish();
    function finish() {
      clearTimeout(timeout);
      signal.removeEventListener("abort", onAbort);
      const set = waiters.get(key);
      set?.delete(waiter);
      if (set && set.size === 0) waiters.delete(key);
      resolve();
    }
    signal.addEventListener("abort", onAbort, { once: true });
    (waiters.get(key) ?? waiters.set(key, new Set()).get(key)!).add(waiter);
    schedulePoll();
  });
}

/** Called by the LISTEN bus (B.2.3) on a long-running host. */
export function wakeStream(key: string, seq: bigint) {
  for (const w of waiters.get(key) ?? []) if (seq > w.after) w.resolve();
}

function schedulePoll() {
  if (timer || process.env.SYNC_TRANSPORT === "listen") return;   // LISTEN bus wakes waiters instead
  timer = setTimeout(async () => {
    timer = null;
    const keys = [...waiters.keys()];
    if (keys.length === 0) return;
    try {
      const heads = await prisma.syncStream.findMany({ where: { key: { in: keys } }, select: { key: true, lastSeq: true } });
      for (const h of heads) wakeStream(h.key, h.lastSeq);
    } finally {
      if (waiters.size > 0) schedulePoll();
    }
  }, 300);
}
```

**Latency and cost.** Typical latency is 0.3–1 s from commit to frame. While any stream is open, each instance runs one primary-key query every 300 ms, independent of how many streams are open. Every reconnect re-authenticates, so a removed staff member or changed password takes effect within the 25 s budget (F21).

### B.2.3 Long-running Node host: LISTEN/NOTIFY as a wake-up hint only

Set `SYNC_TRANSPORT=listen` on a long-running Node host. That host could be a small "sync gateway" that serves only `/api/sync/v1/*`, while Vercel keeps the rest. In this mode:
- One process-wide `LISTEN` connection receives `"<streamKey> <cursor>"` hints and calls `wakeStream`.
- The stream budget rises to about 15 minutes, which still forces periodic re-authorisation.
- Streams keep a 10 s safety poll. **Correctness never depends on a notification arriving.**

```ts
import { Client } from "pg";
import { wakeStream } from "./wake";

export async function startListenBus() {
  const client = new Client({
    connectionString: process.env.SYNC_LISTEN_DATABASE_URL,           // session pooler (5432) or direct host; never the 6543 pooler
    ssl: { rejectUnauthorized: true, ca: process.env.SUPABASE_DB_CA_PEM } // fixes A11
  });
  client.on("notification", (msg) => {
    if (msg.channel !== "vyapaarsync" || !msg.payload) return;
    const [key, cursor] = msg.payload.split(" ");
    const seq = cursor?.split(".")[1];
    if (key && seq) wakeStream(key, BigInt(seq));
  });
  client.on("error", () => setTimeout(() => void startListenBus(), 2_000 + Math.random() * 3_000));
  await client.connect();
  await client.query("LISTEN vyapaarsync");
  // Consume promptly: a stalled listener fills the server's notification queue (A12). One connection per process only.
}
```

### B.2.4 Polling endpoint for mobile and background use

`GET /api/sync/v1/changes?stream=me&cursor=3.1287&wait=20` returns:

```json
{ "events": [ /* wire events, same shape as SSE data */ ], "cursor": "3.1301", "hasMore": false }
```

If there is nothing new and `wait > 0`, the server holds the request using `waitForHead`, for up to 20 s. It answers `{"resync":true,"reason":"cursor_expired"}` under the same conditions as the stream.

The Expo app uses this endpoint when:
- streaming has failed three times within a minute (a buffering proxy or captive portal)
- running as an OS background-fetch task
- immediately after returning to the foreground, to catch up before streaming.

### B.2.5 Authorisation per scope and projections

| Stream | Who may open it | What they see |
|---|---|---|
| `b:<businessId>` | Business roles whose `session.businessId` matches and with no business deletion pending (reuse `requireBusinessSession`). `SUPER_ADMIN` read-only, audited. | Staff projection, filtered per role at read time (below) |
| `u:<userId>` | That user only (`CUSTOMER`) | Their own orders, bookings and payment status, plus public business info |
| Anonymous order | Holder of a valid, unexpired `publicToken` | One order: status, payment status, items, totals, appointment time, public business contact. No email or address (A16). |
| `p` | `SUPER_ADMIN`. `SUPPORT_AGENT`: support tickets only. | Platform projection |

`lib/vyapaarsync/server/projection.ts`:

```ts
type BusinessRole = "OWNER" | "MANAGER" | "KITCHEN_STAFF" | "DELIVERY_STAFF";

const VISIBLE: Record<BusinessRole, ReadonlySet<SyncEntityType>> = {
  OWNER: new Set(["order", "payment", "appointment", "menuItem", "menuCategory", "customer", "coupon", "staff",
                  "business", "businessPayout", "walletSummary", "appointmentProvider", "campaignDraft"]),
  MANAGER: new Set(["order", "payment", "appointment", "menuItem", "menuCategory", "customer", "coupon",
                    "business", "appointmentProvider", "campaignDraft"]),
  KITCHEN_STAFF: new Set(["order", "appointment", "menuItem", "menuCategory", "business"]),
  DELIVERY_STAFF: new Set(["order", "appointment", "business"])
};

function projectOrder(o: OrderDto, role: BusinessRole) {
  if (role === "OWNER" || role === "MANAGER") return o;
  const needsContact = role === "DELIVERY_STAFF" && (o.orderType === "DELIVERY" || o.orderType === "SERVICE_AT_LOCATION");
  return {
    ...o,
    customer: { id: o.customer.id, name: o.customer.name, phone: needsContact ? o.customer.phone : null },
    deliveryAddress: needsContact ? o.deliveryAddress : null,
    paymentId: null, subtotalPaise: null, discountPaise: null, gstPaise: null,
    totalPaise: role === "DELIVERY_STAFF" ? o.totalPaise : null              // delivery collects cash
  };
}

export function toWireEvent(ev: SyncEventRow, epoch: number, principal: SyncPrincipal): WireEvent | null {
  let data: unknown = ev.data;
  if (ev.streamKey.startsWith("b:") && principal.kind === "business") {
    if (!VISIBLE[principal.role].has(ev.entityType as SyncEntityType)) return null;
    if (ev.entityType === "order" && data) data = projectOrder(data as OrderDto, principal.role);
  }
  return {
    v: 1, s: ev.streamKey, q: ev.seq.toString(), e: epoch, c: ev.changeId, t: ev.entityType as SyncEntityType,
    id: ev.entityId, op: ev.op === "DELETE" ? "delete" : "upsert", ver: ev.version,
    cmd: ev.commandId, at: ev.occurredAt.toISOString(), d: ev.op === "DELETE" ? null : data
  };
}
```

`business` is the public-settings DTO: name, open state, hours, fees, fulfilment modes, appointment settings. `businessPayout` is visible to the owner only and is masked: method, `••••1234`, IFSC, holder name. No DTO ever contains a full account number, UPI payout ID, WhatsApp token, or Cashfree vendor or beneficiary IDs (fixes A3).

### B.2.6 Payload shapes: full entities, not patches

Each event carries the **full projected post-image** of the entity. A delete carries a tombstone. The reasons:
- Applying full entities is idempotent and tolerates reordering: compare `ver`, and the higher one wins.
- A later event supersedes any missed earlier one.
- No exact base state is needed. Patches would need one.
- An order DTO with items is about 1–2 KB.

Money is integer paise. Times are ISO-8601 UTC. Nothing is pre-formatted (fixes L12).

```ts
export type WireEvent = {
  v: 1;
  s: string;            // stream key
  q: string;            // seq as a decimal string (bigint-safe on every runtime)
  e: number;            // epoch
  c: string;            // changeId: apply events with the same c together
  t: SyncEntityType;
  id: string;
  op: "upsert" | "delete";
  ver: number;
  cmd: string | null;   // command id that caused it (optimistic reconciliation)
  at: string;           // server commit time
  d: unknown | null;    // projected DTO
};

export type OrderDto = {
  type: "order"; id: string; version: number; customerUserId: string | null;
  orderNumber: string;
  status: "NEW" | "ACCEPTED" | "PREPARING" | "READY" | "DELIVERED" | "CANCELLED";
  paymentStatus: "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";
  orderType: "PICKUP" | "DELIVERY" | "DINE_IN" | "SERVICE_AT_LOCATION";
  items: Array<{ id: string; name: string; qty: number; unitPaise: number; totalPaise: number }>;
  subtotalPaise: number | null; feePaise: number; discountPaise: number | null; gstPaise: number | null; totalPaise: number | null;
  customer: { id: string; name: string; phone: string | null };
  deliveryAddress: string | null; notes: string | null;
  paymentId: string | null; appointmentId: string | null;
  createdAt: string; updatedAt: string; scheduledFor: string | null;
  completedAt: string | null; cancelledAt: string | null; cancellationReason: string | null; noShowAt: string | null;
};
```

### B.2.7 Snapshot and cursor backfill

```ts
// app/api/sync/v1/snapshot/route.ts (core)
const result = await prisma.$transaction(async (tx) => {
  // The FIRST statement fixes the REPEATABLE READ snapshot. Every later read sees the same database state.
  const head = await tx.syncStream.findUnique({ where: { key: stream.key }, select: { epoch: true, lastSeq: true } });
  const entities = await loadSnapshotEntities(tx, stream, principal, scopes);   // projected DTOs, windowed (below)
  return { cursor: formatCursor(head?.epoch ?? 1, head?.lastSeq ?? BigInt(0)), entities };
}, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 10_000 });
```

**Why the snapshot and its cursor agree.** The counter row is updated in the same transaction as the entity writes. So `head.lastSeq` is visible exactly when every transaction with `seq ≤ lastSeq` is visible, and no transaction with a higher seq is. Events with `seq > cursor` are therefore exactly the changes missing from the snapshot. Interactive transactions run on one server connection even through the transaction pooler.

**Windows**, which keep snapshots small:

| Entity | Window |
|---|---|
| Orders | active (not DELIVERED or CANCELLED) plus terminal orders from the last 48 h, capped at 500 |
| Appointments | from yesterday to 30 days ahead |
| Catalogue | full |
| Customers | owner and manager: the 200 most recent; the rest through REST search |
| Coupons | active |
| Staff | owner only |
| Business, payout, wallet summary | one row each |

**Backfill flow.** The client takes a snapshot when:
- it has no cursor
- the server sent `resync`
- the epoch changed.

It then replaces only the entity types included in the snapshot, keeps its pending commands on top, and resumes streaming from the snapshot cursor.

**Pages read at different times still converge.** Large catalogues are paged by stable ID order. A later page may contain newer versions than the cursor, but replaying events from the cursor converges anyway, because version comparison ignores stale events and tombstones remove deleted rows.

## B.3 Write path

### B.3.1 Commands and idempotency

**One endpoint for every mutation clients make often**, which is also what the offline queue flushes to. Existing REST routes become adapters that call the same command handlers, so both paths share one idempotency store.

```ts
// app/api/sync/v1/commands/route.ts
const commandSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9._~-]{16,128}$/),     // client-generated (UUIDv7/ULID); reused on every retry
  type: z.enum(COMMAND_TYPES),
  entityId: z.string().min(1).max(64),
  baseVersion: z.number().int().positive().optional(),   // required for field edits (B.3.2)
  args: z.record(z.unknown()).default({})
});
const bodySchema = z.object({ commands: z.array(commandSchema).min(1).max(20) });

export async function POST(request: Request) {
  const principal = await authenticateSyncRequest(request);
  if (!principal) return syncError(401, "UNAUTHENTICATED");
  const parsed = await parseJsonRequest(request, bodySchema);
  if (parsed.response) return parsed.response;
  const results = [];
  for (const command of parsed.data.commands) {           // sequential: preserves per-entity order
    results.push(await runCommand(principal, command));    // own transaction + idempotency record each
  }
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
```

Results:

```json
{ "results": [
  { "id": "01JD…A", "status": "applied",  "entity": { "t": "order", "id": "ck…", "ver": 8, "d": { } }, "cursor": { "b:ck9…": "3.1302" } },
  { "id": "01JD…B", "status": "replayed", "entity": { } },
  { "id": "01JD…C", "status": "conflict", "error": { "code": "INVALID_TRANSITION", "message": "Order was cancelled by the customer at 10:42" }, "current": { "t": "order", "ver": 9, "d": { } } },
  { "id": "01JD…D", "status": "rejected", "error": { "code": "FORBIDDEN" } }
] }
```

**The idempotency wrapper.** The record is claimed *inside the same transaction* as the mutation. A concurrent duplicate blocks on the primary-key insert until the first transaction commits; it then gets a unique-violation and replays the stored response. If the first transaction rolls back, the duplicate simply runs. No IN_PROGRESS state is needed.

```ts
export async function withIdempotency<T extends { status: number; body: Prisma.InputJsonValue }>(
  input: { principal: string; key: string; route: string; body: unknown; ttlHours: number },
  run: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<{ replayed: boolean; status: number; body: unknown }> {
  const keyHash = sha256(`idem\0${input.principal}\0${input.key}`);
  const requestHash = sha256(`${input.route}\0${canonicalJson(input.body)}`);

  const existing = await prisma.idempotencyRecord.findUnique({ where: { keyHash } });
  if (existing) return replay(existing, requestHash);

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.idempotencyRecord.create({
        data: { keyHash, principal: input.principal, route: input.route, requestHash, status: 0, response: {},
                expiresAt: new Date(Date.now() + input.ttlHours * 3_600_000) }
      });
      const out = await run(tx);                       // domain function; ends with recordChanges(...)
      await tx.idempotencyRecord.update({ where: { keyHash }, data: { status: out.status, response: out.body } });
      return { replayed: false, status: out.status, body: out.body };
    }, { maxWait: 5_000, timeout: 15_000 });
  } catch (error) {
    if (isUniqueViolation(error, "IdempotencyRecord_pkey")) {
      const record = await prisma.idempotencyRecord.findUnique({ where: { keyHash } });
      if (record) return replay(record, requestHash);
    }
    throw error;    // domain rejections roll back and are NOT stored: a retry after a fix can succeed
  }
}

function replay(record: IdempotencyRecord, requestHash: string) {
  if (record.requestHash !== requestHash) throw new DomainError("IDEMPOTENCY_KEY_REUSED", 422);
  return { replayed: true, status: record.status, body: record.response };
}
```

**REST conventions** for routes that stay REST, such as checkout, settings and KYC:
- They accept `Idempotency-Key`, which is required on `POST /api/orders` for every client (fixes A6).
- Field edits accept `If-Match: <version>`.
- They return the DTO, `ETag: <version>`, `X-Sync-Cursor: <stream>=<cursor>`, and `Idempotent-Replayed: true` on a replay.

Checkout keeps its synchronous Cashfree session creation *after* commit, using a deterministic order ID and `x-idempotency-key`. The payment-session fields are then written in a second transaction that also emits a `payment` event.

### B.3.2 Optimistic updates and conflict policy

The server is authoritative. The client shows optimistic results immediately and marks each such row "pending". A pending command disappears when either of these arrives first:
- the HTTP result
- a stream event whose `cmd` equals the command ID.

Both carry a version, so the higher version wins and the UI never flickers back.

| Command class | Examples | Server check | On conflict |
|---|---|---|---|
| Transitions (intents) | `order.accept`, `order.advance`, `appointment.confirm` | State-machine compare-and-set on the current status. No `baseVersion`. | If the target state is already true: `applied`/`already`, success with no change. If the transition is invalid (for example the order was cancelled): 409 with the current DTO. The client rolls back and explains ("Cancelled by the customer at 10:42"). |
| Field edits | `menu.updateItem`, `settings.update`, `coupon.update` | `updateMany({ where: { id, version: baseVersion } })` | 409 plus the server DTO. If the server changed only fields the user did not touch (the client tracks `dirtyFields`), rebase automatically and resend with the new `baseVersion`. Otherwise show a two-column merge ("Theirs / Yours"). |
| Counters | coupon redemption, future stock | Atomic server-side increment or decrement with a guard (`redeemedCount < limit`, `stockQty >= qty`) | Rejected with a reason. Never computed on the client. |
| Money | refunds, payouts, cash collection | Payment state machine plus the outbox | Never last-write-wins. |

Silent last-write-wins is allowed only for per-device UI preferences.

### B.3.3 Offline queue rules

A command may be queued offline only when it is *reversible or records a physical fact*, has *no outbound money effect*, and is *safe to apply late within its expiry*. Queued commands keep their ID, so every retry is idempotent. They flush in creation order per entity, and different entities in parallel. A 409 stops that entity's queue and is shown to the user, never silently retried.

| Command | Offline? | Expiry | Why |
|---|---|---|---|
| `order.accept` / `order.advance` (PREPARING, READY, DELIVERED) | Yes | 15 min | The kitchen keeps working through a network drop. The server state machine rejects stale intents. |
| `appointment.confirm` / `start` / `complete` | Yes | 15 min | Same reasoning. |
| `menu.setAvailability` (sold out or back) | Yes | 60 min | Reversible, and important during a network drop. |
| `business.setOpen` (open or close shop) | Yes | 30 min | Reversible. Add `business:status:write` for MANAGER. |
| `payment.markCashCollected` | Yes | 24 h | Records a physical fact. No money moves. Rejected if the order was cancelled meanwhile. Shown as "pending" until confirmed. |
| `order.cancel` | **No** | — | May trigger a refund (A2, A8). |
| `payment.refund`, payouts | **No** | — | Outbound money. |
| `menu.updateItem` (price or description), coupons, settings, staff, KYC, billing | **No** | — | Affects live pricing for other customers or needs fresh validation. |
| Customer checkout (`POST /api/orders`) | **No** | — | Needs live price, availability and payment. The order key is still reused on retry while online. |

## B.4 Client

### B.4.1 Package layout and sharing between web and Expo

```
packages/vyapaarsync-core/src/        # pure TypeScript, no runtime dependencies, no zod (web uses zod 3, app uses zod 4)
  protocol.ts        WireEvent, cursor helpers, cmpSeq, command registry metadata (offline, ttl, permission)
  reducer.ts         applyEvents, applySnapshot, selectView (optimistic overlay)
  store.ts           createSyncStore: getView/subscribe/update (framework-agnostic)
  client.ts          orchestration: load -> snapshot? -> stream -> persist; command queue; status
  backoff.ts         full-jitter backoff
  sse.ts             SSE frame parser (used by the Expo fetch transport)
  transports/        eventsource.ts (web), fetch-stream.ts (Expo), poll.ts (both)
  persistence.ts     SyncPersistence interface + memory adapter
  fixtures/          protocol fixtures shared by web and app contract tests
lib/vyapaarsync/web/        indexeddb.ts, leader.ts (Web Locks + BroadcastChannel), react.tsx
apps/mobile/src/sync/       sqlite.ts (expo-sqlite) or asyncstorage.ts, react.tsx, connectivity.ts
lib/vyapaarsync/server/     record.ts, dto.ts, routing.ts, projection.ts, wake.ts, listen-bus.ts, auth.ts, cursor.ts
```

**How each side consumes the core:**
- **Web:** a tsconfig path `@vyapaarsync/core/*` pointing at `packages/vyapaarsync-core/src/*`.
- **Expo:** Metro `watchFolders: [path.resolve(__dirname, "../../packages")]` plus the same tsconfig path.
- **Fallback, if Metro resolution is awkward:** copy the folder into `apps/mobile/src/sync/core` with a script, and keep a hash-equality test. This follows the repo's existing `mobile-client-contract` pattern.

### B.4.2 Store shape and reducer

```ts
// reducer.ts
export type Row = { ver: number; at: string; value: unknown | null };   // value null => tombstone
export type Tables = { [T in SyncEntityType]?: Record<string, Row> };
export type BaseState = { stream: string; epoch: number; seq: string; tables: Tables };

export type PendingCommand = {
  id: string;                         // also the Idempotency-Key; reused on every retry
  type: CommandType;
  entity: { t: SyncEntityType; id: string };
  args: Record<string, unknown>;
  baseVersion?: number;
  createdAt: number;                  // device clock: local expiry only, never ordering
  expiresAt: number;
  state: "queued" | "inflight" | "rejected";
  error?: { code: string; message: string };
};

export type SyncState = { base: BaseState; pending: PendingCommand[]; transport: TransportState };

export class ResyncRequired extends Error {}

export const cmpSeq = (a: string, b: string) =>
  a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0;   // no BigInt needed

export function applyEvents(state: BaseState, events: WireEvent[]): BaseState {
  let { seq, tables } = state;
  for (const ev of events) {
    if (ev.s !== state.stream) continue;
    if (ev.e !== state.epoch) throw new ResyncRequired("epoch_changed");
    if (cmpSeq(ev.q, seq) <= 0) continue;               // duplicate or replay: already applied
    seq = ev.q;
    const table = tables[ev.t] ?? {};
    const current = table[ev.id];
    if (current && current.ver >= ev.ver) continue;     // stale version (e.g. after a newer snapshot page)
    tables = { ...tables, [ev.t]: { ...table, [ev.id]: { ver: ev.ver, at: ev.at, value: ev.op === "delete" ? null : ev.d } } };
  }
  return seq === state.seq && tables === state.tables ? state : { ...state, seq, tables };
}

export function applySnapshot(state: BaseState, snap: { cursor: string; entities: Partial<Record<SyncEntityType, Array<{ id: string } & Row>>> }): BaseState {
  const [epoch, seq] = snap.cursor.split(".");
  const replaced: Tables = {};
  for (const [type, rows] of Object.entries(snap.entities)) {
    replaced[type as SyncEntityType] = Object.fromEntries((rows ?? []).map(({ id, ...row }) => [id, row]));
  }
  return { stream: state.stream, epoch: Number(epoch), seq, tables: { ...state.tables, ...replaced } };
}

/** Server state with pending commands folded on top. Pure; recomputed only when state changes. */
export function selectView(state: SyncState): Tables {
  let tables = state.base.tables;
  for (const cmd of state.pending) {
    if (cmd.state === "rejected") continue;
    tables = optimistic[cmd.type]?.(tables, cmd) ?? tables;
  }
  return tables;
}

export const optimistic: Partial<Record<CommandType, (t: Tables, c: PendingCommand) => Tables>> = {
  "order.advance": (t, c) => patchValue(t, "order", c.entity.id, (o: OrderDto) => ({ ...o, status: c.args.to as OrderDto["status"] })),
  "menu.setAvailability": (t, c) => patchValue(t, "menuItem", c.entity.id, (m: MenuItemDto) => ({ ...m, isAvailable: Boolean(c.args.available) }))
};
```

**How results update the state:**
- An HTTP `applied` or `replayed` result applies the returned DTO with the same version rule and removes the pending command.
- `conflict` or `rejected` marks it rejected. The base is untouched, so the optimistic row disappears and the error shows.
- A network error leaves offline-eligible commands `queued`. Any other command is marked "Not sent".
- An incoming event with `cmd === pending.id` also removes the pending command.
- The transport groups incoming events by `changeId` and flushes them about once per frame. An order, its payment and its appointment therefore change in one render.

### B.4.3 Transports, reconnection and backoff

| Situation | Transport |
|---|---|
| Web | `EventSource` (same-origin cookie; automatic reconnect with `Last-Event-ID`). One tab per browser holds the stream: `navigator.locks.request("vyapaarsync:"+stream, …)` elects a leader and `BroadcastChannel` relays events to the other tabs (the `client-event-listeners` deduplication idea, across tabs). Commands may be sent from any tab. |
| Expo in the foreground | `fetch` from `expo/fetch`, which supports streaming bodies since SDK 52 (the app is on SDK 57), parsed by `sse.ts`. The `Authorization: Bearer` header and `Last-Event-ID` are set by hand. |
| Expo returning to the foreground | One `changes` call to catch up, then streaming. |
| Expo in the background | No connection. An optional OS background task calls `changes?wait=0`. For "new order" alerts while the app is closed, send an Expo push notification from the `push.new_order` outbox topic (out of scope here), then catch up on open. |
| Repeated stream failures | Fall back to `changes?wait=20` long-poll for 10 minutes, then try streaming again. |

The Expo transport, in `transports/fetch-stream.ts`:

```ts
import { fetch as expoFetch } from "expo/fetch";
import { parseSse } from "../sse";

export function fetchStreamTransport(getToken: (forceRefresh?: boolean) => Promise<string | null>): TransportFactory {
  return (url, cursor, h) => {
    const controller = new AbortController();
    let lastId = cursor;
    void (async () => {
      try {
        const token = await getToken();
        const res = await expoFetch(url, {
          headers: { Accept: "text/event-stream", "Last-Event-ID": lastId, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          signal: controller.signal
        });
        if (res.status === 401 || res.status === 403) return h.onClose({ reason: "auth", status: res.status });
        if (!res.ok || !res.body) return h.onClose({ reason: "error", status: res.status });
        h.onOpen();
        for await (const frame of parseSse(res.body)) {
          if (frame.id) lastId = frame.id;
          switch (frame.event) {
            case "change": h.onEvents([JSON.parse(frame.data) as WireEvent]); break;
            case "cursor": h.onCursor(lastId); break;
            case "hb": h.onHeartbeat(); break;
            case "resync": return h.onResync(JSON.parse(frame.data).reason);
            case "rotate": return h.onClose({ reason: "rotate" });
          }
        }
        h.onClose({ reason: "closed" });
      } catch {
        if (!controller.signal.aborted) h.onClose({ reason: "error" });
      }
    })();
    return { close: () => controller.abort() };
  };
}

// sse.ts: the server emits LF only, so CRLF handling is reduced to stripping a trailing "\r"
export async function* parseSse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", event = "message", id: string | undefined, data: string[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).replace(/\r$/, "");
      buffer = buffer.slice(nl + 1);
      if (line === "") {
        if (data.length || id !== undefined) yield { id, event, data: data.join("\n") };
        event = "message"; data = []; id = undefined;
        continue;
      }
      if (line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      const val = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "data") data.push(val); else if (field === "event") event = val; else if (field === "id") id = val;
    }
  }
}
```

**Reconnection policy**, in `client.ts`:

```ts
export const backoffDelay = (attempt: number, baseMs = 500, capMs = 30_000) =>
  Math.floor(Math.random() * Math.min(capMs, baseMs * 2 ** attempt));   // full jitter
```

| Trigger | Action |
|---|---|
| `rotate` | Reconnect at once. Web: EventSource does this itself after `retry: 1000`. |
| Error, or no frame for 25 s | Increase the attempt count, wait `backoffDelay(attempt)`, and set status to "reconnecting" or "offline" with a countdown. |
| 30 s of healthy stream | Reset the attempt count. |
| `online` event, `visibilitychange` to visible, AppState `active` | Cancel the remaining backoff and reconnect now. |
| 401 | Mobile: refresh the token once, then reconnect. Web: check `/api/auth/session`; if signed out, stop and wipe. |
| 403 | Stop and wipe local data for the stream (F21). |
| `resync` | Close the transport, take a snapshot, reconnect with the new cursor. |
| 429 | Honour `retryAfterMs`. |

Web caveat: `EventSource` never exposes HTTP status codes. When it reaches `CLOSED`, the client makes one `changes` call to learn the status (401, 403 or 429) before choosing an action.

### B.4.4 Persistence

```ts
export interface SyncPersistence {
  load(stream: string): Promise<{ base: BaseState; pending: PendingCommand[] } | null>;
  /** Atomic: entities, cursor and pending queue in ONE transaction, so the cursor never runs ahead of the data. */
  save(stream: string, change: { upserts: Array<[SyncEntityType, string, Row]>; deletes: Array<[SyncEntityType, string]>;
                                 seq: string; epoch: number; pending: PendingCommand[] }): Promise<void>;
  clear(stream?: string): Promise<void>;
}
```

| | Web: IndexedDB | Expo: `expo-sqlite` |
|---|---|---|
| Storage | Database `vyapaarsync-v1` with stores `meta` (`stream`, `epoch`, `seq`, `schemaVersion`), `entities` (key `[stream,type,id]`) and `pending`. | Tables `meta(stream PK, epoch, seq, schema)`, `entities(stream, type, id, ver, json, PRIMARY KEY(stream,type,id))`, `pending(id PK, stream, json, created_at)`. |
| Writes | Changed rows are batched every 500 ms or at idle (`requestIdleCallback`, per the `js-request-idle-callback` rule) inside a single read-write transaction over all three stores. | `withTransactionAsync`. |
| Notes | If the database cannot be opened (Safari private mode, quota), run in memory-only mode: no offline queue, and the UI says so. | AsyncStorage (already installed) is fine for `meta` and `pending`, but its default size cap on Android makes it a poor fit for entity tables. |

**Hygiene on every platform:**
- Key the store by `userId` plus stream.
- Wipe it on logout, on a user switch and on a 403.
- Prune terminal orders older than 48 h and personal data older than 7 days.
- On shared shop tablets, offer "Don't keep data on this device".
- Version the schema (the `client-localstorage-schema` rule) and drop the store on a mismatch. A fresh snapshot is cheap.

### B.4.5 React binding (web and Expo share it)

```tsx
"use client";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

const SyncContext = createContext<SyncClient | null>(null);

export function SyncProvider({ client, children }: { client: SyncClient; children: ReactNode }) {
  useEffect(() => client.start(), [client]);   // start() returns stop(); create the client once per app load (advanced-init-once)
  return <SyncContext.Provider value={client}>{children}</SyncContext.Provider>;
}

export function useSyncSelector<T>(selector: (view: SyncView) => T, isEqual: (a: T, b: T) => boolean = Object.is): T {
  const client = useContext(SyncContext);
  if (!client) throw new Error("useSyncSelector must be used inside <SyncProvider>");
  const memo = useRef<{ view: SyncView; value: T } | null>(null);
  const getSnapshot = () => {
    const view = client.store.getView();                // same object until the state changes
    const prev = memo.current;
    if (prev && prev.view === view) return prev.value;
    const value = selector(view);
    memo.current = { view, value: prev && isEqual(prev.value, value) ? prev.value : value };
    return memo.current.value;
  };
  return useSyncExternalStore(client.store.subscribe, getSnapshot, getSnapshot);
}
```

Usage on the new orders board:

```tsx
import { useDeferredValue, ViewTransition } from "react";

const selectActiveOrders = (v: SyncView) => activeOrders(v.tables.order);   // module-level, memoised on table identity

export function OrdersBoard() {
  const orders = useSyncSelector(selectActiveOrders, shallowEqualById);
  const shown = useDeferredValue(orders);              // the deferred render is a Transition, so new rows can animate
  return (
    <>
      <SyncStatusPill />
      {shown.map((o) => (
        <ViewTransition key={o.id} enter="slide-up" exit="fade-out" default="none">
          <OrderCard order={o} />
        </ViewTransition>
      ))}
    </>
  );
}
```

Notes on the binding:
- `useSyncExternalStore` updates are always synchronous. Do not try to wrap remote events in `startTransition`. Use `useDeferredValue` for heavy lists, which also activates `<ViewTransition>` (per the `react-view-transitions` skill).
- `default="none"` keeps background revalidation silent. Only arrivals and removals animate.
- Status badges and counts read the immediate, non-deferred value.
- Hydration: the RSC page fetches the initial snapshot on the server, projected for the role and passing only the fields the client needs (`server-serialization`). The client is created with that snapshot, so `getServerSnapshot` equals `getSnapshot` and hydration cannot mismatch.

### B.4.6 Showing "live", "syncing" and "offline"

```ts
export type SyncUiStatus =
  | { kind: "live" }
  | { kind: "syncing"; queued: number }
  | { kind: "reconnecting"; queued: number }
  | { kind: "offline"; retryInMs: number | null; queued: number }
  | { kind: "signed-out" };

export function deriveStatus(t: TransportState, now: number): SyncUiStatus {
  if (t.auth === "signed-out") return { kind: "signed-out" };
  if (!t.online || t.phase === "closed") return { kind: "offline", retryInMs: t.nextRetryAt ? Math.max(0, t.nextRetryAt - now) : null, queued: t.queued };
  if (t.phase === "connecting" || (t.lastFrameAt !== null && now - t.lastFrameAt > 25_000)) return { kind: "reconnecting", queued: t.queued };
  if (t.backlog || t.snapshotLoading || t.inflight > 0 || t.queued > 0) return { kind: "syncing", queued: t.queued };
  return { kind: "live" };
}
```

| Status | Pill | Copy |
|---|---|---|
| live | green dot | "Live" |
| syncing | amber spinner | "Syncing…" or "Sending 2 changes…" |
| reconnecting | amber, pulsing | "Reconnecting…" |
| offline | grey | "Offline · retrying in 12 s · 2 changes will be sent" |

**Row badges:**
- "Pending" on optimistic rows.
- "Not saved — tap to review" on rejected commands, showing the server's reason.
- Commands that are not offline-eligible are disabled while offline, with the reason in a tooltip ("Refunds need a connection").

**Behaviour:**
- A 5 s ticker re-derives time-based states.
- Announce changes through `role="status" aria-live="polite"`, debounced by 2 s so a flapping connection is not read out repeatedly.
- The Expo header uses the same component logic.

## B.5 Failure modes and test plan

### B.5.1 Failure modes

| # | Failure | Detection | Handling | Outcome |
|---|---|---|---|---|
| F1 | Network drops mid-stream (web) | EventSource error while `CONNECTING` | The browser reconnects with `Last-Event-ID`; the server resumes at seq+1 | Nothing lost or applied twice |
| F2 | Network drops (Expo) | Fetch throws or the body ends | Jittered backoff. Reconnect with the stored cursor. On AppState `active`, reconnect now. | Same |
| F3 | Serverless timeout or instance recycled | Stream ends without `rotate` | Treated as F1. The 25 s budget, well under `maxDuration`, avoids it in normal running. | Same |
| F4 | Writer transaction rolls back | — | Events are in the same transaction, so they roll back too | No phantom events |
| F5 | Writer commits but its notification is lost (listen mode) | — | 10 s safety poll. `NOTIFY` is only a hint. | At most 10 s late |
| F6 | Concurrent writers on one business | — | The counter-row lock makes seq order equal commit order | `seq > cursor` never skips |
| F7 | Cursor older than retention, or epoch bumped | Server compares with `minSeq` and `epoch` | `resync`, then a snapshot consistent with its cursor, then resume | State fully restored |
| F8 | Duplicate delivery (reconnect overlap, tabs, replays) | `seq ≤ cursor` | Ignored | Idempotent |
| F9 | HTTP response and stream event race | `ver`, plus `cmd` ID | Higher version wins. The pending command is removed by whichever arrives first. | No flicker back |
| F10 | Double tap, retry, or timeout after commit | Same idempotency key | First commits. The retry replays the stored response. | One order, one coupon redemption |
| F11 | Two devices accept the same order | Status compare-and-set | Second gets `already` (same intent) or 409 with the current DTO | No double transition |
| F12 | Two devices edit the same menu item | `baseVersion` compare-and-set | 409 plus the server DTO, then automatic rebase or a merge prompt | No silent overwrite |
| F13 | Offline queue flushes a stale command | Server state machine | 409. Command marked rejected and the user is told. Never retried automatically. | Server state wins |
| F14 | Duplicate payment webhook | `WebhookEvent` unique key plus status compare-and-set | No-op 200 | One completion, one wallet credit |
| F15 | Webhooks out of order (FAILED after SUCCESS) | Status compare-and-set (only `PENDING` moves to FAILED) | Ignored | Correct final state |
| F16 | Payment completes while a cancel is running | `FOR UPDATE` re-read in the cancel transaction (A2 fix) | Refund through an outbox job. REFUNDED only with a provider refund ID. | Money consistent |
| F17 | Partial payment or wrong amount | Paise comparison | Not marked paid. Audit row plus a `payment` review event to owner and admin. | No false "paid" |
| F18 | Outbox dispatcher crashes mid-job | Lease expires | Reclaimed. The effect is idempotent through `dedupeKey` and the provider idempotency key. | At-least-once effects, no duplicates at the provider |
| F19 | Client clock is wrong | — | Never used for ordering. Server `at` times only. Local clock used only for queue expiry, corrected by the offset estimated from the `Date` header. | Correct order |
| F20 | Server instances disagree on time | — | Ordering is by seq. Timestamps are informational. | Correct order |
| F21 | Access revoked mid-stream (staff removed, password changed) | Re-authentication on every reconnect (≤ 25 s) | 401 or 403, then the client stops and wipes the stream | Revocation takes effect within 25 s |
| F22 | Database restored from backup or failed over to an older state | Runbook | Bump every `SyncStream.epoch`; all clients resync | No impossible future cursors |
| F23 | Protocol change on deploy | `v` field and `426` | Unknown entity types are ignored. A major version change prompts a reload or app update. | Old apps degrade safely |
| F24 | Event the client cannot parse | try/catch per event | Skip and report; after 3 in a row, resync | Client never stuck |
| F25 | Storage unavailable | Persistence open or save fails | Memory-only mode, shown in the UI | Works without the offline queue |
| F26 | Thundering herd after an outage | — | Full-jitter backoff, server `retry:`, 429 with `retryAfterMs` | Recovers without overload |
| F27 | Hot stream (lock contention) | Lock-wait metric on `SyncStream` | One `recordChanges` per transaction; alert if p95 exceeds 50 ms | Latency bounded |
| F28 | `SyncEvent` growth | Row-count metric | Daily pruning raises `minSeq` | Table size bounded |

### B.5.2 Test plan

These use the existing runner (`node --import tsx --test …`) and the app's `jest`. Every listed tool has a permissive licence (Appendix).

**Unit tests (no database):**

| # | Test |
|---|---|
| U1 | `reducer`: in-order apply; duplicates ignored; an older version after a newer one ignored; a tombstone blocks resurrection by an older upsert; an epoch change throws `ResyncRequired`; a snapshot replaces only its own entity types and keeps pending commands. |
| U2 | Property test with `fast-check`: random permutations of an event log with duplicates, applied in any batching and in seq order, reach the same final state. Version-only ordering converges too. |
| U3 | Optimistic overlay: a pending command is acknowledged by its HTTP result, or by a stream event with a matching `cmd`. A rejection rolls back with no change to the base. Expiry marks the command rejected. |
| U4 | Idempotency (pure parts): same key and same body replays an identical result; same key with a different body gives `IDEMPOTENCY_KEY_REUSED`; keys are scoped per principal. `canonicalJson` ignores key order. |
| U5 | Projection: snapshot tests per role. Kitchen and delivery staff never receive `payment`, `customer`, `coupon`, `staff`, `businessPayout` or `walletSummary`. No DTO contains `payoutBankAccountNumber`. Delivery staff see the phone and address only for delivery and on-site service orders. |
| U6 | `parseSse`: frames split across chunk boundaries, multi-line `data`, comments, `id`-only frames, trailing `\r`. |
| U7 | `backoffDelay` bounds. `deriveStatus` truth table. |
| U8 | Money: paise conversion and GST line rounding, covering 18.405 → 18.41, 0.1 + 0.2, and coupon caps (fixes A20). |
| U9 | Writers are enforced: a source-scan test fails if `app/api/**` calls `prisma.<model>.(create\|update\|upsert\|delete)*` directly for the synced models, instead of going through `lib/domain/**`. |

**Integration tests** (real Postgres in CI: `postgres:16` via Docker or `testcontainers`; the Supabase local stack also works):

| # | Test |
|---|---|
| I1 | **Ordering under concurrency.** 50 concurrent writers on one business stream, each sleeping a random 0–200 ms before commit, while a reader polls `seq > cursor` in a loop. Assert: seqs are gap-free, the reader saw every event exactly once, and seq order equals commit order (each event's `occurredAt` from `clock_timestamp()` at commit is non-decreasing). |
| I2 | **Rollback.** Throw after `recordChanges`; there is no event and the counter is unchanged. |
| I3 | **Resume.** Run an SSE client against the route handler and cut the connection at random byte offsets 200 times, reconnecting with `Last-Event-ID`. The applied set equals the server log. |
| I4 | **Retention.** Prune, then an old cursor gets `resync`; the snapshot cursor resumes with no gap. |
| I5 | **Snapshot consistency.** Take a snapshot while writers run. Snapshot plus events after its cursor equals the final database state. |
| I6 | **Idempotency concurrency.** `Promise.all` of 10 identical `POST /api/orders` with one key gives one order, one coupon redemption and 10 identical bodies (9 marked `Idempotent-Replayed`). |
| I7 | **Payments.** Duplicate and out-of-order Cashfree webhooks. The cancel-while-paying interleaving (A2): a fake Cashfree that delays `terminate` while the success webhook commits; assert REFUNDED only with a refund ID and a `cashfree.refund` job queued. |
| I8 | **Authorisation.** Kitchen staff cannot open payment entities; a customer cannot open `b:`; another business's `b:` is refused; the anonymous order stream shows one order and no email or address; access ends within one rotation after staff removal. |
| I9 | **Outbox.** Kill the dispatcher mid-job; the lease expires and the job is retried; the provider fake sees one request per `dedupeKey`. |

**Soak and chaos test** (staging deployment and its database, 24 h):

- **Load:** 200 businesses, each with 5 staff browser tabs, 2 Expo clients and 3 anonymous order trackers. Each business gets 2 orders per minute plus their status transitions, 1 menu toggle every 5 minutes, and random edit conflicts.
- **Clients:** Node clients built on `undici`, plus `autocannon` for command load.
- **Network faults:** `toxiproxy` injects latency, bandwidth caps and connection resets.
- **Chaos:** `pg_terminate_backend` on random connections; an epoch bump at hour 12.
- **Assertions:**
  - Every client's log of applied events equals the server log for its projection: zero lost, zero applied twice.
  - Commit-to-render p95 under 2 s in Vercel mode, under 300 ms in listen mode.
  - No DEAD outbox jobs.
  - `SyncEvent` size flat after pruning.
  - Database CPU and connections, and function duration and cost, recorded against a budget.
- **Device test:** a scripted Expo build cycles airplane mode on and off over 2 hours while accepting orders offline. Expected: every queued accept either lands or is rejected with a reason; none is lost or duplicated.

## B.6 What may be technically novel

The building blocks are prior art: transactional outbox and change data capture (for example Debezium), SSE resume with `Last-Event-ID`, idempotency keys (for example Stripe), and client sync engines (for example Replicache, ElectricSQL, Firebase, Supabase Realtime). Any claim must rest on a specific combination and its **technical effect**, not on "software". In India, computer programmes "per se" are excluded (Patents Act, section 3(k)), so claims should be framed as a system that produces a measurable technical result.

Candidate contributions, to be checked by a patent attorney with a prior-art search:

1. **Ordered, resumable change delivery where neither replication nor `LISTEN` is available.**
   - *Mechanism:* sequence numbers are allocated through a per-tenant counter row that is the *last* lock taken before commit.
   - *Effect:* gap-free, commit-ordered per-tenant sequences. A plain indexed range read (`seq > cursor`) is then loss-free, with no logical replication slot, no global serialisation, and no listener connection. That delivers exactly-once-observable ordered updates from serverless functions behind a transaction-mode connection pooler.
   - *Measurable:* zero lost events under concurrent writers (test I1). Database work of one primary-key read per instance per tick, independent of connected clients.
2. **Stateless stream rotation.**
   - *Mechanism:* short-lived push connections end themselves before the platform's execution limit. The resume position lives only in the client-held cursor.
   - *Effect:* a continuous real-time channel across horizontally scaled, scale-to-zero servers with no sticky sessions or connection registry. Authorisation is re-evaluated at every rotation, which bounds revocation latency by the rotation period.
3. **Store once, project per role at read time, with leak-free filtering.**
   - *Mechanism:* events are stored once as a staff post-image and projected per role on read. Filtered events advance the cursor through batched cursor frames.
   - *Effect:* role-based minimisation without per-role logs, and observers cannot infer the stream's activity rate.
4. **An offline command queue gated by a declared classification.**
   - *Mechanism:* each command type is classified by reversibility and money impact, and that drives offline eligibility, expiry and retry. Retries reuse the same idempotency key, and the server state machine applies compare-and-set.
   - *Effect:* duplicate monetary side effects are provably impossible under arbitrary retry or replay, while non-monetary work continues offline.

Practical points:
- Record invention dates now.
- Do **not** publish this design (blog, conference, public repository) before an attorney advises. Public disclosure can become prior art against your own filing.

## B.7 Migration plan from the current live-sync

Every step can ship on its own and be rolled back with an environment flag. Schema changes are additive until step 7.

| Step | Change | Rollback |
|---|---|---|
| 0 | **Hotfixes independent of sync:** A2 (cancel/refund), A1 (customer linking and portal), A3 (bank-detail projection, a small change to `mapDashboardBusiness`), A4 and A5 (webhook and demo guards), A6 (web idempotency on `POST /api/orders` using the existing hash pattern), A8 (refund permission). | Each is a separate PR. |
| 1 | **Additive migration:** `SyncStream`, `SyncEvent`, `OutboxJob`, `IdempotencyRecord`, `WebhookEvent`, `ConsentEvent`; `version` columns; `Customer.userId`, `Customer.updatedAt`, `MenuCategory.updatedAt`; indexes. No behaviour change. | Drop the tables. |
| 2 | **Writers behind `SYNC_WRITE=on`.** Order create, order status, payment completion and failure, and cancellation go through `lib/domain/**` with `recordChanges`. The old triggers still fire (dual-run). An hourly drift check compares each entity's `version` and status with its latest event. | Flag off. Events are inert. |
| 3 | **All remaining writers** from B.1.4, plus the outbox dispatcher and sweeper cron. Move WhatsApp, email and Cashfree side effects to outbox topics. Turn on test U9. | Flag per domain. |
| 4 | **Read path:** `/api/sync/v1/{snapshot,stream,changes,commands}` plus the core client. The **new UI uses only VyapaarSync**. The old UI keeps `hooks/use-live-sync.ts`; both coexist. | Hide the new UI. |
| 5 | **Mobile:** the business orders tab uses the sync client. Start with `changes?wait=20` polling, then move to `expo/fetch` streaming. This fixes L8 on day one. | App config flag. |
| 6 | **Customer pages:** `/user/*` on the `u:` stream, and the public order page on the anonymous order stream. Remove the `router.refresh()` pings (fixes L10). | Flag. |
| 7 | **Remove the old path:** `liveStream`, the `?stream=1` modes of `/api/dashboard/live`, `/api/user/live`, `/api/admin/live` and `/api/orders/[publicToken]`, plus `hooks/use-live-sync.ts` and `lib/postgres-live-events.ts`. A migration drops the `bhojzo_live_notify` triggers and function. Remove `LIVE_DATABASE_URL`. | Re-apply the old migration from git if ever needed. |
| 8 | **Optional:** a long-running "sync gateway" with `SYNC_TRANSPORT=listen` for sub-300 ms latency. It serves only `/api/sync/v1/*` and needs its own TLS-verified `LISTEN` connection. | Point clients back to Vercel. |

---

## Appendix: dependencies, licences, open questions

**Dependencies.** The design needs **no new server runtime dependency**: it uses Postgres, Prisma (Apache-2.0), `pg` (MIT), zod (MIT) and Web Streams.

| Where | What | Licence |
|---|---|---|
| Web client | Platform APIs only: `EventSource`, IndexedDB, Web Locks, `BroadcastChannel` | — |
| Expo app | `expo/fetch` (part of `expo`) | MIT |
| Expo app (optional) | `expo-sqlite` | MIT |
| Expo app (optional) | `@react-native-community/netinfo` | MIT |
| Tests | `fast-check`, `testcontainers`, `autocannon`, `undici`, `toxiproxy` | MIT |

k6 was deliberately not chosen: it is AGPL-3.0, which conflicts with the permissive-licence rule.

**Open questions for the owner:**
1. Are the pilot merchants GST-registered, and at what rates? This decides the A7 fix and invoice formats.
2. Will any demo or staging deployment ever hold live Cashfree *payout* credentials? A5 must be fixed before that happens.
3. Is a long-running host planned? If not, Vercel mode alone meets the "under 2 s" target.
4. What retention periods should counsel sign off for each data class (A18)? Security logs need at least one year under the DPDP Rules 2025.
5. Should a no-show refund the customer (A13)? The two current code paths disagree.

**Sources for external facts:**
- DPDP Rules 2025: notified 14 November 2025; core obligations apply after 18 months; one-year log retention. [India Briefing summary](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html).
- `expo/fetch` streaming since SDK 52. [Fusic tech blog](https://tech.fusic.co.jp/posts/expo-streaming-fetch-api).
- PostgreSQL `NOTIFY` queue behaviour, CGST Act section 32 and CGST Rule 46(b): from the PostgreSQL documentation and the statutes. Confirm the GST points with a chartered accountant.
