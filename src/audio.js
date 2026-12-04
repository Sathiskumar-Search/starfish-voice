// PCM16 helpers: resampling, chunking for Exotel, and a two-channel call recorder.
import fs from 'node:fs';

/** Buffer of little-endian 16-bit samples -> Int16Array (copies, so alignment is always safe). */
export function bufToInt16(buf) {
  const n = Math.floor(buf.length / 2);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(i * 2);
  return out;
}

export function int16ToBuf(samples) {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(samples[i], i * 2);
  return buf;
}

/**
 * Linear-interpolation resampler. When downsampling, a short moving average first
 * removes most energy above the new Nyquist frequency so speech does not alias.
 */
export function resample(samples, fromRate, toRate) {
  if (fromRate === toRate || samples.length === 0) return samples;
  let src = samples;
  if (toRate < fromRate) {
    const win = Math.max(1, Math.round(fromRate / toRate));
    if (win > 1) {
      const smoothed = new Int16Array(samples.length);
      let acc = 0;
      for (let i = 0; i < samples.length; i++) {
        acc += samples[i];
        if (i >= win) acc -= samples[i - win];
        smoothed[i] = Math.round(acc / Math.min(i + 1, win));
      }
      src = smoothed;
    }
  }
  const ratio = fromRate / toRate;
  const outLen = Math.floor(src.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, src.length - 1);
    const frac = pos - i0;
    out[i] = Math.round(src[i0] * (1 - frac) + src[i1] * frac);
  }
  return out;
}

/**
 * Collects outgoing audio and releases it in chunks Exotel accepts:
 * at least 100 ms, a multiple of 320 bytes, and well under the 100 KB limit.
 */
export class ExotelChunker {
  constructor(sampleRate, onChunk) {
    const minBytes = Math.max(3200, (sampleRate / 10) * 2);
    this.chunkBytes = Math.ceil(minBytes / 320) * 320;
    this.onChunk = onChunk;
    this.pending = Buffer.alloc(0);
  }
  push(buf) {
    this.pending = this.pending.length ? Buffer.concat([this.pending, buf]) : buf;
    while (this.pending.length >= this.chunkBytes) {
      this.onChunk(this.pending.subarray(0, this.chunkBytes));
      this.pending = this.pending.subarray(this.chunkBytes);
    }
  }
  /** Sends what is left, padded with silence up to a full chunk. */
  flush() {
    if (!this.pending.length) return;
    const padded = Buffer.alloc(this.chunkBytes);
    this.pending.copy(padded);
    this.pending = Buffer.alloc(0);
    this.onChunk(padded);
  }
  clear() {
    this.pending = Buffer.alloc(0);
  }
}

class GrowableInt16 {
  constructor() { this.data = new Int16Array(16000 * 30); this.length = 0; }
  ensure(n) {
    if (n <= this.data.length) return;
    let size = this.data.length;
    while (size < n) size *= 2;
    const next = new Int16Array(size);
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }
  writeAt(pos, samples) {
    this.ensure(pos + samples.length);
    this.data.set(samples, pos);
    this.length = Math.max(this.length, pos + samples.length);
  }
  truncateTo(pos) {
    if (pos < this.length) { this.data.fill(0, pos, this.length); this.length = pos; }
  }
}

/**
 * Records a call as a stereo WAV: left = caller, right = agent, both at one rate.
 * Caller audio lands at the wall-clock time it arrived. Agent audio arrives faster than
 * real time, so it is queued after whatever the agent is still "saying".
 */
export class CallRecorder {
  constructor(rate = 16000) {
    this.rate = rate;
    this.start = Date.now();
    this.caller = new GrowableInt16();
    this.agent = new GrowableInt16();
    this.agentCursor = 0;
  }
  nowPos() { return Math.floor(((Date.now() - this.start) / 1000) * this.rate); }
  addCaller(samples, rate) {
    const s = resample(samples, rate, this.rate);
    this.caller.writeAt(Math.max(this.nowPos() - s.length, 0), s);
  }
  addAgent(samples, rate) {
    const s = resample(samples, rate, this.rate);
    const pos = Math.max(this.agentCursor, this.nowPos());
    this.agent.writeAt(pos, s);
    this.agentCursor = pos + s.length;
  }
  /** Caller barged in: drop agent audio that had not been played yet. */
  interruptAgent() {
    const pos = this.nowPos();
    if (this.agentCursor > pos) { this.agent.truncateTo(pos); this.agentCursor = pos; }
  }
  /** Milliseconds until queued agent audio finishes playing. */
  agentRemainingMs() {
    return Math.max(0, ((this.agentCursor - this.nowPos()) / this.rate) * 1000);
  }
  save(file) {
    const frames = Math.max(this.caller.length, this.agent.length);
    const data = Buffer.alloc(frames * 4);
    for (let i = 0; i < frames; i++) {
      data.writeInt16LE(i < this.caller.length ? this.caller.data[i] : 0, i * 4);
      data.writeInt16LE(i < this.agent.length ? this.agent.data[i] : 0, i * 4 + 2);
    }
    fs.writeFileSync(file, Buffer.concat([wavHeader(data.length, this.rate, 2), data]));
    return frames / this.rate;
  }
}

export function wavHeader(dataBytes, rate, channels) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + dataBytes, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32);
  h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(dataBytes, 40);
  return h;
}
