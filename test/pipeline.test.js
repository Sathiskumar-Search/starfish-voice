// Pipeline engine (speech to text -> model -> voice) against fake Sarvam and OpenAI servers.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const tone = (ms, rate = 16000) => {
  const n = (rate * ms) / 1000; const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b;
};
let llmTurn = 0; const seen = [];
const fake = http.createServer((q, r) => {
  const body = []; q.on('data', (d) => body.push(d));
  q.on('end', () => {
    seen.push(q.url);
    if (q.url === '/speech-to-text') { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ transcript: 'enakku price venum' })); }
    if (q.url === '/text-to-speech') { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ audios: [tone(300).toString('base64')] })); }
    if (q.url === '/v1/chat/completions') {
      const msgs = JSON.parse(Buffer.concat(body)).messages;
      if (/Transcript of a phone call/.test(msgs.at(-1).content)) {
        r.setHeader('content-type', 'text/event-stream');
        r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"name":"Ramesh","outcome":"interested","lead_score":70,"summary":"Asked for price."}' } }] })}\n\n`);
        return r.end('data: [DONE]\n\n');
      }
      llmTurn += 1;
      const parts = llmTurn === 1 ? ['Vanakkam! ', 'Naan Kavya.'] : ['Ten kg washer 2.28 lakh. ', 'Nandri! [[END_CALL]]'];
      r.setHeader('content-type', 'text/event-stream');
      for (const p of parts) r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`);
      r.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 10 } })}\n\n`);
      return r.end('data: [DONE]\n\n');
    }
    r.statusCode = 404; r.end();
  });
});
let hooks = [];
const hook = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { hooks.push({ headers: q.headers, body: JSON.parse(b) }); r.end('ok'); }); });
await new Promise((res) => fake.listen(0, res));
await new Promise((res) => hook.listen(0, res));

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-pipe-'));
Object.assign(process.env, {
  VOICE_MODE: 'live', DATA_DIR: dataDir, SARVAM_API_KEY: 'sk_sarvam', OPENAI_API_KEY: 'sk-openai', ADMIN_PASSWORD: '',
  SARVAM_BASE_URL: `http://127.0.0.1:${fake.address().port}`, OPENAI_BASE_URL: `http://127.0.0.1:${fake.address().port}`,
});
const { startServer } = await import('../src/server.js');
const { server, port } = await startServer({ port: 0, host: '127.0.0.1', dbFile: path.join(dataDir, 'db.sqlite'), runCampaigns: false });
const base = `http://127.0.0.1:${port}`;
const api = async (p, opts = {}) => {
  const r = await fetch(base + p, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const wait = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 100)); } };

test.after(() => { server.close(); fake.close(); hook.close(); });

test('pipeline call: greets, hears the caller, answers, hangs up, tracks usage and posts to the CRM', async () => {
  const agent = (await api('/api/agents', { method: 'POST', body: { name: 'Kavya', engine: 'pipeline', llm_provider: 'openai', stt_provider: 'sarvam', tts_provider: 'sarvam', tts_voice: 'kavya' } })).body;
  assert.equal((await api('/api/crm', { method: 'PUT', body: { enabled: true, url: `http://127.0.0.1:${hook.address().port}/hook`, minSeconds: 0, secret: 'shh' } })).status, 200);
  // A real phone call is needed for automatic CRM delivery; browser test calls are sent on demand.
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/browser?agentId=${agent.id}`);
  const events = []; let audio = 0;
  ws.on('message', (d, bin) => { if (bin) audio += d.length; else events.push(JSON.parse(d)); });
  await new Promise((r) => ws.once('open', r));
  await wait(() => events.some((e) => e.type === 'line' && e.role === 'agent'));
  const frame = (loud) => { const b = Buffer.alloc(3200); for (let i = 0; i < 1600; i++) b.writeInt16LE(loud ? Math.round(Math.sin(i / 3) * 8000) : 0, i * 2); return b; };
  for (let i = 0; i < 6; i++) { ws.send(frame(true)); await new Promise((r) => setTimeout(r, 50)); }
  for (let i = 0; i < 10; i++) { ws.send(frame(false)); await new Promise((r) => setTimeout(r, 50)); }
  await wait(() => events.some((e) => e.type === 'ended'));
  assert.ok(audio > 0, 'agent audio reached the browser');
  const lines = events.filter((e) => e.type === 'line').map((e) => `${e.role}: ${e.text}`);
  assert.deepEqual(lines.slice(0, 3), ['agent: Vanakkam! Naan Kavya.', 'caller: enakku price venum', 'agent: Ten kg washer 2.28 lakh. Nandri!']);

  const { calls } = (await api('/api/calls')).body;
  const call = await wait(async () => { const c = (await api(`/api/calls/${calls[0].id}`)).body; return c.summary && c; });
  assert.equal(call.usage.engine, 'pipeline');
  assert.equal(call.usage.llm.inputTokens, 200);
  assert.ok(call.usage.tts.chars > 20);
  assert.equal(call.summary.outcome, 'interested');
  const sent = (await api(`/api/calls/${call.id}/crm`, { method: 'POST' })).body;
  assert.equal(sent.status, 'delivered');
  const h = hooks.at(-1);
  assert.equal(h.headers['x-starfish-event'], 'call.completed');
  assert.match(h.headers['x-starfish-signature'], /^sha256=[0-9a-f]{64}$/);
  assert.equal(h.body.lead.name, 'Ramesh');
  assert.equal(h.body.transcript.length, 3);
});

test('API keys are stored encrypted and never returned', async () => {
  await api('/api/secrets/elevenlabs', { method: 'PUT', body: { value: 'el-secret-value-9876' } });
  const p = (await api('/api/providers')).body;
  const el = p.providers.find((x) => x.id === 'elevenlabs');
  assert.equal(el.key.set, true);
  assert.equal(el.key.hint, '••••9876');
  assert.ok(!JSON.stringify(p).includes('el-secret-value'));
  const { DatabaseSync } = await import('node:sqlite');
  const row = new DatabaseSync(path.join(dataDir, 'db.sqlite')).prepare("SELECT value FROM secrets WHERE name = 'elevenlabs'").get();
  assert.ok(!row.value.includes('el-secret-value'));
});

test('campaign lead lists are cleaned and Exotel is required to start', async () => {
  const agent = (await api('/api/agents')).body[0];
  const c = (await api('/api/campaigns', { method: 'POST', body: { name: 'Expo', agent_id: agent.id, leads: [{ name: 'A', phone: '98402 11118', city: 'Salem' }, { phone: '+919840211118' }, { phone: '12' }] } })).body;
  assert.equal(c.stats.total, 1);
  assert.equal(c.skipped, 1);
  const start = await api(`/api/campaigns/${c.id}/start`, { method: 'POST' });
  assert.equal(start.status, 400);
  const { inWindow } = await import('../src/campaigns.js');
  assert.equal(inWindow({ days: [0, 1, 2, 3, 4, 5, 6], call_from: '00:00', call_to: '23:59' }), true);
  assert.equal(inWindow({ days: [], call_from: '00:00', call_to: '23:59' }), false);
});
