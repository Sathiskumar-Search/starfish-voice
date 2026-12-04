// End-to-end calls with the mock voice engine: browser test call, Exotel stream, outbound API, login.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tone, openWs, sleep, waitUntil } from './helpers.js';

// Fake Exotel REST API that records what we send.
const exotelRequests = [];
const fakeExotel = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    exotelRequests.push({ url: req.url, auth: req.headers.authorization, body: new URLSearchParams(body) });
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ Call: { Sid: 'exo-sid-123', Status: 'in-progress' } }));
  });
});
await new Promise((r) => fakeExotel.listen(0, r));

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-test-'));
Object.assign(process.env, {
  VOICE_MODE: 'mock', DATA_DIR: dataDir, ADMIN_PASSWORD: 'letmein', SESSION_SECRET: 'test-secret',
  PUBLIC_URL: 'https://voice.example.com',
  EXOTEL_SID: 'searchengineers1', EXOTEL_API_KEY: 'key', EXOTEL_API_TOKEN: 'token',
  EXOTEL_CALLER_ID: '08012345678', EXOTEL_FLOW_ID: '777',
  EXOTEL_API_BASE_URL: `http://127.0.0.1:${fakeExotel.address().port}`,
  EXOTEL_STREAM_USER: 'exo', EXOTEL_STREAM_PASSWORD: 'stream-pass',
});
const { startServer } = await import('../src/server.js');
const { server, port } = await startServer({ port: 0 });
const base = `http://127.0.0.1:${port}`;

let cookie = '';
async function api(p, opts = {}) {
  const res = await fetch(base + p, {
    ...opts, headers: { 'Content-Type': 'application/json', cookie, ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}

test.after(() => { server.close(); fakeExotel.close(); });

let agent;

test('dashboard API needs a login', async () => {
  assert.equal((await api('/api/agents')).status, 401);
  assert.equal((await api('/api/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  const ok = await api('/api/login', { method: 'POST', body: { password: 'letmein' } });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await api('/api/agents')).status, 200);
});

test('agents can be created, edited and validated', async () => {
  assert.equal((await api('/api/agents', { method: 'POST', body: { name: '  ' } })).status, 400);
  const created = await api('/api/agents', { method: 'POST', body: { name: 'Riya', language: 'hi-IN', voice: 'Aoede', first_message: 'Namaste!', system_prompt: 'You call dental leads.' } });
  assert.equal(created.status, 201);
  agent = created.body;
  const edited = await api(`/api/agents/${agent.id}`, { method: 'PUT', body: { first_message: 'Namaste, Riya here.' } });
  assert.equal(edited.body.first_message, 'Namaste, Riya here.');
  assert.equal(edited.body.language, 'hi-IN');
  agent = edited.body;
});

test('browser test call: greeting, replies, agent hangs up, recording and transcript saved', async () => {
  await assert.rejects(openWs(`ws://127.0.0.1:${port}/ws/browser?agentId=${agent.id}`).opened); // no cookie
  const ws = openWs(`ws://127.0.0.1:${port}/ws/browser?agentId=${agent.id}`, { headers: { cookie } });
  await ws.opened;
  const started = await ws.waitFor((m) => m.type === 'started');
  await ws.waitFor((m) => m.binary); // greeting audio
  await ws.waitFor((m) => m.type === 'line' && m.role === 'agent' && m.text === 'Namaste, Riya here.');
  for (let i = 0; i < 32; i++) { ws.send(tone(100, 16000)); await sleep(15); }
  await ws.waitFor((m) => m.type === 'line' && m.role === 'caller');
  const ended = await ws.waitFor((m) => m.type === 'ended', 8000);
  assert.match(ended.reason, /mock: three turns done/);
  await ws.closed;

  const call = await waitUntil(async () => { const c = (await api(`/api/calls/${started.callId}`)).body; return c.status === 'completed' && c; });
  assert.equal(call.channel, 'browser');
  assert.ok(call.transcript.filter((l) => l.role === 'agent').length >= 4);
  assert.ok(call.transcript.some((l) => l.role === 'system' && /Agent ended the call/.test(l.text)));
  const rec = await fetch(`${base}/recordings/${call.recording_file}`, { headers: { cookie } });
  assert.equal(rec.status, 200);
  assert.equal(Buffer.from(await rec.arrayBuffer()).toString('ascii', 8, 12), 'WAVE');
  assert.equal((await fetch(`${base}/recordings/${call.recording_file}`)).status, 401);
});

test('outbound call is sent to Exotel with the right parameters', async () => {
  assert.equal((await api('/api/calls/outbound', { method: 'POST', body: { agentId: agent.id, to: '123' } })).status, 400);
  const res = await api('/api/calls/outbound', { method: 'POST', body: { agentId: agent.id, to: '98765 43210' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.status, 'ringing');
  assert.equal(res.body.exotel_call_sid, 'exo-sid-123');
  const r = exotelRequests.at(-1);
  assert.equal(r.url, '/v1/Accounts/searchengineers1/Calls/connect.json');
  assert.equal(r.auth, `Basic ${Buffer.from('key:token').toString('base64')}`);
  assert.equal(r.body.get('From'), '+919876543210');
  assert.equal(r.body.get('CallerId'), '08012345678');
  assert.equal(r.body.get('Url'), 'http://my.exotel.com/searchengineers1/exoml/start_voice/777');
  assert.equal(r.body.get('StatusCallback'), 'https://voice.example.com/api/exotel/status');
  assert.equal(r.body.get('CustomField'), res.body.id);
});

test('Exotel stream: needs auth, matches the outbound call, speaks in valid chunks, hangs up', async () => {
  const urlRes = await fetch(`${base}/api/exotel/stream-url`, { headers: { authorization: `Basic ${Buffer.from('exo:stream-pass').toString('base64')}` } });
  assert.equal((await urlRes.json()).url, 'wss://exo:stream-pass@voice.example.com/ws/exotel?sample-rate=16000');
  assert.equal((await fetch(`${base}/api/exotel/stream-url`)).status, 401);
  await assert.rejects(openWs(`ws://127.0.0.1:${port}/ws/exotel`).opened);

  const ws = openWs(`ws://exo:stream-pass@127.0.0.1:${port}/ws/exotel`);
  await ws.opened;
  ws.send(JSON.stringify({ event: 'connected' }));
  ws.send(JSON.stringify({
    event: 'start', sequence_number: 1, stream_sid: 'MZ1',
    start: { stream_sid: 'MZ1', call_sid: 'exo-sid-123', account_sid: 'searchengineers1', from: '09876543210', to: '08012345678',
      custom_parameters: {}, media_format: { encoding: 'raw', sample_rate: '16000', bit_rate: '256' } },
  }));
  const first = await ws.waitFor((m) => m.event === 'media');
  assert.equal(first.stream_sid, 'MZ1');
  for (let i = 0; i < 32; i++) {
    ws.send(JSON.stringify({ event: 'media', stream_sid: 'MZ1', media: { chunk: i, timestamp: String(i * 100), payload: tone(100, 16000).toString('base64') } }));
    await sleep(15);
  }
  ws.send(JSON.stringify({ event: 'dtmf', stream_sid: 'MZ1', dtmf: { digit: '5', duration: '100' } }));
  const closed = await Promise.race([ws.closed, sleep(10000).then(() => null)]);
  assert.ok(closed, 'server should hang up after the agent ends the call');

  for (const m of ws.messages.filter((x) => x.event === 'media')) {
    const n = Buffer.from(m.media.payload, 'base64').length;
    assert.equal(n % 320, 0);
    assert.ok(n >= 3200);
  }
  const outbound = exotelRequests.at(-1).body.get('CustomField');
  const call = await waitUntil(async () => { const c = (await api(`/api/calls/${outbound}`)).body; return c.status === 'completed' && c; });
  assert.equal(call.direction, 'outbound');
  assert.equal(call.agent_id, agent.id);
  assert.ok(call.transcript.some((l) => l.role === 'system' && l.text === 'Caller pressed 5'));
  assert.ok(call.recording_file);
});

test('inbound Exotel call with no matching record uses the default agent', async () => {
  const ws = openWs(`ws://exo:stream-pass@127.0.0.1:${port}/ws/exotel`);
  await ws.opened;
  ws.send(JSON.stringify({ event: 'start', stream_sid: 'MZ2', start: { stream_sid: 'MZ2', call_sid: 'inbound-1', from: '+919999988888', to: '08012345678', media_format: { sample_rate: '8000' } } }));
  await ws.waitFor((m) => m.event === 'media');
  ws.send(JSON.stringify({ event: 'stop', stream_sid: 'MZ2', stop: { reason: 'callended' } }));
  ws.close();
  const calls = await waitUntil(async () => {
    const list = (await api('/api/calls')).body.calls;
    const c = list.find((x) => x.exotel_call_sid === 'inbound-1');
    return c && c.status === 'completed' && c;
  });
  assert.equal(calls.direction, 'inbound');
  assert.equal(calls.end_reason, 'caller hung up');
});

test('status callback marks unanswered calls as failed', async () => {
  const res = await api('/api/calls/outbound', { method: 'POST', body: { agentId: agent.id, to: '+919812345678' } });
  await fetch(`${base}/api/exotel/status`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ CallSid: 'x', Status: 'no-answer', CustomField: res.body.id }) });
  const c = (await api(`/api/calls/${res.body.id}`)).body;
  assert.equal(c.status, 'failed');
  assert.equal(c.end_reason, 'no-answer');
});
