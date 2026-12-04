// Realtime engine: one call bridged to the OpenAI Realtime API over WebSocket (speech to speech).
import WebSocket from 'ws';
import { config } from '../config.js';
import { getSecret } from '../secrets.js';
import { MODELS } from '../providers/catalog.js';
import { bufToInt16, int16ToBuf, resample } from '../audio.js';
import { buildSystemInstruction, firstTurnText } from './prompt.js';

export const OPENAI_RATE = 24000;

export async function createOpenAIRealtimeEngine({ agent, inputRate, channel, vars, events }) {
  const apiKey = getSecret('openai');
  if (!apiKey) throw new Error('Add your OpenAI API key in Integrations first');
  const model = agent.realtime_model || MODELS.realtime.openai[0];
  const usage = { engine: 'realtime', provider: 'openai', model, inputTokens: 0, outputTokens: 0, inputAudioTokens: 0, outputAudioTokens: 0 };
  const ws = new WebSocket(`${config.urls.openaiWs}?model=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${apiKey}` } });
  let closed = false;
  const send = (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenAI Realtime did not answer in 10 seconds')), 10000);
    ws.once('open', () => { clearTimeout(t); resolve(); });
    ws.once('error', (e) => { clearTimeout(t); reject(e); });
    ws.once('unexpected-response', (_req, res) => { clearTimeout(t); reject(new Error(`OpenAI Realtime refused the connection (${res.statusCode})`)); });
  });

  const tools = agent.allow_end_call ? [{
    type: 'function', name: 'end_call', description: 'Hang up after you have said goodbye. Use only when the conversation is finished.',
    parameters: { type: 'object', properties: { reason: { type: 'string' } } },
  }] : [];
  send({
    type: 'session.update',
    session: {
      type: 'realtime',
      instructions: buildSystemInstruction(agent, { channel, vars }),
      output_modalities: ['audio'],
      audio: {
        input: { format: { type: 'audio/pcm', rate: OPENAI_RATE }, turn_detection: { type: 'semantic_vad' }, transcription: { model: 'gpt-4o-mini-transcribe' } },
        output: { format: { type: 'audio/pcm', rate: OPENAI_RATE }, voice: agent.voice || 'marin', speed: agent.speed || 1 },
      },
      tools,
    },
  });

  ws.on('message', (data) => {
    let ev; try { ev = JSON.parse(String(data)); } catch { return; }
    switch (ev.type) {
      case 'response.output_audio.delta': case 'response.audio.delta':
        if (ev.delta) events.onAudio?.(bufToInt16(Buffer.from(ev.delta, 'base64')), OPENAI_RATE); break;
      case 'response.output_audio_transcript.delta': case 'response.audio_transcript.delta':
        if (ev.delta) events.onTranscript?.('agent', ev.delta); break;
      case 'conversation.item.input_audio_transcription.completed':
        if (ev.transcript) events.onTranscript?.('caller', ev.transcript); break;
      case 'input_audio_buffer.speech_started':
        events.onInterrupted?.(); break;
      case 'response.done': {
        const u = ev.response?.usage;
        if (u) {
          usage.inputTokens += u.input_tokens || 0; usage.outputTokens += u.output_tokens || 0;
          usage.inputAudioTokens += u.input_token_details?.audio_tokens || 0; usage.outputAudioTokens += u.output_token_details?.audio_tokens || 0;
        }
        for (const item of ev.response?.output || []) {
          if (item.type === 'function_call' && item.name === 'end_call') {
            let reason = 'agent ended the call'; try { reason = JSON.parse(item.arguments || '{}').reason || reason; } catch { /* keep default */ }
            send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: 'ok, hanging up' } });
            events.onEndCall?.(reason);
          }
        }
        events.onTurnComplete?.();
        break;
      }
      case 'error':
        events.onError?.(new Error(ev.error?.message || 'OpenAI Realtime error')); break;
      default: break;
    }
  });
  ws.on('close', (code, reason) => { closed = true; events.onClose?.(String(reason || code)); });
  ws.on('error', (e) => events.onError?.(e));

  return {
    label: `OpenAI Realtime · ${model}`,
    outputRate: OPENAI_RATE,
    usage: () => usage,
    start() {
      send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: firstTurnText(agent, vars) }] } });
      send({ type: 'response.create' });
    },
    sendAudio(samples) {
      if (closed) return;
      send({ type: 'input_audio_buffer.append', audio: int16ToBuf(resample(samples, inputRate, OPENAI_RATE)).toString('base64') });
    },
    close() { if (closed) return; closed = true; try { ws.close(); } catch { /* ignore */ } },
  };
}
