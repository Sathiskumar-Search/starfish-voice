// Realtime engine: one call bridged to a Gemini Live session (native speech to speech).
import { GoogleGenAI, Modality } from '@google/genai';
import { config } from '../config.js';
import { getSecret } from '../secrets.js';
import { MODELS } from '../providers/catalog.js';
import { bufToInt16, int16ToBuf } from '../audio.js';
import { buildSystemInstruction, firstTurnText, END_CALL_TOOL } from './prompt.js';

export const GEMINI_OUTPUT_RATE = 24000;

export async function createGeminiEngine({ agent, inputRate, channel, vars, events }) {
  const apiKey = getSecret('gemini');
  if (!apiKey) throw new Error('Add your Gemini API key in Integrations first');
  const httpOptions = config.urls.gemini ? { baseUrl: config.urls.gemini } : undefined;
  const ai = new GoogleGenAI({ apiKey, httpOptions });
  const model = agent.realtime_model || MODELS.realtime.gemini[0];
  const usage = { engine: 'realtime', provider: 'gemini', model, inputTokens: 0, outputTokens: 0 };

  const liveConfig = {
    responseModalities: [Modality.AUDIO],
    systemInstruction: buildSystemInstruction(agent, { channel, vars }),
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: agent.voice || 'Kore' } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };
  if (agent.temperature != null) liveConfig.temperature = agent.temperature;
  if (agent.allow_end_call) liveConfig.tools = [END_CALL_TOOL];

  let closed = false;
  const session = await ai.live.connect({
    model,
    config: liveConfig,
    callbacks: {
      onmessage: (msg) => { try { handle(msg); } catch (err) { events.onError?.(err); } },
      onerror: (e) => events.onError?.(e?.error || new Error(e?.message || 'Gemini socket error')),
      onclose: (e) => { closed = true; events.onClose?.(e?.reason || 'gemini closed'); },
    },
  });

  function handle(msg) {
    const sc = msg.serverContent;
    if (sc) {
      if (sc.interrupted) events.onInterrupted?.();
      for (const part of sc.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) events.onAudio?.(bufToInt16(Buffer.from(part.inlineData.data, 'base64')), GEMINI_OUTPUT_RATE);
      }
      if (sc.inputTranscription?.text) events.onTranscript?.('caller', sc.inputTranscription.text);
      if (sc.outputTranscription?.text) events.onTranscript?.('agent', sc.outputTranscription.text);
      if (sc.turnComplete) events.onTurnComplete?.();
    }
    if (msg.usageMetadata) {
      usage.inputTokens = msg.usageMetadata.promptTokenCount ?? usage.inputTokens;
      usage.outputTokens = (msg.usageMetadata.responseTokenCount ?? msg.usageMetadata.candidatesTokenCount) ?? usage.outputTokens;
    }
    for (const fc of msg.toolCall?.functionCalls ?? []) {
      if (fc.name === 'end_call') {
        session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { result: 'ok, hanging up' } }] });
        events.onEndCall?.(fc.args?.reason || 'agent ended the call');
      } else {
        session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { error: 'unknown tool' } }] });
      }
    }
    if (msg.goAway) events.onTranscript?.('system', 'Gemini asked to end the session soon (session time limit).');
  }

  const mimeType = `audio/pcm;rate=${inputRate}`;
  return {
    label: `Gemini Live · ${model}`,
    outputRate: GEMINI_OUTPUT_RATE,
    usage: () => usage,
    start() { session.sendRealtimeInput({ text: firstTurnText(agent, vars) }); },
    sendAudio(samples) {
      if (closed) return;
      session.sendRealtimeInput({ audio: { data: int16ToBuf(samples).toString('base64'), mimeType } });
    },
    close() {
      if (closed) return;
      closed = true;
      try { session.close(); } catch { /* already closed */ }
    },
  };
}
