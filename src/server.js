// HTTP API, dashboard and WebSocket endpoints for StarFish Voice.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import {
  openDb, listAgents, getAgent, createAgent, updateAgent, deleteAgent, listCalls, getCall, getTranscript, findCallByExotelSid, updateCall,
  getSetting, setSetting, listDocs, getDoc, saveDoc, deleteDoc, getDb,
} from './db.js';
import { PROVIDERS, TELEPHONY, MODELS, VOICES, LANGUAGES, RATE_KEYS } from './providers/catalog.js';
import { getSecret, setSecret, deleteSecret, secretStatus, PLAIN_SECRETS, SECRET_ENV } from './secrets.js';
import { placeOutboundCall, handleStatusCallback, exotelConfigured, exotelSettings } from './exotelApi.js';
import { handleBrowserSocket } from './transports/browser.js';
import { handleExotelSocket } from './transports/exotel.js';
import { activeSessions } from './callSession.js';
import { callCost } from './usage.js';
import { crmSettings, afterCallCrm, deliver, testPayload, listDeliveries, CRM_DEFAULTS, extractLead } from './crm.js';
import { createCampaign, listCampaigns, getCampaign, listLeads, setCampaignStatus, deleteCampaign, startCampaignRunner } from './campaigns.js';
import { afterCall } from './afterCall.js';
import { synthesize } from './voice/tts/index.js';
import { int16ToBuf, wavHeader } from './audio.js';

const secret = config.sessionSecret || crypto.randomBytes(32).toString('hex');
const sessionToken = crypto.createHmac('sha256', secret).update('starfish-admin').digest('hex');
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((p) => p.trim().split('=')).filter((p) => p.length === 2));
}
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function isLoggedIn(req) {
  if (!config.adminPassword) return true;
  return safeEq(parseCookies(req.headers.cookie).sf_session || '', sessionToken);
}
// Short-lived token so a dashboard on another domain (Vercel) can open the browser-call WebSocket.
function wsToken() { const exp = Date.now() + 120000; return `${exp}.${crypto.createHmac('sha256', secret).update(`ws:${exp}`).digest('hex')}`; }
function wsTokenOk(t) {
  const [exp, sig] = String(t || '').split('.');
  return Number(exp) > Date.now() && sig && safeEq(sig, crypto.createHmac('sha256', secret).update(`ws:${exp}`).digest('hex'));
}
function checkStreamAuth(req) {
  const { streamUser, streamPassword } = exotelSettings();
  if (!streamUser) return true;
  return safeEq(req.headers.authorization || '', `Basic ${Buffer.from(`${streamUser}:${streamPassword}`).toString('base64')}`);
}
const wsBaseUrl = () => (config.publicUrl ? config.publicUrl.replace(/^http/, 'ws') : `ws://localhost:${config.port}`);
export function exotelStreamUrl() {
  const { streamUser, streamPassword, sampleRate } = exotelSettings();
  const base = wsBaseUrl();
  const withAuth = streamUser ? base.replace('://', `://${encodeURIComponent(streamUser)}:${encodeURIComponent(streamPassword)}@`) : base;
  return `${withAuth}/ws/exotel?sample-rate=${sampleRate}`;
}

const WORKSPACE_DEFAULTS = { company: 'StarFish India', timezone: 'Asia/Kolkata', currency: '₹', inboundAgentId: '' };
const workspace = () => ({ ...WORKSPACE_DEFAULTS, ...getSetting('workspace', {}) });

function providerStatus() {
  const providers = Object.entries(PROVIDERS).map(([id, p]) => ({ id, ...p, key: secretStatus(id) }));
  const telephony = Object.entries(TELEPHONY).map(([id, t]) => ({
    id, ...t, configured: exotelConfigured(),
    fields: t.fields.map(([name, label, envName, isSecret]) => {
      const st = secretStatus(name);
      return { name, label, env: envName, secret: isSecret, ...st, value: !isSecret && PLAIN_SECRETS.has(name) && st.set ? getSecret(name) : undefined };
    }),
    streamUrl: config.publicUrl ? exotelStreamUrl().replace(/\/\/[^@/]+@/, '//***@') : null,
    streamUrlEndpoint: config.publicUrl ? `${config.publicUrl}/api/exotel/stream-url` : null,
  }));
  return { providers, telephony, crmSecret: secretStatus('crm_secret') };
}

async function testProvider(id) {
  const key = getSecret(id);
  if (!key && id !== 'exotel') throw bad('No key saved yet');
  const check = async (url, opts) => {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw bad(`${PROVIDERS[id]?.name || id} answered ${r.status}: ${(await r.text()).slice(0, 160)}`, 502);
  };
  switch (id) {
    case 'gemini': return check(`${config.urls.gemini || 'https://generativelanguage.googleapis.com'}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': key } });
    case 'openai': return check(`${config.urls.openai}/v1/models`, { headers: { Authorization: `Bearer ${key}` } });
    case 'elevenlabs': return check(`${config.urls.elevenlabs}/v1/models`, { headers: { 'xi-api-key': key } });
    case 'deepgram': return check(`${config.urls.deepgram}/v1/projects`, { headers: { Authorization: `Token ${key}` } });
    case 'sarvam': return synthesize({ provider: 'sarvam', text: 'OK', language: 'en-IN', onAudio: () => {} });
    case 'exotel': {
      const e = exotelSettings();
      if (!exotelConfigured()) throw bad('Fill in all Exotel fields first');
      return check(`${e.apiBaseUrl || `https://${e.apiHost}`}/v1/Accounts/${encodeURIComponent(e.sid)}.json`, {
        headers: { Authorization: `Basic ${Buffer.from(`${e.apiKey}:${e.apiToken}`).toString('base64')}` },
      });
    }
    default: throw bad('Unknown provider');
  }
}

function monthRange(m) {
  const [y, mo] = (/^\d{4}-\d{2}$/.test(m || '') ? m : new Date().toISOString().slice(0, 7)).split('-').map(Number);
  return { since: new Date(Date.UTC(y, mo - 1, 1)).toISOString(), until: new Date(Date.UTC(y, mo, 1)).toISOString(), label: `${y}-${String(mo).padStart(2, '0')}` };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    const origin = String(req.headers.origin || '').replace(/\/$/, '');
    if (origin && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') return res.status(204).end();
    }
    next();
  });

  // ---- public ----
  app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'starfish-voice' }));
  app.post('/api/login', (req, res) => {
    const given = String(req.body?.password || '');
    if (!config.adminPassword || !safeEq(given, config.adminPassword)) return res.status(401).json({ error: 'Wrong password' });
    const secure = (config.publicUrl.startsWith('https') || req.secure) ? '; Secure' : '';
    res.setHeader('Set-Cookie', `sf_session=${sessionToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
    res.json({ ok: true });
  });
  app.post('/api/logout', (_req, res) => { res.setHeader('Set-Cookie', 'sf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); res.json({ ok: true }); });
  app.all('/api/exotel/stream-url', (req, res) => {
    if (!checkStreamAuth(req)) return res.status(401).json({ error: 'unauthorised' });
    res.json({ url: exotelStreamUrl() });
  });
  app.post('/api/exotel/status', (req, res) => {
    const { sid, status, callId } = handleStatusCallback(req.body || {});
    const call = (callId && getCall(callId)) || (sid && findCallByExotelSid(sid));
    if (call && !['in-progress', 'completed'].includes(call.status) && status) {
      const failed = ['busy', 'no-answer', 'failed', 'canceled'].includes(status);
      updateCall(call.id, { status: failed ? 'failed' : 'completed', end_reason: status, ended_at: new Date().toISOString(), duration_sec: call.duration_sec || 0 });
      setImmediate(() => afterCall(call.id));
    }
    res.json({ ok: true });
  });
  app.get('/api/me', (req, res) => res.json({ loggedIn: isLoggedIn(req), passwordRequired: Boolean(config.adminPassword), company: workspace().company }));
  app.use(['/api', '/recordings'], (req, res, next) => (isLoggedIn(req) ? next() : res.status(401).json({ error: 'Please log in' })));

  // ---- status, catalog, settings ----
  app.get('/api/status', (_req, res) => res.json({
    mode: config.voiceMode, activeCalls: activeSessions.size, exotelConfigured: exotelConfigured(), publicUrl: config.publicUrl || null,
    providersReady: Object.keys(PROVIDERS).filter((p) => getSecret(p)), workspace: workspace(),
  }));
  app.get('/api/catalog', (_req, res) => res.json({ providers: PROVIDERS, models: MODELS, voices: VOICES, languages: LANGUAGES, rateKeys: RATE_KEYS }));
  app.get('/api/settings', (_req, res) => res.json({ workspace: workspace(), rates: getSetting('rates', {}), crm: crmSettings() }));
  app.put('/api/settings/workspace', (req, res) => {
    const b = req.body || {}; const w = workspace();
    const next = {
      company: String(b.company ?? w.company).slice(0, 120), timezone: String(b.timezone ?? w.timezone).slice(0, 60),
      currency: String(b.currency ?? w.currency).slice(0, 5), inboundAgentId: String(b.inboundAgentId ?? w.inboundAgentId).slice(0, 60),
    };
    try { new Intl.DateTimeFormat('en', { timeZone: next.timezone }); } catch { throw bad('Unknown time zone'); }
    res.json(setSetting('workspace', next));
  });
  app.put('/api/settings/rates', (req, res) => {
    const out = {};
    for (const [k] of RATE_KEYS) { const v = Number(req.body?.[k]); if (v > 0) out[k] = v; }
    res.json(setSetting('rates', out));
  });

  // ---- providers & keys ----
  app.get('/api/providers', (_req, res) => res.json(providerStatus()));
  app.put('/api/secrets/:name', (req, res) => { setSecret(req.params.name, req.body?.value); res.json(providerStatus()); });
  app.delete('/api/secrets/:name', (req, res) => {
    if (!SECRET_ENV[req.params.name]) throw bad('Unknown setting');
    deleteSecret(req.params.name); res.json(providerStatus());
  });
  app.post('/api/providers/:id/test', wrap(async (req, res) => { await testProvider(req.params.id); res.json({ ok: true }); }));
  app.post('/api/voice-preview', wrap(async (req, res) => {
    const b = req.body || {};
    const chunks = []; let rate = 16000;
    await synthesize({
      provider: b.provider, model: b.model, voice: b.voice, language: b.language, speed: Number(b.speed) || 1,
      text: String(b.text || 'Vanakkam! StarFish India-la irundhu pesuren.').slice(0, 200),
      onAudio: (s, r) => { rate = r; chunks.push(s); },
    });
    const all = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
    let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const pcm = int16ToBuf(all);
    res.setHeader('Content-Type', 'audio/wav');
    res.send(Buffer.concat([wavHeader(pcm.length, rate, 1), pcm]));
  }));

  // ---- agents ----
  app.get('/api/agents', (_req, res) => {
    const stats = Object.fromEntries(getDb().prepare("SELECT agent_id, COUNT(*) AS n, MAX(created_at) AS last FROM calls GROUP BY agent_id").all().map((r) => [r.agent_id, r]));
    res.json(listAgents().map((a) => ({ ...a, calls: stats[a.id]?.n || 0, last_call: stats[a.id]?.last || null })));
  });
  app.post('/api/agents', (req, res) => res.status(201).json(createAgent(req.body || {})));
  app.get('/api/agents/:id', (req, res) => { const a = getAgent(req.params.id); return a ? res.json(a) : res.status(404).json({ error: 'Agent not found' }); });
  app.put('/api/agents/:id', (req, res) => { const a = updateAgent(req.params.id, req.body || {}); return a ? res.json(a) : res.status(404).json({ error: 'Agent not found' }); });
  app.post('/api/agents/:id/duplicate', (req, res) => {
    const a = getAgent(req.params.id); if (!a) return res.status(404).json({ error: 'Agent not found' });
    const { id, created_at, updated_at, ...rest } = a;
    res.status(201).json(createAgent({ ...rest, name: `${a.name} (copy)` }));
  });
  app.delete('/api/agents/:id', (req, res) => (deleteAgent(req.params.id) ? res.json({ ok: true }) : res.status(404).json({ error: 'Agent not found' })));
  app.get('/api/templates', (_req, res) => {
    const dir = path.join(config.root, 'templates');
    const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
      const t = fs.readFileSync(path.join(dir, f), 'utf8');
      const title = (t.match(/^#\s+(.+)/m) || [])[1] || f;
      const first = ((t.split(/^## Opening line\s*$/m)[1] || '').split(/^## /m)[0] || '').trim();
      const prompt = ((t.split(/^## Instructions\s*$/m)[1]) || '').trim();
      return { id: f.replace(/\.md$/, ''), title: title.replace(/\s*\(.*\)$/, ''), first_message: first, system_prompt: prompt };
    }) : [];
    res.json(list);
  });

  // ---- calls ----
  app.get('/api/calls', (req, res) => {
    const { total, calls } = listCalls({
      limit: Math.min(Number(req.query.limit) || 50, 500), offset: Number(req.query.offset) || 0,
      agentId: req.query.agentId || undefined, status: req.query.status || undefined, q: req.query.q || undefined,
      since: req.query.since || undefined, until: req.query.until || undefined,
    });
    const rates = getSetting('rates', {});
    res.json({ total, calls: calls.map((c) => ({ ...c, cost: callCost(c, rates).total, live: activeSessions.has(c.id) })) });
  });
  app.get('/api/calls/:id', (req, res) => {
    const c = getCall(req.params.id);
    if (!c) return res.status(404).json({ error: 'Call not found' });
    const deliveries = getDb().prepare('SELECT * FROM crm_deliveries WHERE call_id = ? ORDER BY created_at DESC').all(c.id);
    res.json({ ...c, agent: c.agent_id ? getAgent(c.agent_id) : null, transcript: getTranscript(c.id), live: activeSessions.has(c.id), cost: callCost(c), deliveries });
  });
  app.post('/api/calls/outbound', wrap(async (req, res) => {
    const agent = getAgent(req.body?.agentId || '');
    if (!agent) throw bad('Choose an agent');
    res.status(201).json(await placeOutboundCall({ agent, to: req.body?.to, lead: { name: req.body?.name || '', fields: {} }, direction: 'outbound' }));
  }));
  app.post('/api/calls/:id/hangup', (req, res) => { const s = activeSessions.get(req.params.id); if (!s) throw bad('This call is not live', 404); s.hangup('ended from dashboard'); res.json({ ok: true }); });
  app.post('/api/calls/:id/crm', wrap(async (req, res) => res.json((await afterCallCrm(req.params.id, { force: true })) || { status: 'skipped' })));
  app.post('/api/calls/:id/summary', wrap(async (req, res) => res.json(await extractLead(req.params.id))));
  app.get('/api/ws-token', (_req, res) => res.json({ token: wsToken(), wsUrl: config.publicUrl ? `${wsBaseUrl()}/ws/browser` : null }));

  // ---- knowledge base ----
  app.get('/api/kb', (_req, res) => {
    const usedBy = {};
    for (const a of listAgents()) for (const id of a.kb_ids) (usedBy[id] = usedBy[id] || []).push(a.name);
    res.json(listDocs().map((d) => ({ ...d, used_by: usedBy[d.id] || [] })));
  });
  app.post('/api/kb', (req, res) => res.status(201).json(saveDoc(req.body || {})));
  app.put('/api/kb/:id', (req, res) => { if (!getDoc(req.params.id)) throw bad('Document not found', 404); res.json(saveDoc({ ...req.body, id: req.params.id })); });
  app.delete('/api/kb/:id', (req, res) => {
    for (const a of listAgents()) if (a.kb_ids.includes(req.params.id)) updateAgent(a.id, { kb_ids: a.kb_ids.filter((x) => x !== req.params.id) });
    res.json({ ok: deleteDoc(req.params.id) });
  });

  // ---- campaigns ----
  app.get('/api/campaigns', (_req, res) => res.json(listCampaigns()));
  app.post('/api/campaigns', (req, res) => res.status(201).json(createCampaign(req.body || {})));
  app.get('/api/campaigns/:id', (req, res) => { const c = getCampaign(req.params.id); if (!c) throw bad('Campaign not found', 404); res.json({ ...c, leads: listLeads(c.id, { status: req.query.status, limit: 500 }) }); });
  for (const [action, status] of [['start', 'running'], ['pause', 'paused']]) {
    app.post(`/api/campaigns/:id/${action}`, (req, res) => {
      const c = setCampaignStatus(req.params.id, status);
      return c ? res.json(c) : res.status(404).json({ error: 'Campaign not found' });
    });
  }
  app.delete('/api/campaigns/:id', (req, res) => res.json({ ok: deleteCampaign(req.params.id) }));

  // ---- CRM ----
  app.put('/api/crm', (req, res) => {
    const b = req.body || {}; const cur = crmSettings();
    const url = String(b.url ?? cur.url).trim();
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw bad('Enter a full webhook URL starting with https://');
    if (b.secret !== undefined) setSecret('crm_secret', b.secret);
    res.json(setSetting('crm', {
      enabled: Boolean(b.enabled ?? cur.enabled), url, minSeconds: Math.max(0, Number(b.minSeconds ?? cur.minSeconds) || 0),
      includeTranscript: Boolean(b.includeTranscript ?? cur.includeTranscript), extractLead: Boolean(b.extractLead ?? cur.extractLead),
      sendFailed: Boolean(b.sendFailed ?? cur.sendFailed),
    }));
  });
  app.post('/api/crm/test', wrap(async (_req, res) => {
    const s = crmSettings(); if (!s.url) throw bad('Add your webhook URL first');
    res.json(await deliver({ event: 'test', payload: testPayload(), url: s.url }));
  }));
  app.get('/api/crm/deliveries', (_req, res) => res.json(listDeliveries(100)));
  app.get('/api/crm/defaults', (_req, res) => res.json(CRM_DEFAULTS));

  // ---- overview & usage ----
  app.get('/api/overview', (_req, res) => {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const { calls } = listCalls({ limit: 5000, since });
    const rates = getSetting('rates', {});
    const byDay = {}; let minutes = 0; let answered = 0; let cost = 0; let booked = 0;
    for (const c of calls) {
      const d = c.created_at.slice(0, 10);
      byDay[d] = byDay[d] || { calls: 0, answered: 0 };
      byDay[d].calls += 1;
      const ok = c.status === 'completed' && (c.duration_sec || 0) > 0;
      if (ok) { answered += 1; byDay[d].answered += 1; minutes += (c.duration_sec || 0) / 60; }
      if (['booked', 'interested'].includes(c.summary?.outcome)) booked += 1;
      cost += callCost(c, rates).total;
    }
    const outcomes = {};
    for (const c of calls) if (c.summary?.outcome) outcomes[c.summary.outcome] = (outcomes[c.summary.outcome] || 0) + 1;
    const crm = getDb().prepare("SELECT status, COUNT(*) AS n FROM crm_deliveries WHERE created_at >= ? AND event != 'test' GROUP BY status").all(since);
    res.json({
      calls: calls.length, answered, minutes, cost, hotLeads: booked, byDay, outcomes,
      crm: Object.fromEntries(crm.map((r) => [r.status, r.n])), live: [...activeSessions.values()].map((s) => ({ id: s.call.id, agent: s.agent.name, channel: s.channel, startedAt: s.startedAt })),
      recent: calls.slice(0, 8).map((c) => ({ id: c.id, agent_name: c.agent_name, to_number: c.to_number, from_number: c.from_number, direction: c.direction, status: c.status, duration_sec: c.duration_sec, created_at: c.created_at, summary: c.summary, lead: c.lead })),
      campaignsRunning: listCampaigns().filter((c) => c.status === 'running').length, agents: listAgents().length,
    });
  });
  app.get('/api/usage', (req, res) => {
    const r = monthRange(req.query.month);
    const { calls } = listCalls({ limit: 100000, since: r.since, until: r.until });
    const rates = getSetting('rates', {});
    const byKey = {}; const byAgent = {}; const byDay = {}; let total = 0; let minutes = 0;
    for (const c of calls) {
      const cc = callCost(c, rates);
      total += cc.total; minutes += (c.duration_sec || 0) / 60;
      for (const l of cc.lines) { const k = byKey[l.key] = byKey[l.key] || { key: l.key, label: l.label, unit: l.unit, qty: 0, amount: 0, rate: l.rate }; k.qty += l.qty; k.amount += l.amount; }
      const a = byAgent[c.agent_name || 'Deleted agent'] = byAgent[c.agent_name || 'Deleted agent'] || { calls: 0, minutes: 0, amount: 0 };
      a.calls += 1; a.minutes += (c.duration_sec || 0) / 60; a.amount += cc.total;
      const d = c.created_at.slice(0, 10); byDay[d] = (byDay[d] || 0) + cc.total;
    }
    res.json({ month: r.label, calls: calls.length, minutes, total, currency: workspace().currency, lines: Object.values(byKey), byAgent, byDay, missingRates: Object.values(byKey).filter((k) => !k.rate).map((k) => k.label) });
  });

  app.get('/recordings/:file', (req, res) => {
    const file = path.basename(req.params.file);
    const full = path.join(config.dataDir, 'recordings', file);
    if (!/^[\w-]+\.wav$/.test(file) || !fs.existsSync(full)) return res.status(404).end();
    res.sendFile(full);
  });

  app.use(express.static(path.join(config.root, 'public'), { extensions: ['html'] }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || 'Something went wrong' });
  });
  return app;
}

export function startServer({ port = config.port, host = config.host, dbFile, runCampaigns = true } = {}) {
  openDb(dbFile);
  const app = createApp();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/ws/exotel') {
      if (!checkStreamAuth(req)) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => handleExotelSocket(ws));
    } else if (url.pathname === '/ws/browser') {
      if (!isLoggedIn(req) && !wsTokenOk(url.searchParams.get('token'))) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => handleBrowserSocket(ws, url));
    } else socket.destroy();
  });
  if (runCampaigns) startCampaignRunner();
  return new Promise((resolve) => server.listen(port, host, () => resolve({ server, port: server.address().port })));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  startServer().then(({ port }) => {
    console.log(`StarFish Voice running on http://localhost:${port}`);
    console.log(`Mode: ${config.voiceMode}. Providers with keys: ${Object.keys(PROVIDERS).filter((p) => getSecret(p)).join(', ') || 'none yet (add them in Integrations)'}`);
    if (!config.adminPassword) console.log('Note: ADMIN_PASSWORD is not set, so anyone with the address can open the dashboard.');
  });
}
