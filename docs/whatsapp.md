# WhatsApp for every business

VyapaarMate sends WhatsApp messages for every business from one WhatsApp number that VyapaarMate
owns, through Meta's WhatsApp Cloud API. Each message carries the business's own name. One Meta
approval covers every shop. A number of its own for each shop would need Meta's business
verification for each of them.

## What goes out

| Message | Template | Meta category | Who gets it |
| --- | --- | --- | --- |
| Order updates (accepted, ready, cancelled), team invites by phone, plan notices to owners | `vyapaarmate_update` | Utility | Customers who ticked "Send me order updates", the person invited, the owner |
| Campaigns (B34, B35) and reminders to regulars | `vyapaarmate_offer` | Marketing | Only customers who ticked "Send me offers" and have not replied STOP |
| Sign-in codes | `vyapaarmate_code` (`VM_WA_OTP_TEMPLATE`) | Authentication | The person signing in |
| Answers to a customer's reply or STOP | Free text | Service, free | The customer who just wrote, within WhatsApp's 24-hour window |

Code: `server/notify/senders.ts` (sending), `server/jobs/handlers.ts` `messageSend` (the checks
made just before each message goes), `server/notify/whatsapp.ts` (template values, the webhook
signature, reading webhooks) and `server/notify/whatsapp-inbox.ts` (receipts, STOP, START and
replies). Shared rules for the web and phone screens are in `features/sync/campaigns.ts`.

## The legal rules the code keeps

- **Consent.** An offer goes only to a customer who agreed to offers. It is checked when the
  campaign is made, and again at the moment each message goes, so a STOP sent meanwhile wins.
- **STOP.** A reply of STOP (also "stop offers", "unsubscribe", "रोकें", "बंद करो") ends offers
  from that business at once. Customers get a confirmation. If we can't tell which business the
  STOP was for, offers from every business stop. START brings them back for the business that last
  wrote to them. Turning off marketing messages inside WhatsApp (Meta error 131050) counts as STOP.
- **Quiet hours.** No offer goes between 9 pm and 7 am Kolkata time. One that falls in that time
  waits until 7 am. A campaign can't be scheduled into it.
- **Only the owner** sends or stops a campaign, and only on Pro. Staff can't.
- **No number is printed** in a live site's logs. Webhooks keep only message ids, numbers, statuses
  and the words of a reply, never the WhatsApp profile name. They are deleted 7 days after they are
  handled, and the message id links after 60 days (`retention` job).
- Order updates keep going after STOP: they are utility messages the customer asked for.

## Templates to submit in WhatsApp Manager

Language: English (`en`), or set `WHATSAPP_TEMPLATE_LANGUAGE` to the code they were approved in.
Each template has two body variables: `{{1}}` is the shop's name and `{{2}}` the message.

**`vyapaarmate_update`**, category Utility:

```
Hello, here is an update from {{1}}.

{{2}}

Sent through VyapaarMate.
```

Sample values for Meta: `Sri Sai Tiffins` and `We got order #12. It will be ready in about 15 minutes.`

**`vyapaarmate_offer`**, category Marketing:

```
Hello, {{1}} has an offer for you.

{{2}}

Reply STOP to stop offers from this shop.
```

Sample values: `Sri Sai Tiffins` and `15% off orders over ₹200 before 10 am on Saturday. Use code SAT15.`

The campaign editor's preview shows the offer template's words (`offerIntro` and `OFFER_FOOTER`
in `features/sync/campaigns.ts`). If Meta asks for other words, change them there too.

## Setting it up (owner)

1. In Meta Business Suite, create or choose VyapaarMate's business portfolio and finish business
   verification.
2. In Meta for Developers, create an app of type Business and add the WhatsApp product. Add the
   phone number that will send for every shop. It must not be in use in the WhatsApp app. Set its
   display name to VyapaarMate.
3. Create a System User with a permanent token that has `whatsapp_business_messaging` and
   `whatsapp_business_management`. Add a payment method to the WhatsApp account, because Meta bills
   VyapaarMate for each offer and update.
4. Submit the two templates above and wait for approval, usually within a day.
5. In Vercel, Production, add:

   | Variable | Value |
   | --- | --- |
   | `VM_MSG_DRIVER` | `whatsapp` |
   | `WHATSAPP_PHONE_NUMBER_ID` | The phone number's id (WhatsApp, API Setup) |
   | `WHATSAPP_ACCESS_TOKEN` | The System User's permanent token (Sensitive) |
   | `WHATSAPP_APP_SECRET` | App settings, Basic, App secret (Sensitive) |
   | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Any long random text, also typed in Meta's webhook form (Sensitive) |
   | `VM_OTP_DRIVER` | `whatsapp`, once `vyapaarmate_code` is approved too (optional) |
   | `VM_WA_UPDATE_TEMPLATE`, `VM_WA_OFFER_TEMPLATE`, `WHATSAPP_TEMPLATE_LANGUAGE` | Only if the names or the language differ from the above |

6. Redeploy. Then in the app's WhatsApp settings, Configuration, set the callback URL to
   `https://www.vyapaarmate.com/api/v2/webhooks/whatsapp` with the same verify token, and
   subscribe to the `messages` field.
7. Check: send a campaign to yourself (agree to offers on your own customer record first). Then
   watch the campaign show Sent, Delivered and Read, and reply STOP.

Until step 5 is done, order updates show as "Not sent" with a Send button that opens WhatsApp on the
owner's phone. Campaigns are refused with "WhatsApp offers start once VyapaarMate's WhatsApp number
is connected".

## Cost

Meta charges the account that owns the number, so VyapaarMate pays. Approximate rates in India
before GST: marketing about ₹0.86 a message, utility about ₹0.12, and replies inside the 24-hour
window are free. A campaign goes to at most 1,000 customers.

## How it moves live

A campaign is a group of offer messages that share a `campaignId`, synced like any other row, so
the website and both apps see the same list. `campaign.send` queues one `message.send` job per
customer, timed for `sendAt` when scheduled. Each job sends one template and records WhatsApp's
message id in `vm.wa_message`. Meta's webhook then moves each message forward (sent, delivered,
read, or not delivered) through `commitSystem`. Every screen gets that change through the sync
stream within seconds. Replies arrive as messages of kind `reply` on the customer's thread, with a
push to the business's phones. They appear on the order they answer and under Replies on the
campaigns page.
