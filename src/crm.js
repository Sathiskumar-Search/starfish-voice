// After-call work: AI lead summary, then a signed webhook to your CRM with retries and a delivery log.
import crypto from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { getDb, getSetting, getCall, getAgent, getTranscript, updateCall } from './db.js';
import { getSecret } from './secrets.js';
import { completeJson } from './voice/llm/index.js';
import { callCost } from './usage.js';
import { config } from './config.js';

export const CRM_DEFAULTS = { enabled: false, url: '', minSeconds: 15, includeTranscript: true, extractLead: true, sendFailed: false };
const RETRY_DELAYS = [0, 30_000, 120_000];
const now = () => new Date().toISOString();

export function crmSettings() { return { ...CRM_DEFAULTS, ...getSetting('crm', {}) }; }

/** Picks a text model for summaries: whichever key is available. */
function summaryModel() {
  if (getSecret('gemini')) return { provider: 'gemini', model: 'gemini-2.5-flash' };
  if (getSecret('openai')) return { provider: 'openai', model: 'gpt-4.1-mini' };
  return null;
}

export async function extractLead(callId) {
  const call = getCall(callId);
  const lines = getTranscript(callId).filter((l) => l.role !== 'system');
  if (!call || lines.length < 2) return null;
  const m = summaryModel(); if (!m) return null;
  const text = lines.map((l) => `${l.role === 'agent' ? 'Agent' : 'Customer'}: ${l.text}`).join('\n').slice(0, 30000);
  const usage = { provider: m.provider, inputTokens: 0, outputTokens: 0 };
  const summary = await completeJson({
    ...m,
    system: 'You extract structured lead details from sales call transcripts. Reply with one JSON object only.',
    prompt: `Transcript of a phone call (may be in Tamil, Hindi or English):\n\n${text}\n\nReturn JSON with these keys (use null when unknown): name, city, interest, budget, timeline, next_step, callback_time, ` +
      'sentiment ("positive"|"neutral"|"negative"), outcome ("booked"|"interested"|"callback"|"not_interested"|"wrong_number"|"other"), ' +
      'lead_score (0-100), summary (two short sentences in English).',
    onUsage: (i, o) => { usage.inputTokens += i; usage.outputTokens += o; },
  });
  if (summary) updateCall(callId, { summary_json: JSON.stringify(summary), usage_json: JSON.stringify({ ...call.usage, extract: usage }) });
  return summary;
}

export function buildPayload(call, event = 'call.completed') {
  const s = crmSettings();
  const agent = call.agent_id ? getAgent(call.agent_id) : null;
  const cost = callCost(call);
  const phone = call.direction === 'inbound' ? call.from_number : call.to_number;
  return {
    event, sent_at: now(), account: getSetting('workspace', {}).company || 'StarFish India',
    call: {
      id: call.id, direction: call.direction, channel: call.channel, status: call.status, phone, from: call.from_number, to: call.to_number,
      started_at: call.started_at, ended_at: call.ended_at, duration_sec: call.duration_sec, end_reason: call.end_reason,
      recording_url: call.recording_file && config.publicUrl ? `${config.publicUrl}/recordings/${call.recording_file}` : null,
      cost: Math.round(cost.total * 100) / 100, campaign_id: call.campaign_id,
    },
    agent: agent ? { id: agent.id, name: agent.name } : null,
    lead: { ...call.lead, phone, ...(call.summary || {}) },
    transcript: s.includeTranscript ? getTranscript(call.id).filter((l) => l.role !== 'system').map((l) => ({ role: l.role === 'agent' ? 'agent' : 'customer', text: l.text, at_ms: l.at_ms })) : undefined,
  };
}

function sign(body) {
  const secret = getSecret('crm_secret');
  return secret ? `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}` : null;
}

async function post(url, event, body) {
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'StarFish-Voice/1.0', 'X-StarFish-Event': event };
  const sig = sign(body); if (sig) headers['X-StarFish-Signature'] = sig;
  const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) });
  const text = (await res.text()).slice(0, 500);
  return { ok: res.ok, status: res.status, text };
}

/** Sends with up to three attempts; every attempt is logged in crm_deliveries. */
export function deliver({ callId = null, event, payload, url = crmSettings().url }) {
  const id = randomUUID();
  const db = getDb();
  db.prepare('INSERT INTO crm_deliveries (id, call_id, event, status, attempts, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)').run(id, callId, event, 'pending', now(), now());
  if (callId) updateCall(callId, { crm_status: 'pending' });
  const body = JSON.stringify(payload);
  return new Promise((resolve) => {
    const attempt = async (n) => {
      let r;
      try { r = await post(url, event, body); } catch (e) { r = { ok: false, status: null, text: String(e.message || e) }; }
      const status = r.ok ? 'delivered' : n + 1 < RETRY_DELAYS.length ? 'retrying' : 'failed';
      db.prepare('UPDATE crm_deliveries SET status = ?, http_status = ?, attempts = ?, error = ?, response = ?, updated_at = ? WHERE id = ?')
        .run(status, r.status, n + 1, r.ok ? null : `${r.status ? `HTTP ${r.status}: ` : ''}${r.text}`.slice(0, 500), r.text, now(), id);
      if (callId) updateCall(callId, { crm_status: status === 'retrying' ? 'pending' : status });
      if (status === 'retrying') setTimeout(() => attempt(n + 1), RETRY_DELAYS[n + 1]).unref?.();
      else resolve({ id, status, http: r.status, error: r.ok ? null : r.text });
    };
    attempt(0);
  });
}

/** Called once after every call ends (answered or not). */
export async function afterCallCrm(callId, { force = false } = {}) {
  const s = crmSettings();
  let call = getCall(callId);
  if (!call) return null;
  const agent = call.agent_id ? getAgent(call.agent_id) : null;
  const answered = call.status === 'completed' && (call.duration_sec || 0) > 0;
  if (answered && s.extractLead && !call.summary) {
    try { await extractLead(callId); call = getCall(callId); } catch (e) { console.error(`[crm] summary failed for ${callId}:`, e.message); }
  }
  if (!force) {
    if (!s.enabled || !s.url || call.direction === 'test') return null;
    if (agent && !agent.crm_enabled) return null;
    if (answered && (call.duration_sec || 0) < (Number(s.minSeconds) || 0)) return null;
    if (!answered && !s.sendFailed) return null;
  }
  if (!s.url) throw Object.assign(new Error('Add your CRM webhook URL in Integrations first'), { status: 400 });
  return deliver({ callId, event: answered ? 'call.completed' : 'call.not_answered', payload: buildPayload(call, answered ? 'call.completed' : 'call.not_answered') });
}

export function listDeliveries(limit = 50) {
  return getDb().prepare('SELECT d.*, c.to_number, c.from_number FROM crm_deliveries d LEFT JOIN calls c ON c.id = d.call_id ORDER BY d.created_at DESC LIMIT ?').all(limit);
}

export function testPayload() {
  return {
    event: 'test', sent_at: now(), account: getSetting('workspace', {}).company || 'StarFish India',
    call: { id: 'test-call', direction: 'outbound', channel: 'exotel', status: 'completed', phone: '+919876543210', duration_sec: 95, end_reason: 'agent ended the call', cost: 0 },
    agent: { id: 'test-agent', name: 'Test agent' },
    lead: { phone: '+919876543210', name: 'Test lead', city: 'Coimbatore', interest: 'Laundry machines', outcome: 'interested', lead_score: 70, summary: 'This is a test delivery from StarFish Voice.' },
    transcript: [{ role: 'agent', text: 'Hello, this is a test.', at_ms: 0 }, { role: 'customer', text: 'Okay.', at_ms: 2100 }],
  };
}
