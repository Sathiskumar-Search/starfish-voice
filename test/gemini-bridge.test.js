// Runs the real Gemini engine code (via @google/genai) against a fake Gemini Live server,
// with an Exotel stream on the other side.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { tone, openWs, sleep, waitUntil } from './helpers.js';

const seen = { setup: null, texts: [], audioSamples: 0, mimeTypes: new Set(), toolResponses: [], path: null };
const fakeGemini = new WebSocketServer({ port: 0 });
fakeGemini.on('connection', (ws, req) => {
  seen.path = req.url;
  const send = (obj) => ws.send(JSON.stringify(obj));
  const speak = (text) => {
    const audio = tone(600, 24000, 500);
    for (let i = 0; i < audio.length; i += 4800) send({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio.subarray(i, i + 4800).toString('base64') } }] } } });
    const mid = Math.floor(text.length / 2);
    send({ serverContent: { outputTranscription: { text: text.slice(0, mid) } } });
    send({ serverContent: { outputTranscription: { text: text.slice(mid) } } });
    send({ serverContent: { turnComplete: true } });
  };
  let replied = false;
  ws.on('message', (data) => {
    const msg = JSON.parse(String(data));
    if (msg.setup) { seen.setup = msg.setup; send({ setupComplete: {} }); return; }
    if (msg.realtimeInput?.text) { seen.texts.push(msg.realtimeInput.text); speak('Hello, this is Riya from Arasu Dental.'); return; }
    if (msg.realtimeInput?.audio) {
      seen.mimeTypes.add(msg.realtimeInput.audio.mimeType);
      seen.audioSamples += Buffer.from(msg.realtimeInput.audio.data, 'base64').length / 2;
      if (!replied && seen.audioSamples >= 16000) {
        replied = true;
        send({ serverContent: { inputTranscription: { text: 'I need ' } } });
        send({ serverContent: { inputTranscription: { text: 'a cleaning appointment' } } });
        send({ serverContent: { interrupted: true } });
        speak('Sure, Monday at 11 works. Goodbye!');
        send({ toolCall: { functionCalls: [{ id: 'fc-1', name: 'end_call', args: { reason: 'visit booked' } }] } });
      }
      return;
    }
    if (msg.toolResponse) seen.toolResponses.push(msg.toolResponse);
  });
});
await new Promise((r) => fakeGemini.on('listening', r));

Object.assign(process.env, {
  VOICE_MODE: 'live', GEMINI_API_KEY: 'test-key', GEMINI_LIVE_MODEL: 'gemini-4-live',
  GEMINI_BASE_URL: `http://127.0.0.1:${fakeGemini.address().port}`,
  DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'vd-gem-')), ADMIN_PASSWORD: '',
});
const { startServer } = await import('../src/server.js');
const { server, port } = await startServer({ port: 0 });
const base = `http://127.0.0.1:${port}`;
test.after(() => { server.close(); fakeGemini.close(); });

test('Gemini Live bridge: setup, greeting, barge-in, transcript, end_call hang-up', async () => {
  const agent = await (await fetch(`${base}/api/agents`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Riya', language: 'ta-IN', voice: 'Aoede', realtime_model: 'gemini-4-live', first_message: 'Vanakkam! Riya from Arasu Dental here.', system_prompt: 'You book dental visits for Arasu Dental Care, Coimbatore.' }),
  })).json();

  const ws = openWs(`ws://127.0.0.1:${port}/ws/exotel`);
  await ws.opened;
  ws.send(JSON.stringify({ event: 'start', stream_sid: 'MZg', start: { stream_sid: 'MZg', call_sid: 'g-1', from: '+919876500000', to: '08012345678', custom_parameters: { agent_id: agent.id }, media_format: { sample_rate: '8000' } } }));

  await ws.waitFor((m) => m.event === 'media');
  for (let i = 0; i < 25; i++) {
    ws.send(JSON.stringify({ event: 'media', stream_sid: 'MZg', media: { payload: tone(100, 8000).toString('base64') } }));
    await sleep(10);
  }
  await ws.waitFor((m) => m.event === 'clear', 5000);
  const closed = await Promise.race([ws.closed, sleep(8000).then(() => null)]);
  assert.ok(closed, 'call should hang up after end_call');

  // What we sent to Gemini
  assert.match(seen.path, /BidiGenerateContent\?key=test-key/);
  assert.equal(seen.setup.model, 'models/gemini-4-live');
  const setupJson = JSON.stringify(seen.setup);
  assert.match(setupJson, /AUDIO/);
  assert.match(setupJson, /"voiceName":"Aoede"/);
  assert.match(setupJson, /Arasu Dental Care, Coimbatore/);
  assert.match(setupJson, /Speak mainly in Tamil/);
  assert.match(setupJson, /end_call/);
  assert.ok('inputAudioTranscription' in seen.setup && 'outputAudioTranscription' in seen.setup);
  assert.match(seen.texts[0], /Vanakkam! Riya from Arasu Dental here\./);
  assert.deepEqual([...seen.mimeTypes], ['audio/pcm;rate=8000']);
  assert.equal(seen.toolResponses[0].functionResponses[0].id, 'fc-1');

  // What reached Exotel: 8 kHz chunks in valid sizes
  for (const m of ws.messages.filter((x) => x.event === 'media')) {
    const n = Buffer.from(m.media.payload, 'base64').length;
    assert.ok(n % 320 === 0 && n >= 3200, `bad chunk size ${n}`);
  }

  // What we stored
  const call = await waitUntil(async () => {
    const list = (await (await fetch(`${base}/api/calls`)).json()).calls;
    const c = list.find((x) => x.exotel_call_sid === 'g-1');
    return c?.status === 'completed' && (await (await fetch(`${base}/api/calls/${c.id}`)).json());
  });
  const lines = call.transcript.map((l) => `${l.role}: ${l.text}`);
  assert.ok(lines.includes('agent: Hello, this is Riya from Arasu Dental.'), lines.join('\n'));
  assert.ok(lines.includes('caller: I need a cleaning appointment'), lines.join('\n'));
  assert.ok(lines.includes('agent: Sure, Monday at 11 works. Goodbye!'), lines.join('\n'));
  assert.ok(lines.some((l) => l.includes('Agent ended the call (visit booked)')));
  assert.equal(call.end_reason, 'visit booked');
  assert.ok(call.duration_sec > 0);
});
