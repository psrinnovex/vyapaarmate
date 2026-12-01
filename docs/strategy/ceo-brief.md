# VyapaarMate CEO brief: law, IP, market, priorities

**Date:** 26 Nov 2026 · **From:** CEO office, PSHR INNOVEX PRIVATE LIMITED · **Status:** decision draft, not legal advice. Every "Ask counsel" item needs a qualified lawyer or CA.

## Bottom line
1. **Change the money flow before any live payment.** PSHR now receives customer payments and pays shops from a wallet (`docs/payment-gateway-route.md`). That is payment aggregation. Money must settle straight to each shop.
2. **Fix tax defaults.** Orders default to 18% GST and shops have no GSTIN field. Most of our shops charge 0% or 5%.
3. **Publish who we are** (legal name, CIN, address, grievance officer). Ship a notice and consent log that are ready for the DPDP Act.
4. **File the trademark now.** Patent only after a prior-art search.
5. **Position:** "your own shop link, 0% commission, money straight to your bank, in your language", at ₹299–₹599 a month.

## What our repository shows
| Finding | Fix |
|---|---|
| Wallet ledger and payouts to shops, minus a platform fee (`BusinessWalletEntry`, `BusinessPayout`) | Payment aggregator (PA) split settlement |
| 18% order GST default; no GSTIN or FSSAI fields (`lib/billing.ts`, schema) | Tax and licence profile per shop |
| Pre-ticked WhatsApp opt-in that doesn't name the shop; no privacy link at checkout | Unticked, named, linked |
| KYC accepts Aadhaar images; `trainingEligible` defaults to true | No Aadhaar; default false |
| Company address is just "India"; "pharmacy ordering" keyword (`lib/site.ts`) | Full details; drop pharmacy |
| 16 Lottie files, 2 alert sounds, iconsax icons of unknown licence | Replace |

## 1. Law and compliance

### 1.1 Personal data: DPDP Act 2023 and Rules 2025
- **Timing:** core duties (Rules 3, 5–16) start **13 May 2027**. A proposal to shorten this was not notified as of Oct 2026 ([Rules text](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf), [Privacy Labs](https://theprivacylabs.com/blogs/dpdp-13-november-2026-what-starts)).
- **In force today:** the 2011 SPDI Rules. They require a privacy policy and consent for bank or health data. A grievance officer must resolve complaints within one month ([SPDI](https://www.wipo.int/wipolex/edocs/lexdocs/laws/en/in/in098en.pdf)).
- **Roles:** each shop is the fiduciary for its customers. We are its processor and need a contract with every shop ([Act s.8(2)](https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf)).
- **The product must:**
  - give a standalone, itemised notice covering purpose, withdrawal, rights and complaints to the Board ([Rule 3](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf));
  - offer it in English or any Eighth Schedule language ([s.5(3)](https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf)): ship Kannada, Telugu, Hindi;
  - take consent only by "clear affirmative action" ([s.6(1)](https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf)), recorded in a consent ledger;
  - use encryption and access control, and keep logs one year ([Rule 6](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf));
  - on a breach, tell users at once and report to the Board within 72 hours ([Rule 7](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf)); CERT-In wants a report within 6 hours and 180 days of logs in India ([Linklaters](https://www.linklaters.com/en/insights/blogs/digilinks/2022/may/india-new-and-onerous-cyber-security-framework-and-breach-reporting-obligations));
  - publish a contact and answer rights requests within 90 days ([Rules 9, 14](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf));
  - get parental consent for under-18s and never profile them ([s.9](https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf)): add an "I am 18+" step;
  - never store Aadhaar numbers ([UIDAI](https://www.uidai.gov.in/images/DosandDon_ts_for_Offline_Verification_Seeking_entities.pdf)).
- **Exposure:** penalties reach ₹250 crore ([Act Schedule](https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf)). We found no start-up exemption notified under s.17(3) ([KNN](https://knnindia.co.in/news/newsdetails/sectors/start-up/dpdp-act-rules-notified-government-announces-simplified-compliance-for-start-ups)). Clinic data raises the risk of being named a Significant Data Fiduciary.
- **Ask counsel:** are we fiduciary or processor for the directory? Can "smart tips" use shop data? Is a pre-ticked order-update box "legitimate use" (s.7(a))?

### 1.2 IT Act: intermediary rules
- Shops host menus and photos with us, so we act as an intermediary and must publish a grievance officer.
- The Feb 2026 amendment cut grievance disposal to 7 days and takedowns to 3 hours, and requires labels on AI-generated media ([Bar & Bench](https://www.barandbench.com/amp/story/news/law-policy/centre-amends-it-rules-to-regulate-ai-generated-content-takedown-timelines-reduced)).
- **Product:** a report button, a takedown runbook and AI labels.

### 1.3 Consumer protection: E-Commerce Rules
- **Are we a marketplace?** Our public directory and shared checkout make us likely to count as one, a platform that facilitates buyer–seller transactions ([Rules 2020](https://taxguru.in/wp-content/uploads/2020/07/Consumer-Protection-E-Commerce-Rules-2020.pdf)).
- **Shop pages must show:** our legal name, address and grievance officer; the seller's name, address and contact; the total price with taxes and charges itemised; and refund, cancellation, delivery and payment terms.
- **Complaints:** give each a ticket number, acknowledge within 48 hours and resolve within a month. Pre-ticked consent is banned.
- **From 1 Jan 2027** ([PIB](https://www.livelaw.in/pdf_upload/2026/09/15/press-release-press-information-bureau-700276.pdf)):
  - join the National Consumer Helpline;
  - a "was" price must be the 30-day lowest;
  - label sponsored listings;
  - run a yearly dark-pattern audit and display the certificate.
- **Our subscription:** "subscription trap" and "SaaS billing" are named dark patterns ([Guidelines](https://en.vikaspedia.in/viewcontent/social-welfare/social-awareness/consumer-education/the-guidelines-for-prevention-and-regulation-of-dark-patterns-2023)).
- **Packaged goods:** imported items need a country-of-origin filter from 1 Jul 2026 ([SCC Online](https://www.scconline.com/blog/post/2026/02/21/legal-metrology-packaged-commodities-amendment-rules-2026-explained/)).
- **Ask counsel:** marketplace or software tool? Who refunds when a shop fails to deliver?

### 1.4 GST and income tax
- **Shop invoices:**
  - Shops under ₹40 lakh (goods) or ₹20 lakh (services) turnover may stay unregistered, and then cannot charge GST ([GST Council](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Registration_under_GST_Law_new.pdf)).
  - Salons pay 5% without input tax credit from 22 Sep 2025; Indian breads are exempt ([GST FAQ](https://gstcouncil.gov.in/sites/default/files/2025-09/faq.pdf)).
  - E-invoicing applies only above ₹5 crore ([Tally](https://tallysolutions.com/business-guides/what-changed-in-e-invoicing-compliance-in-2026/)).
  - **Product:** each shop gets a GST type (unregistered, composition or regular with GSTIN); each item an HSN/SAC code and rate; each sale the right document (receipt, bill of supply or tax invoice).
- **Platform risk:** if we are an "e-commerce operator" for restaurant orders, we owe the 5% GST and must invoice, even for unregistered restaurants ([Circular 167/2021](https://www.gstcouncil.gov.in/sites/default/files/2024-06/circular-167-2021-gst.pdf)). Collecting sellers' money also adds 0.5% TCS ([Taxmann](https://www.taxmann.com/post/blog/ecos-to-collect-0-5-tcs-on-net-value-of-taxable-supplies-made-through-it-by-other-suppliers-notification/)) and 0.1% TDS ([Inc42](https://inc42.com/buzz/budget-2024-tds-rate-for-ecommerce-operators-cut-to-0-1-from-1)).
- **Ask CA:** are we an operator under s.9(5) and s.52? Do we need GST registration in Karnataka? Which SAC applies to our SaaS invoices?

### 1.5 Payments: RBI and NPCI
- **The rule:** RBI defines a PA as one that collects customer payments and "subsequently settles the collected funds to such merchants". Non-banks need authorisation, ₹15 crore net worth and an escrow account ([RBI PA Directions, updated 11 Nov 2026](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)). Our wallet fits that definition.
- **Do instead:** Cashfree Easy Split settles each shop's share into its own bank and splits our fee at source, for 0.2% extra ([Cashfree](https://www.cashfree.com/docs/payments/split/faq)). Or onboard each shop as its own merchant.
- **Never:** hold money, run payouts, store card data, mark "Paid" without the PA's signed webhook, or refund outside the PA.
- **UPI fee:** NPCI's planned 0.4% fee on merchant payments above ₹2,000 (capped at ₹300) exempts small merchants up to ₹1 lakh a month. It is deferred ([PayU](https://payu.in/blog/upi-mdr-2026-what-the-new-charge-means-for-businesses/)).
- **Recurring payments:** the E-mandate Framework 2026 allows debits up to ₹15,000 without extra authentication, with 24-hour pre-debit notice ([RBI](https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13374)).

### 1.6 FSSAI
- No food seller may be listed without a valid licence or registration, and packaged food needs 30% or 45 days of shelf life left at delivery ([FSSAI 2024](https://fssai.gov.in/upload/advisories/2024/12/674efa161d756Adobe%20Scan%203%20Dec%202024.pdf)).
- FSSAI numbers must be printed on receipts ([FSSAI 2025](https://www.fssai.gov.in/upload/press_release/2025/07/686de1a02fceePress%20Release%20e-commerce%20Meeting.pdf)).
- Food sellers should show the Food Safety Connect QR online ([FSSAI QR](https://fssai.gov.in/upload/uploadfiles/files/Press%20Release_Food%20Safety%20Connect%20App%20QR%20Code.pdf)).
- **Product:** a mandatory number and expiry date, shown on the shop page and receipts, with renewal reminders.
- **Ask counsel:** does running a directory mean we need our own FSSAI licence?

### 1.7 WhatsApp
- **Opt-in:** it must name the business. Honour opt-outs made on or off WhatsApp. Use templates outside the 24-hour window ([Meta opt-in](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in), [Policy](https://whatsappbusiness.com/policy/)).
- **Banned goods:** drugs, alcohol, tobacco and medical products are banned in WhatsApp commerce (same policy).
- **AI bots:** general-purpose AI bots are barred since 15 Jan 2026; support bots for one business's own customers are allowed ([TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform)).
- **Cost:** in-window utility messages and service messages beyond the free tier are charged from 1 Oct 2026. Indian accounts must bill in INR by 31 Dec 2026, or sending stops ([Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)).

### 1.8 Accessibility
- The Supreme Court ordered mandatory accessibility rules ([Rajive Raturi](https://api.sci.gov.in/supremecourt/2005/9321/9321_2005_1_1503_56986_Judgement_08-Nov-2024.pdf)).
- Draft rules from July 2026 would require IS 17802 and a published conformance report, with 18 months for smaller firms ([IndiaLaw](https://www.indialaw.in/blog/regulatory/rpwd-amendment-rules-2026/)).
- Build to WCAG 2.1 AA now.

## 2. Intellectual property

### 2.1 Licence audit (lockfiles)
- **Code:** all 70 direct dependencies use MIT, Apache-2.0 or ISC. Across 1,995 transitive packages, no GPL, AGPL, SSPL or BSL code ships. Points to watch:
  - sharp's libvips is LGPL: keep it server-side only.
  - lightningcss and axe-core are MPL, used only at build or dev time.
- **Flags:**
  - `iconsax-react`: the artwork rights are unclear, so swap it for lucide (ISC).
  - Lottie and audio files have no licence data: replace them.
  - The OpenAI-generated logo cannot be relied on for copyright: register it as a trademark and keep the generation records.
  - Delete the Expo template images.
  - The fonts (Anek, Instrument Sans) are OFL-1.1 and fine, but `app/layout.tsx` still loads Inter and Poppins.
- **Policy:** allow only MIT, Apache, BSD, ISC, OFL and CC0. Add a CI licence check, a NOTICE file and an asset register.

### 2.2 Patents
- **The law:** s.3(k) excludes computer programmes "per se" and business methods ([Act s.3](https://ipindia.gov.in/writereaddata/Portal/ev/sections/ps3.html)). The 2025 CRI Guidelines require a **technical effect**, such as speed, less memory use, better transmission or better security. Business methods are barred outright ([AIPPI](https://www.aippi.org/news/decoding-cri-guidelines-2025/), [EU IP Helpdesk](https://intellectual-property-helpdesk.ec.europa.eu/news-events/news/indian-patent-office-guidance-examining-ai-inventions-cri-guidelines-2025-2025-08-05_en)).
- **VyapaarSync is likely not new:**
  - Replicache already applies numbered mutations exactly once and pulls changes incrementally with a cookie ([Replicache](https://doc.replicache.dev/concepts/how-it-works)).
  - PowerSync streams Postgres changes with resumable checkpoints and an upload queue ([PowerSync](https://docs.powersync.com/architecture/powersync-protocol)).
  - Electric syncs Postgres data over HTTP with offsets ([Electric](https://electric-sql.com/docs/api/http)).
- **Possible angles, only if measured:** reconciling payment state across webhooks and offline devices with fewer network calls; adaptive sync on 2G; offline voice capture in Indian languages.
- **Steps:**
  - Keep it confidential.
  - Get a prior-art search from a registered patent agent.
  - File a provisional only if the search supports it; the complete application is due within 12 months.
  - Start-up official fees: ₹1,600 to file, ₹4,000 for examination; about ₹30,000–₹75,000 all-in ([Incorpx](https://www.incorpx.io/blog/patent-filing-fees-india-2026-startup-vs-company)).
- **Filing abroad:** file in India first, then wait six weeks ([s.39](https://www.ipindia.gov.in/writereaddata/Portal/ev/sections/ps39.html)). File a PCT application within 12 months; national phase comes at 30–31 months ([WIPO](https://www.wipo.int/pct/en/texts/time_limits.html)).
- **Support:** the SIPP scheme ended 31 Mar 2026, but the 80% patent-fee concession continues ([Chambers](https://chambers.com/articles/the-sipp-scheme-what-its-expiry-means-for-startups)).

### 2.3 Trademark
- **Risk:** "Vyapaar" means "trade", which is descriptive for business software. Similar marks are pending, such as VYAPARMARG (class 35) and VYAPAARNEX (class 42) ([listing](https://www.registerkaro.in/trademark-search/vyaparmarg-7891100)).
- **Likeliest objector:** the Vyapar app's company, Simply Vyapar Apps (Bengaluru), which serves the same buyers ([record](https://www.registerkaro.in/company/simply-vyapar-apps-private-limited-U74110KA2018PTC110858)).
- **Actions:**
  - Have an attorney run a phonetic search.
  - File the word mark and logo in classes 9, 35 and 42, at ₹4,500 per class for start-ups ([S.S. Rana](https://ssrana.in/ufaqs/trademark-filing-cost-inr-4500-india/)).
  - Use ™ until registered.
  - Keep a fallback name.

## 3. Market and technology

### 3.1 Benchmarks
| Option | Price |
|---|---|
| Swiggy/Zomato | 18–26% commission ([YourStory](https://yourstory.com/2025/07/zomato-swiggy-vs-restaurants-online-food-delivery-ondc-rapido)) |
| Rapido Ownly | 0% commission, about 20,000 restaurants ([Business Today](https://www.businesstoday.in/latest/trends/story/no-platform-fees-20000-restaurants-rapidos-ownly-food-delivery-goes-live-within-the-main-app-545689-2026-07-28)) |
| Petpooja | ₹12,000–₹40,000 per plan ([DineOpen](https://www.dineopen.com/blog/petpooja-pricing-plans-2026.html)) |
| Vyapar | mobile free; desktop from ₹3,399 a year ([ITforSME](https://www.itforsme.in/pricing/vyapar-india)) |
| Dukaan | free plus 4.99% per order, or ₹299 a month plus 3.99% ([eChai](https://echai.ventures/d2c/r/dukaan-pricing--t5-d2c-r073)) |
| DotPe | price on request ([DineOpen](https://www.dineopen.com/vs/dineopen-vs-dotpe)) |
| **VyapaarMate** | list ₹1,499 / ₹2,999 a month plus up to ₹14,999 setup; launch ₹299.80 / ₹599.80 |

- **Example:** 40 tiffins a day at ₹120 costs about ₹28,800 a month at 20% commission. Our ₹599 plan pays back in under a day.
- **Proposed prices:** a free link, ₹299 and ₹599 plans, annual discounts, no setup fee, and 0% order commission.

### 3.2 Technology
- **UPI:**
  - a dynamic QR per order;
  - UPI AutoPay for our plans and for monthly tiffin plans;
  - a phone "soundbox" that speaks payments in Kannada, Telugu or Hindi, triggered only by the PA's webhook.
- **Voice:** Bhashini covers 22 spoken languages ([PIB 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202629784101.pdf)) but plans to charge ([CDO Magazine](https://www.cdomagazine.tech/aiml/indian-govt-ai-translation-platform-bhashini-gears-up-for-monetization)). Get the API terms in writing and keep the speech provider swappable.
- **Offline-first:** VyapaarSync for staff phones on weak networks.
- **ONDC (later):**
  - A seller app digitises catalogues and pays sellers out ([ONDC](https://ondc.org/pages/seller-network-participants.html)).
  - The MSME TEAM scheme (₹277.35 crore, to FY27) pays incentives for onboarding firms with Udyam registration ([TEAM](https://ondc.org/msme-team-scheme/)).
  - Food demand on ONDC is still weak ([YourStory](https://yourstory.com/2025/07/zomato-swiggy-vs-restaurants-online-food-delivery-ondc-rapido)).
- **Credit (later):**
  - GST data now flows through Account Aggregators ([RBI](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12412)).
  - ULI, RBI's lending interface, had 64 lenders by Dec 2025 ([Business Standard](https://www.business-standard.com/finance/news/lenders-onboarded-on-uli-rises-to-64-from-36-last-year-125122900906_1.html)).
  - Referring loans makes us a lender's agent (LSP), with display and data duties ([RBI](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12848)).
- **Udyam:** registration is free and unlocks priority-sector lending ([PIB](https://www.pib.gov.in/FactsheetDetails.aspx?Id=149117)). Add a guided step.

### 3.3 Funding
- **DPIIT:** the start-up turnover cap is now ₹200 crore ([PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2224069)).
- **AP Startup Policy 4.0:** grants up to ₹15 lakh (₹20 lakh for under-represented founders), equity seed up to ₹50 lakh, 100% SGST refund for 5 years, and 50% of patent costs ([AP G.O.](https://apit.ap.gov.in/assets/files/2025ITC_36424_MS9_E.pdf)).
- **Karnataka 2025–30:** a ₹518 crore outlay ([Outlook](https://www.outlookbusiness.com/news/karnataka-unveils-518-cr-start-up-policy-to-build-25000-ventures-by-2030-push-beyond-bengaluru)), and 75% of patent costs up to ₹15 lakh for KITS-registered start-ups ([Intepat](https://www.intepat.com/blog/karnataka-patent-subsidy)).

## 4. India impact
- **Earn more:** direct orders keep the commission in the shop.
- **Save time:** one order board and automatic updates in the customer's language.
- **Get paid safely:** money goes to the shop's bank, and an order shows "Paid" only after the PA confirms. UPI handled 25.47 billion payments in Oct 2026 ([Analytics Insight](https://www.analyticsinsight.net/news/upis-record-breaking-october-puts-merchant-monetization-back-in-focus)).
- **Reach credit:** clean sales records plus Udyam make a shop ready for lenders.
- **Respect data:** the shop owns its customer list, every consent is logged, and we never sell data.

## 5. Recommendations

**MUST for the prototype**
1. Label every screen "Demo: sample data, no real money".
2. Show money moving customer → payment partner → shop bank, with no wallet screens.
3. Shop pages show seller details, FSSAI number, GST status, all-in prices, refund terms and a grievance contact, plus "Sold by <shop>".
4. Checkout has an unticked WhatsApp opt-in that names the shop, a separate offers opt-in, a notice link and a language switch.
5. The footer shows the legal name, CIN, address and grievance officer.
6. Tax is set per shop, with no 18% default.
7. Replace unlicensed assets.
8. Make no "RBI-approved", "patented" or traction claims.

**MUST before MVP launch**
1. Split settlement direct to shops; delete the wallet; get counsel's opinion.
2. A CA's opinion on operator GST (s.9(5)), TCS and TDS; a per-shop tax engine.
3. A DPDP/SPDI pack: a four-language notice, processor terms, consent ledger, rights desk and breach runbook; no Aadhaar.
4. A grievance officer; by 1 Jan 2027, National Consumer Helpline membership, the 30-day price rule and the dark-pattern audit.
5. FSSAI gating for food shops.
6. WhatsApp: Tech Provider set-up and INR billing before 31 Dec 2026.
7. Trademark filings in classes 9, 35 and 42.
8. An accessibility baseline; no pharmacy listings.

**SHOULD for the MVP**
- AutoPay, dynamic QR and spoken alerts.
- Kannada, Telugu and Hindi storefronts.
- VyapaarSync in the staff app.
- A Udyam helper.
- The new prices.
- Registration with DPIIT, AP's innovation society (APIS) and Karnataka's KITS.

**LATER**
- An ONDC seller app with TEAM incentives.
- Credit referrals as a lender's LSP.
- Bhashini voice ordering.
- A PCT filing.

**Top 5 differentiating technologies**
1. A direct-settlement UPI checkout: split settlement, payment status verified by the PA, AutoPay.
2. Voice-first operation in Kannada, Telugu and Hindi.
3. VyapaarSync offline-first sync.
4. A WhatsApp CRM built on logged consent.
5. A compliance autopilot that handles GST invoices, FSSAI renewals and Udyam.
