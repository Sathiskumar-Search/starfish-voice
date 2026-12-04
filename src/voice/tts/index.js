// Text to speech for the pipeline engine. Each call streams PCM16 mono to onAudio(samples, rate).
import { config } from '../../config.js';
import { getSecret } from '../../secrets.js';
import { MODELS, VOICES } from '../../providers/catalog.js';
import { bufToInt16 } from '../../audio.js';

/** Reads a fetch body of raw PCM16 little-endian, keeping odd bytes between chunks. */
async function pipePcm(res, rate, onAudio, signal) {
  let carry = null;
  for await (const part of res.body) {
    if (signal?.aborted) return;
    let b = Buffer.from(part);
    if (carry) { b = Buffer.concat([carry, b]); carry = null; }
    if (b.length % 2) { carry = b.subarray(b.length - 1); b = b.subarray(0, b.length - 1); }
    if (b.length) onAudio(bufToInt16(b), rate);
  }
}

/** Finds the PCM data inside a WAV file and its sample rate. */
export function wavToPcm(buf) {
  let rate = 22050; let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4); const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') rate = buf.readUInt32LE(off + 12);
    if (id === 'data') return { rate, pcm: buf.subarray(off + 8, Math.min(buf.length, off + 8 + size)) };
    off += 8 + size + (size % 2);
  }
  return { rate, pcm: buf.subarray(44) };
}

/**
 * @param {object} p { provider, model, voice, language, text, speed, signal, onAudio(samples, rate) }
 * @returns {Promise<number>} characters billed
 */
export async function synthesize({ provider, model, voice, language, text, speed = 1, signal, onAudio }) {
  const key = getSecret(provider);
  if (!key) throw new Error(`Add your ${provider} API key in Integrations first`);
  const clean = String(text || '').trim();
  if (!clean) return 0;

  if (provider === 'elevenlabs') {
    const v = voice || VOICES['tts:elevenlabs'][0][0];
    const m = model || MODELS.tts.elevenlabs[0];
    const body = { text: clean, model_id: m, voice_settings: { stability: 0.5, similarity_boost: 0.8, speed: Math.min(1.2, Math.max(0.7, speed)) } };
    if (language && /flash_v2_5|turbo_v2_5/.test(m)) body.language_code = String(language).split('-')[0];
    const res = await fetch(`${config.urls.elevenlabs}/v1/text-to-speech/${encodeURIComponent(v)}/stream?output_format=pcm_16000`, {
      method: 'POST', signal, headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
    await pipePcm(res, 16000, onAudio, signal);
    return clean.length;
  }

  if (provider === 'sarvam') {
    const m = model || MODELS.tts.sarvam[0];
    const parts = clean.match(/[\s\S]{1,1400}(\s|$)/g) || [clean];
    for (const piece of parts) {
      if (signal?.aborted) break;
      const body = { text: piece.trim(), target_language_code: language || 'ta-IN', model: m, speech_sample_rate: 16000, pace: speed };
      if (voice) body.speaker = voice;
      const res = await fetch(`${config.urls.sarvam}/text-to-speech`, {
        method: 'POST', signal, headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const txt = await res.text();
      if (!res.ok) throw new Error(`Sarvam ${res.status}: ${txt.slice(0, 200)}`);
      const j = JSON.parse(txt);
      for (const a of j.audios || []) {
        const { rate, pcm } = wavToPcm(Buffer.from(a, 'base64'));
        if (!signal?.aborted) onAudio(bufToInt16(pcm), rate);
      }
    }
    return clean.length;
  }

  if (provider === 'openai') {
    const res = await fetch(`${config.urls.openai}/v1/audio/speech`, {
      method: 'POST', signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model || MODELS.tts.openai[0], voice: voice || 'coral', input: clean, response_format: 'pcm', speed }),
    });
    if (!res.ok) throw new Error(`OpenAI speech ${res.status}: ${(await res.text()).slice(0, 200)}`);
    await pipePcm(res, 24000, onAudio, signal);
    return clean.length;
  }
  throw new Error(`Unknown voice provider: ${provider}`);
}
