// One live call: connects a transport (browser or Exotel) to a voice engine,
// records both sides and saves the transcript.
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { resample, CallRecorder } from './audio.js';
import { createEngine } from './voice/index.js';
import { addTranscriptLine, updateCall } from './db.js';
import { afterCall } from './afterCall.js';

export const activeSessions = new Map();

export class CallSession {
  /**
   * @param {object} p
   * @param {object} p.call      call row
   * @param {object} p.agent     agent row
   * @param {string} p.channel   "browser" | "exotel"
   * @param {object} p.transport { inputRate, outputRate, sendAudio(Int16Array), clear(), flush()?, hangup(reason) }
   * @param {function} [p.onEvent] receives { type, ... } for live UI updates
   */
  constructor({ call, agent, channel, transport, onEvent }) {
    this.call = call;
    this.agent = agent;
    this.channel = channel;
    this.transport = transport;
    this.onEvent = onEvent || (() => {});
    this.recorder = new CallRecorder(16000);
    this.startedAt = Date.now();
    this.buffer = { role: null, text: '', atMs: 0 };
    this.ended = false;
    this.hangupTimer = null;
  }

  async start() {
    activeSessions.set(this.call.id, this);
    updateCall(this.call.id, { status: 'in-progress', started_at: new Date().toISOString() });
    try {
      this.engine = await createEngine({
        agent: this.agent,
        inputRate: this.transport.inputRate,
        channel: this.channel,
        vars: { ...(this.call.lead || {}), phone: this.call.direction === 'inbound' ? this.call.from_number : this.call.to_number },
        events: {
          onAudio: (s, rate) => this.agentAudio(s, rate),
          onInterrupted: () => this.interrupted(),
          onTranscript: (role, text) => this.transcript(role, text),
          onTurnComplete: () => { this.flushTranscript(); this.transport.flush?.(); },
          onEndCall: (reason) => this.agentEndsCall(reason),
          onClose: (reason) => { if (!this.ended) this.end(`engine closed: ${reason}`); },
          onError: (err) => {
            console.error(`[call ${this.call.id}] engine error:`, err?.message || err);
            this.onEvent({ type: 'error', message: String(err?.message || err) });
          },
        },
      });
    } catch (err) {
      updateCall(this.call.id, { status: 'failed', error: String(err.message || err), ended_at: new Date().toISOString() });
      activeSessions.delete(this.call.id);
      this.ended = true;
      setImmediate(() => afterCall(this.call.id));
      throw err;
    }
    updateCall(this.call.id, { engine_label: this.engine.label || null });
    const maxSec = this.agent.max_call_seconds || config.maxCallSeconds;
    this.maxTimer = setTimeout(() => this.hangup('max call length reached'), maxSec * 1000);
    this.onEvent({ type: 'started', callId: this.call.id });
    this.engine.start();
  }

  /** Audio from the caller, at this.transport.inputRate. */
  callerAudio(samples) {
    if (this.ended) return;
    this.recorder.addCaller(samples, this.transport.inputRate);
    this.engine?.sendAudio(samples);
  }

  agentAudio(samples, rate) {
    if (this.ended) return;
    this.recorder.addAgent(samples, rate);
    this.transport.sendAudio(resample(samples, rate, this.transport.outputRate));
  }

  interrupted() {
    this.recorder.interruptAgent();
    this.transport.clear();
    if (this.buffer.role === 'agent') this.buffer.text += ' [interrupted]';
    this.flushTranscript();
    this.onEvent({ type: 'interrupted' });
  }

  transcript(role, text) {
    if (role === 'system') {
      this.flushTranscript();
      this.saveLine('system', text, Date.now() - this.startedAt);
      return;
    }
    if (this.buffer.role && this.buffer.role !== role) this.flushTranscript();
    if (!this.buffer.role) this.buffer = { role, text: '', atMs: Date.now() - this.startedAt };
    this.buffer.text += text;
    this.onEvent({ type: 'partial', role, text: this.buffer.text });
  }

  flushTranscript() {
    const { role, text, atMs } = this.buffer;
    this.buffer = { role: null, text: '', atMs: 0 };
    const clean = text.replace(/\s+/g, ' ').trim();
    if (role && clean) this.saveLine(role, clean, atMs);
  }

  saveLine(role, text, atMs) {
    addTranscriptLine(this.call.id, role, text, atMs);
    this.onEvent({ type: 'line', role, text, atMs });
  }

  agentEndsCall(reason) {
    this.saveLine('system', `Agent ended the call (${reason}).`, Date.now() - this.startedAt);
    // Let the goodbye finish playing before hanging up.
    clearTimeout(this.hangupTimer);
    this.hangupTimer = setTimeout(() => this.hangup(reason), this.recorder.agentRemainingMs() + 800);
  }

  hangup(reason) {
    if (this.ended) return;
    try { this.transport.hangup(reason); } catch { /* transport already gone */ }
    this.end(reason);
  }

  end(reason = 'ended') {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.maxTimer);
    clearTimeout(this.hangupTimer);
    this.flushTranscript();
    try { this.engine?.close(); } catch { /* ignore */ }
    let recording = null;
    let duration = (Date.now() - this.startedAt) / 1000;
    try {
      const dir = path.join(config.dataDir, 'recordings');
      fs.mkdirSync(dir, { recursive: true });
      recording = `${this.call.id}.wav`;
      this.recorder.save(path.join(dir, recording));
    } catch (err) {
      console.error(`[call ${this.call.id}] could not save recording:`, err.message);
      recording = null;
    }
    let usage = {};
    try { usage = this.engine?.usage?.() || {}; } catch { /* ignore */ }
    updateCall(this.call.id, {
      status: 'completed', ended_at: new Date().toISOString(), duration_sec: Math.round(duration * 10) / 10,
      end_reason: reason, recording_file: recording, usage_json: JSON.stringify(usage),
    });
    activeSessions.delete(this.call.id);
    this.onEvent({ type: 'ended', reason });
    setImmediate(() => afterCall(this.call.id));
  }
}
