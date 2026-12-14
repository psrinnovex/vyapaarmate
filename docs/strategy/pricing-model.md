# VyapaarMate pricing model

**Date:** 27 Nov 2026 · **Builds on:** `ceo-brief.md` and `money-flow.md` · **Status:** decision draft. Prices are before 18% GST unless stated.

## Decision
- **Model:** freemium flat subscription. A **Free forever** plan, then **Growth at ₹199 a month** and **Pro at ₹499 a month**. An annual plan costs 10 months' price.
- **No extra charges:** 0% commission, no per-order fees and no setup fee. Shops pay Meta (WhatsApp) and their payment provider directly, at cost.
- **Launch:** the **Founding 100** shops get Pro free for three months. We take no payment details, and each shop moves back to Free unless it chooses to pay.
- **Why:** it is the cheapest honest offer in the market, it keeps us a software tool rather than a marketplace or payment aggregator, and it is the only model that works for clinics.
- **The catch:** low prices only pay off if we run lean. A small team breaks even at about 1,600 shops.

## 1. Who pays and what they can afford

| Segment | Monthly sales (estimate*) | Margin | Comfortable spend |
|---|---|---|---|
| Home tiffin centre | ₹70,000–₹2 lakh (30–60 meals a day at ₹80–₹120) | 10–20%* | ₹199–₹499 |
| Small restaurant or cloud kitchen | ₹3–10 lakh | EBITDA about 12% for cloud kitchens, about 8% dine-in ([Business Today](https://www.businesstoday.in/latest/corporate/story/cloud-kitchens-vs-dine-in-restaurants-which-business-model-is-making-more-money-540655-2026-07-03)) | ₹499 |
| Salon, 1–3 chairs | ₹1–3 lakh | 10–20%* | ₹199–₹499 |
| Kirana | ₹2–6 lakh | net "low single digits to low double digits" ([Accountune](https://accountune.com/kirana-store-profit-margin)) | ₹199 |
| Bakery | ₹1.5–5 lakh | 10–15%* | ₹199–₹499 |
| Clinic, 1–2 doctors | ₹1–4 lakh; consultations are GST-exempt ([Taxmann](https://www.taxmann.com/post/blog/gst-on-healthcare-services)) | 20–30%* | ₹199–₹499, flat only |

\*Our estimates; we found no reliable public source. Andhra Pradesh towns sit at the low end, Bengaluru at the high end. Rule of thumb: software should cost under 0.5% of sales.

## 2. Competitor prices now

| Tool | Price |
|---|---|
| Swiggy / Zomato | 18–26% commission ([YourStory](https://yourstory.com/2025/07/zomato-swiggy-vs-restaurants-online-food-delivery-ondc-rapido)) |
| Rapido Ownly | 0% commission, about 20,000 restaurants ([Business Today](https://www.businesstoday.in/latest/trends/story/no-platform-fees-20000-restaurants-rapidos-ownly-food-delivery-goes-live-within-the-main-app-545689-2026-07-28)) |
| Dukaan | free plus 4.99% per order; ₹299 a month plus 3.99% ([eChai](https://echai.ventures/d2c/r/dukaan-pricing--t5-d2c-r073)) |
| Instamojo | free plus 5% + ₹3 per order; ₹6,999 a year ([eChai](https://echai.ventures/d2c/r/instamojo-online-store-pricing--t5-d2c-r074)) |
| Vyapar | mobile free; desktop from about ₹3,399 a year ([ITforSME](https://www.itforsme.in/pricing/vyapar-india)) |
| Khatabook / OkCredit | free; ₹899 or ₹499 a year for premium ([KedarAI](https://thekedarai.pages.dev/articles/digital-billing-for-kirana-khatabook-vyapar-okcredit/)) |
| Petpooja | ₹12,000–₹40,000 per plan ([DineOpen](https://www.dineopen.com/blog/petpooja-pricing-plans-2026.html)) |
| DotPe | price on request ([DineOpen](https://www.dineopen.com/vs/dineopen-vs-dotpe)) |
| ONDC seller apps | e.g. MyStore ([PR Newswire](https://www.prnewswire.com/in/news-releases/storehippo-r-launches-mystore-buyer-and-seller-apps-for-ondc-892597267.html)); government TEAM incentives until FY27 ([ONDC](https://ondc.org/msme-team-scheme/)) |
| WhatsApp Business app, Google Business Profile | free ([WhatsApp](https://blog.whatsapp.com/introducing-the-whats-app-business-app?lang=en), [Google](https://www.google.co.in/business)) |
| Meta Verified for business | from ₹639 a month ([Meta](https://about.fb.com/news/2024/07/launching-meta-verified-subscription-plans-for-businesses-on-instagram-and-facebook-in-india/)) |

**What this means:** free tools set the floor. Dukaan's ₹299 plus 3.99% is the closest paid rival. Our Growth plan at ₹199 with 0% undercuts it at every order volume.

## 3. Our cost per shop per month

| Item | Low | High | Basis |
|---|---|---|---|
| Hosting share | ₹10 | ₹60 | ₹8,000–₹20,000 a month of infrastructure, our estimate from list prices: Vercel Pro $20 plus $20 per seat ([Vercel](https://vercel.com/docs/plans/pro-plan)), Supabase Pro from $25 ([Supabase](https://supabase.com/docs/pricing)). Spread over 200–1,000 shops |
| Our own WhatsApp alerts | ₹0 | ₹10 | ₹0.115 per utility message plus GST ([Free Press Journal](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1)). Shops' customer messages are billed to the shop, because Tech Providers cannot bill messaging ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview/)) |
| Login OTPs | ₹5 | ₹40 | 30–150 OTPs at ₹0.115–₹0.25 ([ProductGrowth](https://productgrowth.in/numbers/sms-otp-cost-india/)) |
| Collecting our fee | ₹3 | ₹13 | 1.95% on a one-time payment, or ₹7.5 + ₹5 per UPI AutoPay debit ([Cashfree](https://www.cashfree.com/payment-gateway-charges/)) |
| Support | ₹30 | ₹150 | 10–45 minutes at about ₹190 an hour (assumption) |
| Onboarding | ₹25 | ₹70 | ₹300–₹800 one-off, spread over 12 months (assumption) |
| **Paid shop total** | **₹73** | **₹343** | |
| **Free shop total** | **₹10** | **₹40** | |

The shop's own costs, paid directly:
- 300 orders with two updates each cost about ₹81 a month with Meta.
- 200 marketing messages cost about ₹204 (₹0.8631 each plus GST).
- Direct UPI costs 0%. Cashfree charges 0% on the first ₹20 lakh until 31 Mar 2027, then 1.95% ([Cashfree](https://www.cashfree.com/payment-gateway-charges/)).

## 4. Models compared

| Model | Verdict |
|---|---|
| Pure subscription tiers | **Core.** Predictable, and it keeps us a software tool. |
| Freemium (free forever, with limits) | **Yes.** No risk for shops, and it drives sign-ups. Free shops cost us ₹10–₹40 a month. |
| Per-order fee | **No.** Looks like a marketplace (GST e-commerce operator risk), and NMC bans fees tied to patients for clinics ([Medical Dialogues](https://medicaldialogues.in/health-news/nmc/nmc-issues-ethical-advertising-public-communication-guidelines-for-doctors-hospitals-details-180731)). |
| % of sales (GMV) | **No.** It is the aggregator image we compete against, and it pulls us toward handling money. |
| Payment margin | **Later, disclosed.** Only as a payment provider's referral share. We may never mark up fees. Not for clinics. |
| Setup fee | **No.** Today's ₹4,999–₹14,999 blocks adoption. Offer an optional assisted setup for ₹499. |
| Usage credits (WhatsApp packs) | **Later.** Needs Meta Solution Partner status. |
| Hardware (soundbox, printer, standee) | **Standee at cost only.** Soundboxes come from payment apps, e.g. PhonePe rents one for ₹125 a month ([PhonePe](https://cms.phonepe.com/en/mx/merchant-help/phonepe-smartspeaker/about-phonepe-smartspeaker/what-are-charges-applicable-phonepe-smartspeaker)). |
| Add-ons | **Yes, but few.** Extra outlet, extra seats or screens, assisted setup. |
| Annual prepay | **Yes.** Two months free. It brings cash up front and one collection instead of 12. |
| Free pilot for the first N shops | **Yes.** The Founding 100. |
| Referral credits | **Yes.** One free month for both shops when a referred shop pays. |
| Later revenue | **Upside only.** TEAM pays up to ₹2,500 + ₹5,000 + ₹5,000 per eligible firm until FY27 ([TEAM guidelines](https://cdnbbsr.s3waas.gov.in/s3f48c04ffab49ff0e5d1176244fdfb65c/uploads/2025/02/2025021116983708.pdf)). Lender referral fees must come from the lender, with LSP duties ([RBI](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12848)). |

## 5. Recommended plans

| | Free | Growth | Pro |
|---|---|---|---|
| Monthly | ₹0 | ₹199 (₹234.82 with GST) | ₹499 (₹588.82) |
| Annual | – | ₹1,990 (₹2,348.20) | ₹4,990 (₹5,888.20) |
| Orders or bookings a month | 100 | 1,500 | unlimited |
| Clinics | unlimited bookings; 1 doctor | unlimited; 2 doctors | unlimited; 5 doctors |
| Catalogue items | 50 | unlimited | unlimited |
| Phone-app seats (Manager, Service) | Owner only | Owner + 3 | Owner + 10 |
| Shared counter screens (Cashier, Receptionist, 4-digit PIN) | 1 | 1 | 3 |
| Kitchen wall tablets | – | 1 | 2 |
| Payments | direct UPI to the shop's bank, and cash | same | plus auto-confirm through the shop's own Cashfree account |
| WhatsApp | owner taps to send from their own WhatsApp | automatic updates from the shop's own number | plus opt-in offers and reminders |
| Customers | up to 200 | unlimited | plus segments and repeat reminders |
| Coupons (not for clinics) | – | yes | yes |
| Documents | receipt or bill of supply | plus GST tax invoice | same |
| Support | help centre and community | chat, next working day | same day; assisted setup free on annual |
| "Made with VyapaarMate" badge | shown | removable | removable |

- **Extras (Growth and Pro):** each additional staff seat is ₹29 a month; each counter screen or kitchen tablet is ₹49; each extra outlet is ₹199. The QR standee is sold at cost. Delivery is not in release 1.
- **Clinics:** flat fee only. No per-booking or percentage fee, no coupons or offers, and no GST on patient receipts.
- **Over the limit:** we never block a customer's order. If a Free shop passes 100 orders two months running, we invite it to move to Growth. Orders keep arriving either way.

### Launch offer: Founding 100
- **Who:** the first 100 approved shops, 50 in Bengaluru and 50 in Andhra Pradesh. The criteria are published: an operating shop, a verified business UPI ID, and agreement to two feedback calls. We aim for at least 30 women-led shops.
- **What:** Pro free for three months, with assisted setup.
- **No trap:**
  - no card, no mandate, no automatic charge;
  - reminders in the owner's language on days 150, 165 and 178;
  - when the three months end, the shop moves to Free automatically, keeping all its data and its link.
- **If they upgrade:** Pro is ₹299 a month (₹2,990 a year), locked for 12 months.
- **Exit:** downgrading or cancelling takes two taps.
- **Everyone else:** starts on Free. No trial is needed.

### Break-even

The contribution figures below assume 30% of paid shops prepay annually.

| | Standard operations | Lean operations* |
|---|---|---|
| Growth contribution per shop | ₹49 a month | ₹99 a month |
| Pro contribution per shop | ₹244 | ₹324 |
| Blended contribution per shop (mix Free/Growth/Pro: 60/28/12 standard, 50/32/18 lean) | ₹28 | ₹82 |
| Shops needed to cover ₹12,000 of infrastructure | about 430 | about 145 |
| Shops needed to cover infrastructure plus a 2-person team (₹1.32 lakh) | about 4,700 | about 1,600 |

\*Lean means self-serve onboarding with local partners and support in a WhatsApp community. Costs per shop: ₹15 Free, ₹90 Growth, ₹150 Pro.

### 12-month projection (lean operations)

**Assumptions:**
- shops join evenly through the year, and the first 100 are the Founding 100;
- founding shops later split 35% Free, 30% Growth, 35% Pro at ₹299;
- every other shop spends its first month on Free, then splits 50/32/18;
- 30% of paid shops prepay annually;
- infrastructure costs ₹12,000 a month; GST and founders' salaries are excluded.

| Shops at month 12 | Growth / Pro shops | Month-12 revenue | 12-month revenue | 12-month result |
|---|---|---|---|---|
| 50 | 8 / 34 (mostly free Founding Pro) | ₹3,903 | ₹13,662 | −₹1.73 lakh |
| 200 | 57 / 50 | ₹27,765 | ₹91,103 | −₹1.90 lakh |
| 1,000 | 291 / 182 | ₹1.35 lakh | ₹7.35 lakh | +₹1.59 lakh (standard operations: −₹1.66 lakh) |

**What this means:** year 1 is an investment of about ₹2 lakh plus the team. Grow the Pro share, annual prepay, add-ons and partner revenue. Do not raise the base price.

## 6. Legal checks
- **Dark patterns:** a "subscription trap" includes asking for payment details on a free plan for automatic debits, and "SaaS billing" includes giving no notice when a free trial converts ([Guidelines summary](https://jsalaw.com/wp-content/uploads/2023/12/JSA-Prism-Consumer-Protection-Guidelines-for-Prevention-and-Regulation-of-Dark-Patterns-20233-Final.pdf)). Our offer avoids both. Self-employed owners may count as consumers ([SCC Online](https://www.scconline.com/blog/?p=366963)), and a yearly dark-pattern audit applies from 1 Jan 2027 ([PIB](https://www.livelaw.in/pdf_upload/2026/09/15/press-release-press-information-bureau-700276.pdf)). The Founding 100 counter must be real.
- **Automatic debits:** UPI AutoPay is optional. RBI allows up to ₹15,000 without extra authentication, requires a pre-debit notice 24 hours ahead, lets customers cancel at any time, and bans customer fees ([RBI](https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13374)). Annual Pro at ₹5,888.20 fits.
- **GST on our fee:** 18% on our SaaS ([ProductGrowth](https://productgrowth.in/insights/saas/gst-on-saas-subscription/)), with a tax invoice showing PSHR's GSTIN. Composition, unregistered and exempt shops (including clinics) cannot claim it back, so always show the GST-inclusive total.
- **Payment aggregator line:** we invoice our fee separately. We never deduct it from a shop's sales, never hold a balance and never split funds ([RBI PA](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)).
- **Clinics:** NMC bars payments linked to patient referrals, and bars discounts and coupons for medical services ([Medical Dialogues](https://medicaldialogues.in/health-news/nmc/nmc-issues-ethical-advertising-public-communication-guidelines-for-doctors-hospitals-details-180731)).

## 7. What changes in the product
- **W02 pricing page:**
  - three plans, each with its price before and after GST;
  - a monthly/annual switch;
  - "0% commission, no setup fee" in plain words;
  - a live Founding 100 count;
  - a table of shop-paid costs (Meta, Cashfree);
  - a clinic note;
  - an FAQ on what happens after the three months.
- **B07 and B08 (onboarding plan steps; not yet on the design boards, so this is our reading):**
  - B07 "Choose your plan": Free is selected by default; Founding 100 shops see "Pro free for three months", with no payment step.
  - B08 "Pay": only for Growth or Pro. Shows the GST total and offers one-time UPI or opt-in AutoPay, with the 24-hour pre-debit notice and cancellation explained. We never store cards.
- **B50 Plan and billing:**
  - current plan, renewal date and GST invoices;
  - usage meters;
  - the free-period countdown with the day 150/165/178 reminders and a one-tap "Stay on Free";
  - a two-tap downgrade or cancel.
- **Usage meters:** orders or bookings against the limit; seats, screens and tablets; WhatsApp messages sent, with the estimated Meta bill.
- **Upgrade prompts:** contextual (limit reached, a locked feature), at most one a week, dismissible, and never shown to clinic patients.
- **Code:**
  - add a FREE plan to `SubscriptionPlan`;
  - set the new amounts in `lib/billing.ts`;
  - remove the setup fee and the 80% Bengaluru offer from `lib/launch-policy.ts` and the terms;
  - add founding-shop flags and seat counting;
  - turn coupons off for clinics.
