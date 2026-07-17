# Pingram + Base44 — SMS Integration Kit

Drop-in SMS (send + inbound opt-out) for any [Base44](https://base44.com) app using
[Pingram](https://www.pingram.io). Two backend functions and this guide. No SDK
required — it talks to Pingram's REST API directly, which is the most reliable
approach on Base44's Deno runtime.

## What's inside

```
functions/
  sendSms/entry.ts      → send an SMS through Pingram
  smsInbound/entry.ts   → receive replies; auto opt-out on STOP (keeps your data in sync)
```

## Prerequisites

- A Pingram account with an **approved A2P 10DLC campaign** and a dedicated number.
- Your Pingram **API key** (`pingram_sk_...`) from the dashboard → Environments.

## 1. Add your API key as a secret

In Base44 → **Secrets**, add:

```
PINGRAM_API_KEY = pingram_sk_...
```

The key never appears in your code.

## 2. Add the functions

Copy `functions/sendSms` and `functions/smsInbound` into your app's
`base44/functions/` folder and deploy (they auto-sync in the builder, or
`npx base44 functions deploy`).

## 3. Send an SMS

```js
import { sendSms } from '@/functions/sendSms';

const res = await sendSms({
  phone: '+15551234567',
  message: 'Your appointment is confirmed for Tue 10 AM. Reply STOP to opt out.',
  type: 'appointment_reminder',   // any label you like
  // autoReply: { message: 'Thanks! See you then.' }  // optional
});
// res.data.success === true
```

Notes:
- **No `from` needed** — your dedicated A2P number is the default sender. Add
  `sms.from` only if your account has multiple numbers.
- Include your **brand name** and **"Reply STOP to opt out"** in message copy for
  A2P compliance.

## 4. Wire up inbound (STOP/HELP)

1. Deploy `smsInbound` and copy its public URL (Base44 → Functions).
2. In the Pingram dashboard → **SMS → Inbound**, paste that URL as the webhook.

Pingram sends this payload on each inbound message:

```ts
{ eventType: 'SMS_INBOUND', from, to, text, receivedAt, isReply, ... }
```

`smsInbound` reads `from` + `text`, and on STOP-style keywords flips a consent
flag on your contacts so your app stays in sync.

> Pingram also auto-unsubscribes on STOP at the platform level (it won't message
> opted-out numbers). This function mirrors that into your own data.

## 5. Adapt to your data model

Open `smsInbound/entry.ts` and set the three constants at the top:

```ts
const ENTITY = 'Contact';            // your entity of people you text
const PHONE_FIELD = 'phone';         // field holding their number
const CONSENT_FIELD = 'sms_consent'; // boolean — false = opted out
```

To also skip opted-out recipients when sending, uncomment the opt-out block in
`sendSms/entry.ts`.

## Compliance checklist

- [ ] A2P 10DLC brand **and** campaign approved.
- [ ] Public opt-in (a web form or in-product checkbox) with clear consent text.
- [ ] Every message: brand name + "Reply STOP to opt out, HELP for help."
- [ ] Honor STOP everywhere before sending.

---

Built for Base44 apps. Works with the standard `@base44/sdk` backend function
runtime. MIT — use it, ship it, remix it.
