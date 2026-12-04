import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resample, ExotelChunker, CallRecorder, bufToInt16, int16ToBuf } from '../src/audio.js';
import { normalisePhone } from '../src/exotelApi.js';

test('resample changes length by the rate ratio', () => {
  const s = new Int16Array(24000).fill(1000);
  assert.equal(resample(s, 24000, 16000).length, 16000);
  assert.equal(resample(s, 24000, 8000).length, 8000);
  assert.equal(resample(new Int16Array(8000), 8000, 16000).length, 16000);
  // A constant signal stays constant after filtering.
  assert.ok(resample(s, 24000, 8000).slice(10).every((v) => v === 1000));
});

test('PCM buffer round trip', () => {
  const s = Int16Array.from([0, 1, -1, 32767, -32768]);
  assert.deepEqual([...bufToInt16(int16ToBuf(s))], [...s]);
});

test('Exotel chunks are at least 100 ms and multiples of 320 bytes', () => {
  for (const rate of [8000, 16000, 24000]) {
    const out = [];
    const c = new ExotelChunker(rate, (b) => out.push(b.length));
    c.push(Buffer.alloc(12345));
    c.flush();
    assert.ok(out.length > 0);
    for (const n of out) {
      assert.equal(n % 320, 0, `rate ${rate}: ${n} not a multiple of 320`);
      assert.ok(n >= 3200 && n <= 100 * 1024, `rate ${rate}: ${n} out of range`);
      assert.ok(n >= (rate / 10) * 2, `rate ${rate}: ${n} shorter than 100 ms`);
    }
  }
});

test('recorder writes a valid stereo WAV', () => {
  const r = new CallRecorder(16000);
  r.addCaller(new Int16Array(1600).fill(500), 16000);
  r.addAgent(new Int16Array(2400).fill(-500), 24000);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vd-')), 'x.wav');
  r.save(file);
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.readUInt16LE(22), 2);
  assert.equal(b.readUInt32LE(24), 16000);
  assert.equal(b.readUInt32LE(40), b.length - 44);
});

test('phone numbers are normalised to +91', () => {
  assert.equal(normalisePhone('98765 43210'), '+919876543210');
  assert.equal(normalisePhone('098765-43210'), '+919876543210');
  assert.equal(normalisePhone('919876543210'), '+919876543210');
  assert.equal(normalisePhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalisePhone('12345'), null);
});
