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
| Sign-in codes | `vyapaarmate_code` | Authentication | The person signing in with a mobile number |
| Answers to a customer's reply or STOP | Free text | Service, free | The customer who just wrote, within WhatsApp's 24-hour window |

Code: `server/notify/senders.ts` (sending), `server/jobs/handlers.ts` `messageSend` (the checks
made just before each message goes), `server/notify/whatsapp.ts` (template values, the webhook
signature, reading webhooks), `server/notify/whatsapp-inbox.ts` (receipts, STOP, START and
replies), `server/notify/graph.ts` (every call to Meta, and what its errors mean),
`server/notify/whatsapp-setup.ts` (setting the account up) and `server/admin/whatsapp.ts` (what an
Admin does on the card). Shared rules for the web and phone screens are in
`features/sync/campaigns.ts` and `features/whatsapp-setup.ts`.

## The legal rules the code keeps

- **Consent.** An offer goes only to a customer who agreed to offers. It is checked when the
  campaign is made, and again at the moment each message goes, so a STOP sent meanwhile wins.
- **STOP.** A reply of STOP (also "stop offers", "unsubscribe", "रोकें", "बंद करो") ends offers
  from that business at once. Customers get a confirmation. If we can't tell which business the
  STOP was for, offers from every business stop. START brings them back for the business that last
  wrote to them. Turning off marketing messages inside WhatsApp (Meta's `user_preferences` notice, or
  error 131050) counts as STOP. Turning them on again there does not bring offers back: that takes
  START, or agreeing with the shop.
- **Quiet hours.** No offer goes between 9 pm and 7 am Kolkata time. One that falls in that time
  waits until 7 am. A campaign can't be scheduled into it.
- **Only the owner** sends or stops a campaign, and only on Pro. Staff can't.
- **No number is printed** in a live site's logs. Webhooks keep only message ids, numbers, statuses
  and the words of a reply, never the WhatsApp profile name. They are deleted 7 days after they are
  handled, and the message id links after 60 days (`retention` job).
- Order updates keep going after STOP: they are utility messages the customer asked for.

## The templates

Connecting sends all three to Meta by itself, in English (`en`), from
`server/notify/whatsapp-templates.ts`. The first two have two values: `{{1}}` is the shop's name and
`{{2}}` the message. The words are here for reference:

**`vyapaarmate_update`**, category Utility:

```
Hello, here is an update from {{1}}.

{{2}}

This message is about your order, booking or account on VyapaarMate.
```

**`vyapaarmate_offer`**, category Marketing:

```
Hello, {{1}} has an offer for you.

{{2}}

Reply STOP to stop offers from this shop.
```

**`vyapaarmate_code`**, category Authentication: Meta writes the words. It has a Copy code button, says
the code expires in 10 minutes, and WhatsApp stops trying to deliver it after that.

The campaign editor's preview shows the offer template's words (`offerIntro` and `OFFER_FOOTER`
in `features/sync/campaigns.ts`). If Meta asks for other words, change them there too.

## Setting it up

**At Meta, once** (business.facebook.com and developers.facebook.com):

1. Create VyapaarMate's business portfolio and finish business verification. Until then Meta lets a
   new account start conversations with 250 people a day; after it, 2,000 and rising with use.
2. Create an app, choose the use case "Connect with customers through WhatsApp" and the portfolio.
   Use an app only for VyapaarMate: an app has one webhook.
3. In WhatsApp Manager, Phone numbers, add the number that will send for every shop and confirm the
   code Meta sends to it. It must not be in use in the WhatsApp or WhatsApp Business app. Set the
   display name to VyapaarMate.
4. In Business settings, WhatsApp accounts, add a payment method. The account must be billed in INR:
   from 1 January 2027 Meta doesn't deliver for businesses in India billed in another currency.
5. In Business settings, System users, add one with the Admin role. Give it full access to the app and
   to the WhatsApp account, then Generate token: choose the app, choose Never for when it ends, and
   tick `whatsapp_business_messaging` and `whatsapp_business_management`.
6. Publish the app (App settings, Basic): an icon of 1024 by 1024 pixels, the privacy policy
   `https://vyapaarmate.com/privacy`, the data deletion page `https://vyapaarmate.com/delete-account`
   and a category. Until it is published Meta sends no receipts or replies from customers.

**On the team console**, Settings, WhatsApp, an Admin presses Connect WhatsApp and pastes the App ID,
the App secret, the WhatsApp Business Account ID and the access token, with a code from their
authenticator app. The server then does the rest, and the card shows how each step stands:

- It checks the keys with Meta: the pair, the token's app, permissions and end date, and the account.
  Keys Meta doesn't accept are not saved, and the form says which one to copy again.
- It registers the number for sending, with a PIN it makes and keeps sealed. A number that already has a
  PIN asks for it. With several numbers, the Admin chooses one. Meta's test number is never used.
- It points the app's webhook to `/api/v2/webhooks/whatsapp` and subscribes the account to it. If Meta
  doesn't take that from us, the card gives the two values to paste by hand.
- It submits the three templates. Meta may refuse the one for sign-in codes (error 10, "does not have
  permission to create message template") while the account is new or its daily limit is low. Codes then
  keep going by email, and the template goes again by itself each time Meta raises the limit, unless
  "Sign-in codes on WhatsApp" is switched off.

Nothing goes until the number is on and Meta has approved the template a message uses. Then it starts by
itself, and every Admin gets an email. Sign-in codes start on WhatsApp the same way, unless "Sign-in
codes on WhatsApp" is switched off on the card; people can still choose to get theirs by email. "Send a test" sends one update to a number and shows
when it is delivered and read.

Until then order updates show as "Not sent" with a Send button that opens WhatsApp on the owner's phone,
and campaigns are refused with "WhatsApp offers start once VyapaarMate's WhatsApp number is connected".

## Keeping an eye on it

The job `whatsapp.check` asks Meta how the number, the webhook, the templates and the account stand. It
only looks, apart from sending a refused sign-in code template again after a rise in the daily limit
(`codeRefused` in the status); only an Admin's own press changes anything else at Meta. It runs every day, every half hour while
a template waits for review or Meta has stopped sending, when Meta tells us a template or the account
changed, and when a message is refused because of our account. Every Admin gets one email when something
changes: a template approved, rejected or paused, Meta's answer to the sign-in code template sent again, the number off, receipts not reaching us, sending
stopped, the keys no longer working, or the token ending within 10 days. If Meta doesn't answer, the
last known answer stays, so messages keep going.

The keys are in `vm.platform_setting` (migration 0028): row `whatsapp` holds the ids and the sealed
secret, token, verify token and PIN ([secrets.md](secrets.md)), and row `whatsapp-status` what Meta last
said. Changing or removing them needs a fresh authenticator code. Disconnect stops messages at once and
forgets the keys here; the number, the templates and the app stay at Meta.

**The environment still works** when nothing is saved in Settings: `VM_MSG_DRIVER` and `VM_OTP_DRIVER` set
to `whatsapp`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`,
`WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and the template names `VM_WA_UPDATE_TEMPLATE`, `VM_WA_OFFER_TEMPLATE`
and `VM_WA_OTP_TEMPLATE` with `WHATSAPP_TEMPLATE_LANGUAGE`. Then nothing is set up or checked for you.
A connection saved in Settings replaces all of them.

**Customers with a username.** WhatsApp can hide a customer's phone number. A reply that quotes one of our
messages still reaches the right shop, through the number that message went to. One that quotes nothing
can't be matched and is left out. Messages and codes from us always go to the mobile number.

**Trying it without Meta.** `server/dev/fake-meta.ts` stands in for Meta's API in
`server/admin/whatsapp.test.ts`.

## Cost

Meta charges the account that owns the number, so VyapaarMate pays. Approximate rates in India
before GST: marketing about ₹0.86 a message, utility and sign-in codes about ₹0.12, and replies inside
the 24-hour window are free. A campaign goes to at most 1,000 customers.

## How it moves live

A campaign is a group of offer messages that share a `campaignId`, synced like any other row, so
the website and both apps see the same list. `campaign.send` queues one `message.send` job per
customer, timed for `sendAt` when scheduled. Each job sends one template and records WhatsApp's
message id in `vm.wa_message`. Meta's webhook then moves each message forward (sent, delivered,
read, or not delivered) through `commitSystem`. Every screen gets that change through the sync
stream within seconds. Replies arrive as messages of kind `reply` on the customer's thread, with a
push to the business's phones. They appear on the order they answer and under Replies on the
campaigns page.
