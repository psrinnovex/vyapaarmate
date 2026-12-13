# How money reaches shops

**Date:** 27 Nov 2026 · **Builds on:** `ceo-brief.md` (this updates its Easy Split advice) and `pricing-model.md` · **Status:** decision draft, not legal advice.

## Decision
- **Primary flow: pay the shop directly.**
  - Each order gets a UPI link (on a phone) or a dynamic QR code (on a counter or computer) for the shop's **own business UPI ID**, with the amount and order number filled in.
  - Money lands in the shop's bank in seconds, and small merchants pay 0%.
  - The shop taps "Received" after its own bank or soundbox alert. The order then shows **"Confirmed by shop"**, never "Paid".
  - Cash is recorded the same way.
- **Opt-in "auto-confirm" lane (every plan, decided 13 Dec 2026):** the shop opens **its own Cashfree account** directly with Cashfree and pastes its own API keys in Getting paid. VyapaarMate holds no gateway account or partner key for the shops' money. The gateway verifies each payment, refunds go back automatically through the shop's account, and the shop pays Cashfree's fee directly.
- **Fallback while a shop's UPI ID or Cashfree KYC is not yet verified:** "Pay at counter" (cash or the shop's existing QR). Orders still flow, and nothing is marked paid by us.
- **Never:**
  - a PSHR wallet or payouts;
  - Easy Split or Razorpay Route with PSHR as the gateway's merchant;
  - our fee taken out of a shop's sales.

**Why:** this costs the shop the least, gives customers a familiar UPI experience, and keeps PSHR out of the money. That is the safest position under RBI rules and for GST.

## 1. The options compared

| Option | Fee to shop | Money reaches shop | KYC for a tiny shop | Refunds and chargebacks | Our role and risk |
|---|---|---|---|---|---|
| **(a) Cashfree Easy Split** (PSHR is the merchant; Cashfree pays out to vendors) | 1.95% + GST, plus 0.20–0.25% per split ([Cashfree](https://www.cashfree.com/payment-gateway-charges/)) | T+2 for vendors ([Cashfree FAQ](https://www.cashfree.com/docs/payments/split/faq)) | Vendor details collected through us | **PSHR is merchant of record**, so we own disputes | Looks like a marketplace: GST e-commerce operator and E-Commerce Rules exposure. **Reject.** |
| **(b) Shop's own Cashfree account** (the shop's own keys) | 0% on the first ₹20 lakh for merchants new after 21 Jul 2026, until 31 Mar 2027; then 1.95% + GST ([Cashfree](https://www.cashfree.com/payment-gateway-charges/)) | T+1 guaranteed during the offer; instant for 0.30% (same source) | PAN, Aadhaar, bank account; GSTIN optional ([Cashfree onboarding](https://www.cashfree.com/docs/partners/embedded/embedded-merchant-onboarding)) | Shop owns them, through Cashfree | Software only. **Auto-confirm lane.** |
| **(c) Direct UPI to the shop's own UPI ID** | 0% today. NPCI's planned fee spares payments up to ₹2,000 and small merchants receiving up to ₹1 lakh a month by QR ([PayU](https://payu.in/blog/upi-mdr-2026-what-the-new-charge-means-for-businesses/)) | Instant | None from us; the shop's bank already did KYC | Shop refunds by UPI; banks reverse failed debits | Software only, no funds handled. **Primary.** |
| **(d1) Razorpay standard / Route** | 2% + GST, UPI included; a new-merchant offer gives 0% up to ₹5 lakh or 90 days, plus a ₹199 KYC fee ([Razorpay](https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/)) | T+2 (same source) | Route needs a turnover threshold and compliance proofs ([Route docs](https://razorpay.com/docs/payments/route/)) | Platform model, same issue as (a) | Fallback gateway only |
| **(d2) PhonePe PG** | Says UPI is zero-MDR and free for many small merchants; no fixed small-merchant rate published ([PhonePe](https://business.phonepe.com/articles/payment-gateway-charges-in-india-complete-mdr-and-fee-breakdown)) | UPI "instant… per your gateway agreement"; cards T+1 to T+3 (same source) | Gateway KYC | Shop, through PhonePe | Ask for a quote. A strong alternative for (b). |
| **(d3) PayU, Juspay** | PayU is fully RBI-authorised ([Inc42](https://inc42.com/buzz/payu-receives-rbi-approval-to-operate-as-online-offline-and-cross-border-payment-aggregator)); no public small-merchant pricing found for either | – | – | – | Not needed at our size |
| **(e) Cash** | 0% | Instant | None | Shop | Recorded only. No delivery in release 1, so no cash on delivery. |

**What this means for a shop selling ₹1 lakh a month online:**
- Direct UPI costs ₹0.
- Cashfree costs ₹0 during its offer, then about ₹2,301 a month (1.95% plus GST).
- Razorpay costs about ₹2,360 a month after its offer.

Those gateway fees are 10 times our Growth plan. That is why direct UPI is the default.

## 2. How we verify direct UPI (honestly)
We cannot see the shop's bank: no public API links us to its UPI app or soundbox, and NPCI's shared soundbox system is still being built ([Inc42](https://inc42.com/buzz/npci-to-roll-out-unified-soundbox-infrastructure-for-merchants-report/)). So:
1. **At set-up:** the owner pays ₹1 to their UPI ID from our checkout and confirms the name shown matches the shop.
2. **Per order:** the link carries the amount and order number. The customer may add the UTR (transaction reference). The shop taps "Received" on B26 or B17.
3. **At close of day (B37):** an optional statement upload. We match amount, time and UTR, and flag gaps.
4. **Never:** read the shop's SMS or notifications, scrape bank apps, or accept a customer's screenshot as proof.

## 3. Customer experience
- **Paying:** one "Pay with any UPI app" button on a phone; a QR code on a computer or the B47 standee.
- **Failed payments:** banks must reverse a failed UPI debit within T+1 days, or within T+5 if the merchant never received confirmation. They owe ₹100 a day for each day of delay ([RBI TAT circular](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693&Mode=0)).
- **Refunds:**
  - Auto-confirm lane: refunds go back to the original payment method through the gateway ([RBI PA Directions](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)).
  - Direct UPI: the shop sends the refund by UPI, and we record its UTR and message the customer.

## 4. Shop experience

| | Direct UPI (default) | Auto-confirm (own Cashfree, any plan) |
|---|---|---|
| Money in bank | Seconds | T+1 during the Cashfree offer; instant for 0.30% |
| Fees | 0% | 0% up to ₹20 lakh until 31 Mar 2027, then 1.95% + GST |
| Documents | A business UPI ID from their bank or payment app | PAN, Aadhaar, bank account. Shops with turnover up to ₹40 lakh can use RBI's simple path: PAN or Form 60, a contact-point visit, one official ID ([RBI PA Directions](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)) |
| GST registration | Not needed | Not needed |
| Effort | One tap to confirm each payment | None |

## 5. PSHR revenue from the payment flow
- **Default: none.** We take no fee at source, hold no float and add no markup. Our income is the flat SaaS fee, invoiced separately.
- **Later, if any:** a disclosed referral share from the gateway for shops that choose the auto-confirm lane ([Cashfree partner programme](https://www.cashfree.com/partner-program/)). Never for clinics, because NMC bars payments linked to patient procurement ([Medical Dialogues](https://medicaldialogues.in/health-news/nmc/nmc-issues-ethical-advertising-public-communication-guidelines-for-doctors-hospitals-details-180731)).

## 6. The RBI line
- **Payment aggregator:** an entity that collects customer payments "and subsequently settles the collected funds to such merchants" needs RBI authorisation and an escrow account ([RBI PA Directions](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)). Our links and QRs only point to the shop's own UPI ID, so we stay outside.
- **PA-P (in-person payments):** firms doing only this had to apply by 31 Dec 2025 or wind up by 28 Feb 2026 (same source). Selling soundboxes or settling counter payments would put us in scope. **We won't.**
- **PA-CB (cross-border):** we take no foreign payments. We never store card data.

## 7. Who owns refunds and disputes

| Case | Owner | Our job |
|---|---|---|
| Failed UPI debit | The banks (RBI turnaround times) | Show "payment not received" |
| Refund on direct UPI | Shop | Record the UTR, tell the customer |
| Refund or chargeback on the auto-confirm lane | Shop, through Cashfree | Export order evidence for the dispute |
| Wrong item or service | Shop (seller of record) | Complaint ticket, grievance officer timelines |

## 8. What changes
- **Delete** the wallet ledger, payouts and the platform-fee path (`BusinessWalletEntry`, `BusinessPayout`, `platformFeeBps`) before any live payments.
- **Payment status labels:** "Confirmed by shop" (direct UPI or cash) and "Paid, verified by Cashfree" (auto-confirm lane) everywhere: B15, B16, B17, B26, receipts and WhatsApp texts.
- **Screens:** B04 captures and verifies the UPI ID, B47 shows the shop's own UPI ID and name, and B37 adds statement matching.
- **Every plan:** the owner pastes their own Cashfree keys; each payment names the shop's own webhook address. Get a PhonePe quote as the fallback gateway.
- **Ask counsel:** confirm in writing that per-order UPI links to a merchant's own UPI ID, with shop-confirmed status, are outside the PA and PA-P definitions.
