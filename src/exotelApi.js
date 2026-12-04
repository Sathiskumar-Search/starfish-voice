// Places outbound calls through Exotel's "connect number to call flow" API.
import { config } from './config.js';
import { getSecret } from './secrets.js';
import { createCall, updateCall } from './db.js';

export function exotelSettings() {
  return {
    sid: getSecret('exotel_sid'), apiKey: getSecret('exotel_api_key'), apiToken: getSecret('exotel_api_token'),
    callerId: getSecret('exotel_caller_id'), flowId: getSecret('exotel_flow_id'), apiHost: getSecret('exotel_api_host') || 'api.exotel.com',
    apiBaseUrl: process.env.EXOTEL_API_BASE_URL || '',
    streamUser: process.env.EXOTEL_STREAM_USER || '', streamPassword: process.env.EXOTEL_STREAM_PASSWORD || '',
    sampleRate: Number(process.env.EXOTEL_SAMPLE_RATE || 16000), defaultAgentId: process.env.EXOTEL_DEFAULT_AGENT_ID || '',
  };
}
export function exotelConfigured() { const e = exotelSettings(); return Boolean(e.sid && e.apiKey && e.apiToken && e.callerId && e.flowId); }

/** Normalises Indian numbers: 10 digits -> +91XXXXXXXXXX; keeps numbers that already have a country code. */
export function normalisePhone(input) {
  const raw = String(input || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return null;
}

export async function placeOutboundCall({ agent, to, lead = null, campaignId = null, direction = 'outbound' }) {
  const e = exotelSettings();
  if (!exotelConfigured()) throw Object.assign(new Error('Exotel is not set up yet. Add the Exotel details in Integrations.'), { status: 400 });
  const number = normalisePhone(to);
  if (!number) throw Object.assign(new Error('Enter a valid phone number, for example 98765 43210 or +919876543210'), { status: 400 });

  const call = createCall({
    agent_id: agent.id, channel: 'exotel', direction, to_number: number, from_number: e.callerId,
    campaign_id: campaignId, lead_id: lead?.id || null, lead_json: JSON.stringify(lead ? { name: lead.name || '', phone: number, ...(lead.fields || {}) } : { phone: number }),
  });
  const params = new URLSearchParams({ From: number, CallerId: e.callerId, Url: `http://my.exotel.com/${e.sid}/exoml/start_voice/${e.flowId}`, CallType: 'trans', CustomField: call.id });
  if (config.publicUrl) { params.set('StatusCallback', `${config.publicUrl}/api/exotel/status`); params.set('StatusCallbackEvents', 'terminal'); }

  let res, text;
  try {
    res = await fetch(`${e.apiBaseUrl || `https://${e.apiHost}`}/v1/Accounts/${encodeURIComponent(e.sid)}/Calls/connect.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${e.apiKey}:${e.apiToken}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: params,
    });
    text = await res.text();
  } catch (err) {
    updateCall(call.id, { status: 'failed', error: `Could not reach Exotel: ${err.message}`, ended_at: new Date().toISOString() });
    throw Object.assign(new Error(`Could not reach Exotel: ${err.message}`), { status: 502, callId: call.id });
  }
  let sid = null;
  try { sid = JSON.parse(text)?.Call?.Sid ?? null; } catch { sid = text.match(/<Sid>([^<]+)<\/Sid>/)?.[1] ?? null; }
  if (!res.ok || !sid) {
    const detail = text.slice(0, 300);
    updateCall(call.id, { status: 'failed', error: `Exotel ${res.status}: ${detail}`, ended_at: new Date().toISOString() });
    throw Object.assign(new Error(`Exotel refused the call (${res.status}): ${detail}`), { status: 502, callId: call.id });
  }
  return updateCall(call.id, { status: 'ringing', exotel_call_sid: sid });
}

export function handleStatusCallback(body) {
  return { sid: body.CallSid || body.call_sid, status: String(body.Status || body.status || '').toLowerCase(), callId: body.CustomField || body.custom_field };
}
