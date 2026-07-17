import { createClientFromRequest } from 'npm:@base44/sdk';

/**
 * Pingram inbound SMS webhook for Base44 (Deno backend function).
 *
 * Pingram POSTs an `SMS_INBOUND` event here whenever someone texts your number:
 *   { eventType: 'SMS_INBOUND', from, to, text, receivedAt, isReply, ... }
 *
 * This handler keeps YOUR data in sync with opt-outs:
 *   STOP / STOPALL / UNSUBSCRIBE / CANCEL / END / QUIT / OPTOUT → consent = false
 *   START / UNSTOP / SUBSCRIBE / OPTIN / YES                    → consent = true
 *   HELP / INFO                                                 → acknowledged
 *
 * NOTE: Pingram ALSO auto-unsubscribes on STOP at the platform level (it won't
 * message opted-out numbers). This function just mirrors that into your app so
 * your UI/logic stay consistent.
 *
 * SETUP
 *   1. Deploy this function and copy its public URL.
 *   2. In the Pingram dashboard → SMS → Inbound, set the webhook URL to it.
 *
 * ADAPT the three constants below to match your app's data model.
 */

const ENTITY = 'Contact';            // entity storing the people you text
const PHONE_FIELD = 'phone';         // field holding their phone number
const CONSENT_FIELD = 'sms_consent'; // boolean: false = opted out

const STOP = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT'];
const START = ['START', 'UNSTOP', 'SUBSCRIBE', 'OPTIN', 'YES'];
const HELP = ['HELP', 'INFO'];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const data = await req.json().catch(() => ({} as any));

    const from = (data?.from ?? '').toString();
    const text = (data?.text ?? '').toString();
    const last10 = from.replace(/\D/g, '').slice(-10);
    const keyword = (text.trim().toUpperCase().split(/\s+/)[0] || '').replace(/[^A-Z]/g, '');

    let action: 'opt_out' | 'opt_in' | 'help' | 'none' = 'none';
    if (STOP.includes(keyword)) action = 'opt_out';
    else if (START.includes(keyword)) action = 'opt_in';
    else if (HELP.includes(keyword)) action = 'help';

    let matched = 0;
    if ((action === 'opt_out' || action === 'opt_in') && last10) {
      const rows = (await base44.asServiceRole.entities[ENTITY].list()) || [];
      const hits = rows.filter(
        (r: any) => (r[PHONE_FIELD] || '').replace(/\D/g, '').slice(-10) === last10,
      );
      for (const r of hits) {
        await base44.asServiceRole.entities[ENTITY].update(r.id, {
          [CONSENT_FIELD]: action === 'opt_in',
        });
      }
      matched = hits.length;
    }

    return Response.json({ ok: true, action, keyword, matched });
  } catch (error) {
    return Response.json({ ok: false, error: (error as Error).message }, { status: 500 });
  }
});
