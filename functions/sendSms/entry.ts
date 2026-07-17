import { createClientFromRequest } from 'npm:@base44/sdk';

/**
 * Pingram SMS sender for Base44 (Deno backend function).
 *
 * Sends an SMS through Pingram's REST API. Your dedicated A2P 10DLC number is the
 * default sender, so you do NOT pass a "from" — only add `sms.from` if your
 * account has multiple numbers.
 *
 * SETUP
 *   1. In Base44 → Secrets, add:  PINGRAM_API_KEY = pingram_sk_...
 *   2. Deploy this function.
 *   3. Call it from your frontend:
 *        import { sendSms } from '@/functions/sendSms';
 *        await sendSms({ phone: '+15551234567', message: 'Hello!', type: 'transactional' });
 *
 * OPTIONAL
 *   - autoReply: { message: '...' }  → Pingram auto-replies once to the recipient.
 *   - Uncomment the opt-out block below to skip anyone who has opted out.
 */

function toE164(phone: string): string {
  const d = (phone || '').replace(/\D/g, '');
  if (d.startsWith('1') && d.length === 11) return `+${d}`;
  if (d.length === 10) return `+1${d}`;
  return `+${d}`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    const phone = (body?.phone ?? body?.to ?? '').toString().trim();
    const message = (body?.message ?? '').toString().trim();
    const type = (body?.type ?? 'transactional').toString();
    const autoReply = body?.autoReply; // optional { message }

    if (!phone || !message) {
      return Response.json({ error: 'phone and message are required' }, { status: 400 });
    }

    const apiKey = Deno.env.get('PINGRAM_API_KEY');
    if (!apiKey) {
      return Response.json({ success: true, skipped: true, reason: 'PINGRAM_API_KEY not set' });
    }

    // ── OPTIONAL: respect opt-out before sending (adapt entity/field names) ──
    // const contacts = await base44.asServiceRole.entities.Contact.list();
    // const last10 = phone.replace(/\D/g, '').slice(-10);
    // const c = contacts.find((x) => (x.phone || '').replace(/\D/g, '').slice(-10) === last10);
    // if (c && c.sms_consent === false) {
    //   return Response.json({ success: true, skipped: true, reason: 'Recipient opted out' });
    // }

    const sms: Record<string, unknown> = { message };
    if (autoReply?.message) sms.autoReply = { message: autoReply.message };

    const res = await fetch('https://api.pingram.io/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ type, to: { number: toE164(phone) }, sms }),
    });

    const text = await res.text();
    let json: any;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }

    if (!res.ok) {
      return Response.json(
        { success: false, error: json?.message || json?.error || text || `HTTP ${res.status}` },
        { status: 200 }, // 200 so the caller doesn't crash — check `success`
      );
    }
    return Response.json({ success: true, result: json });
  } catch (error) {
    return Response.json({ success: false, error: (error as Error).message }, { status: 200 });
  }
});
