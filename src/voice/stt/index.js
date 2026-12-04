// Speech to text for the pipeline engine.
// Deepgram streams over WebSocket; Sarvam and OpenAI get one short WAV per caller turn,
// cut by a simple voice activity detector.
import WebSocket from 'ws';
import { config } from '../../config.js';
import { getSecret } from '../../secrets.js';
import { MODELS } from '../../providers/catalog.js';
import { int16ToBuf, wavHeader } from '../../audio.js';

/** Energy-based voice activity detector with an adaptive noise floor. */
export class Vad {
  constructor(rate, { startMs = 200, endMs = 700, prerollMs = 300, maxMs = 30000 } = {}) {
    Object.assign(this, { rate, startMs, endMs, prerollMs, maxMs });
    this.floor = 300; this.speaking = false; this.voicedMs = 0; this.silentMs = 0;
    this.pre = []; this.preLen = 0; this.buf = []; this.bufLen = 0;
  }
  /** Returns 'start', 'end' or null; collected() gives the utterance after 'end'. */
  push(samples) {
    let sum = 0; for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    const rms = Math.sqrt(sum / Math.max(1, samples.length));
    const ms = (samples.length / this.rate) * 1000;
    const loud = rms > Math.max(500, this.floor * 2.5);
    if (!loud) this.floor = this.floor * 0.95 + rms * 0.05;
    let event = null;
    if (!this.speaking) {
      this.pre.push(samples); this.preLen += samples.length;
      while (this.preLen - this.pre[0].length > (this.prerollMs / 1000) * this.rate) this.preLen -= this.pre.shift().length;
      this.voicedMs = loud ? this.voicedMs + ms : 0;
      if (this.voicedMs >= this.startMs) {
        this.speaking = true; this.silentMs = 0; this.buf = [...this.pre]; this.bufLen = this.preLen; this.pre = []; this.preLen = 0; event = 'start';
      }
    } else {
      this.buf.push(samples); this.bufLen += samples.length;
      this.silentMs = loud ? 0 : this.silentMs + ms;
      if (this.silentMs >= this.endMs || (this.bufLen / this.rate) * 1000 >= this.maxMs) { this.speaking = false; this.voicedMs = 0; event = 'end'; }
    }
    return event;
  }
  collected() {
    const out = new Int16Array(this.bufLen); let o = 0;
    for (const b of this.buf) { out.set(b, o); o += b.length; }
    this.buf = []; this.bufLen = 0;
    return out;
  }
}

const shortLang = (l) => (l === 'en-IN' || l === 'en-US' ? l : String(l || 'en').split('-')[0]);

function wav(samples, rate) { const pcm = int16ToBuf(samples); return Buffer.concat([wavHeader(pcm.length, rate, 1), pcm]); }

async function transcribeRest(provider, { model, language, samples, rate, key }) {
  const form = new FormData();
  form.append('file', new Blob([wav(samples, rate)], { type: 'audio/wav' }), 'turn.wav');
  let url; const headers = {};
  if (provider === 'sarvam') {
    url = `${config.urls.sarvam}/speech-to-text`; headers['api-subscription-key'] = key;
    form.append('model', model || MODELS.stt.sarvam[0]);
    form.append('language_code', language || 'unknown');
  } else {
    url = `${config.urls.openai}/v1/audio/transcriptions`; headers.Authorization = `Bearer ${key}`;
    form.append('model', model || MODELS.stt.openai[0]);
    if (language) form.append('language', shortLang(language).split('-')[0]);
  }
  const res = await fetch(url, { method: 'POST', headers, body: form });
  const text = await res.text();
  if (!res.ok) throw new Error(`${provider} speech to text ${res.status}: ${text.slice(0, 200)}`);
  const j = JSON.parse(text);
  return String(j.transcript ?? j.text ?? '').trim();
}

/**
 * events: onSpeechStart(), onPartial(text), onFinal(text), onError(err)
 * returns { send(samples), close(), seconds() }
 */
export async function createStt({ provider, model, language, rate, events }) {
  const key = getSecret(provider);
  if (!key) throw new Error(`Add your ${provider} API key in Integrations first`);
  let sentSamples = 0;

  if (provider === 'deepgram') {
    const params = new URLSearchParams({
      model: model || MODELS.stt.deepgram[0], language: shortLang(language), encoding: 'linear16', sample_rate: String(rate), channels: '1',
      interim_results: 'true', endpointing: '300', utterance_end_ms: '1000', vad_events: 'true', smart_format: 'true', punctuate: 'true',
    });
    const ws = new WebSocket(`${config.urls.deepgramWs}?${params}`, { headers: { Authorization: `Token ${key}` } });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Deepgram did not answer in 10 seconds')), 10000);
      ws.once('open', () => { clearTimeout(t); resolve(); });
      ws.once('error', (e) => { clearTimeout(t); reject(e); });
      ws.once('unexpected-response', (_q, r) => { clearTimeout(t); reject(new Error(`Deepgram refused the connection (${r.statusCode})`)); });
    });
    let finals = '';
    const flush = () => { const t = finals.trim(); finals = ''; if (t) events.onFinal?.(t); };
    ws.on('message', (data) => {
      let m; try { m = JSON.parse(String(data)); } catch { return; }
      if (m.type === 'SpeechStarted') events.onSpeechStart?.();
      else if (m.type === 'UtteranceEnd') flush();
      else if (m.type === 'Results') {
        const t = m.channel?.alternatives?.[0]?.transcript || '';
        if (m.is_final) { if (t) finals += ` ${t}`; if (m.speech_final) flush(); }
        else if (t) events.onPartial?.(`${finals} ${t}`.trim());
      }
    });
    ws.on('error', (e) => events.onError?.(e));
    const keepAlive = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'KeepAlive' })); }, 5000);
    return {
      send(samples) { sentSamples += samples.length; if (ws.readyState === 1) ws.send(int16ToBuf(samples)); },
      close() { clearInterval(keepAlive); try { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'CloseStream' })); ws.close(); } catch { /* ignore */ } },
      seconds: () => sentSamples / rate,
    };
  }

  if (provider !== 'sarvam' && provider !== 'openai') throw new Error(`Unknown speech to text provider: ${provider}`);
  const vad = new Vad(rate);
  let chain = Promise.resolve();
  let closed = false;
  return {
    send(samples) {
      if (closed) return;
      const ev = vad.push(samples);
      if (ev === 'start') events.onSpeechStart?.();
      if (ev === 'end') {
        const utt = vad.collected();
        sentSamples += utt.length;
        chain = chain.then(() => transcribeRest(provider, { model, language, samples: utt, rate, key }))
          .then((t) => { if (!closed && t) events.onFinal?.(t); })
          .catch((e) => events.onError?.(e));
      }
    },
    close() { closed = true; },
    seconds: () => sentSamples / rate,
  };
}
