// Pipeline engine: speech to text -> text model -> text to speech, sentence by sentence,
// with barge-in (the caller can interrupt the agent) and usage tracking for cost.
import { MODELS } from '../providers/catalog.js';
import { buildSystemInstruction, fillVars, END_MARKER } from './prompt.js';
import { createStt } from './stt/index.js';
import { streamReply } from './llm/index.js';
import { synthesize } from './tts/index.js';

const clean = (s) => String(s).replace(/[*#_`~>|]/g, '').replace(/\s+/g, ' ');

/** Pulls whole sentences off the front of the buffer. */
export function takeSentences(buf, final = false) {
  const out = []; let last = 0; let m;
  const re = /[.!?।…]+["')\]]?(\s+)|\n+/g;
  while ((m = re.exec(buf))) {
    const end = m.index + m[0].length;
    if (buf.slice(last, end).trim().length >= 2) { out.push(buf.slice(last, end)); last = end; }
  }
  let rest = buf.slice(last);
  if (rest.length > 220) {
    const cut = Math.max(rest.lastIndexOf(', ', 200), rest.lastIndexOf(' ', 200));
    if (cut > 40) { out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1); }
  }
  if (final && rest.trim()) { out.push(rest); rest = ''; }
  return { sentences: out, rest };
}

export async function createPipelineEngine({ agent, inputRate, channel, vars, events }) {
  const llmProvider = agent.llm_provider || 'gemini';
  const ttsProvider = agent.tts_provider || 'sarvam';
  const sttProvider = agent.stt_provider || 'sarvam';
  const usage = {
    engine: 'pipeline',
    stt: { provider: sttProvider, model: agent.stt_model || MODELS.stt[sttProvider]?.[0] || '', seconds: 0 },
    llm: { provider: llmProvider, model: agent.llm_model || MODELS.llm[llmProvider]?.[0] || '', inputTokens: 0, outputTokens: 0 },
    tts: { provider: ttsProvider, model: agent.tts_model || MODELS.tts[ttsProvider]?.[0] || '', chars: 0 },
  };
  const system = buildSystemInstruction(agent, { channel, vars, textMode: true });
  const history = [];
  let turn = null;
  let speakingUntil = 0;
  let closed = false;

  const busy = () => (turn && !turn.done) || Date.now() < speakingUntil;
  function cancelTurn() {
    if (turn && !turn.done) {
      turn.ctrl.abort(); turn.done = true;
      if (turn.spoken) history.push({ role: 'assistant', text: `${turn.spoken} …` });
    }
  }
  function bargeIn() {
    if (!busy() || turn?.greeting) return;
    cancelTurn(); speakingUntil = 0; events.onInterrupted?.();
  }

  const stt = await createStt({
    provider: sttProvider, model: agent.stt_model, language: agent.language, rate: inputRate,
    events: {
      onSpeechStart: () => bargeIn(),
      onPartial: (t) => { if (t.trim().length > 1) bargeIn(); },
      onFinal: (t) => userSaid(t),
      onError: (e) => events.onError?.(e),
    },
  });

  function userSaid(text) {
    if (closed) return;
    events.onTranscript?.('caller', `${text} `);
    const last = history[history.length - 1];
    if (turn && !turn.done && !turn.spoken && last?.role === 'user') {
      turn.ctrl.abort(); turn.done = true; last.text += ` ${text}`;
    } else {
      cancelTurn();
      history.push({ role: 'user', text });
    }
    runTurn();
  }

  function speaker(t) {
    let chain = Promise.resolve();
    return {
      say(sentence) {
        chain = chain.then(async () => {
          if (t.ctrl.signal.aborted || closed) return;
          let s = sentence;
          if (s.includes(END_MARKER) || s.includes('END_CALL')) { t.ended = true; s = s.replace(END_MARKER, '').replace(/\[*END_CALL\]*/g, ''); }
          s = clean(s).trim();
          if (!s) return;
          events.onTranscript?.('agent', `${s} `);
          t.spoken += (t.spoken ? ' ' : '') + s;
          usage.tts.chars += await synthesize({
            provider: ttsProvider, model: agent.tts_model, voice: agent.tts_voice, language: agent.language, text: s, speed: agent.speed || 1,
            signal: t.ctrl.signal,
            onAudio: (samples, rate) => {
              if (t.ctrl.signal.aborted || closed) return;
              speakingUntil = Math.max(Date.now(), speakingUntil) + (samples.length / rate) * 1000;
              events.onAudio?.(samples, rate);
            },
          });
        });
        return chain;
      },
      done: () => chain,
    };
  }

  async function runTurn() {
    const t = { ctrl: new AbortController(), spoken: '', done: false, ended: false };
    turn = t;
    const sp = speaker(t);
    let pending = '';
    try {
      for await (const chunk of streamReply({
        provider: llmProvider, model: agent.llm_model, system, history: [...history], temperature: agent.temperature ?? 0.6, signal: t.ctrl.signal,
        onUsage: (i, o) => { usage.llm.inputTokens += i; usage.llm.outputTokens += o; },
      })) {
        if (t.ctrl.signal.aborted) return;
        pending += chunk;
        const { sentences, rest } = takeSentences(pending);
        pending = rest;
        sentences.forEach((s) => sp.say(s));
      }
      takeSentences(pending, true).sentences.forEach((s) => sp.say(s));
      await sp.done();
    } catch (err) {
      if (!t.ctrl.signal.aborted) events.onError?.(err);
      return;
    }
    if (t.ctrl.signal.aborted) return;
    t.done = true;
    if (t.spoken) history.push({ role: 'assistant', text: t.spoken });
    events.onTurnComplete?.();
    if (t.ended) events.onEndCall?.('agent ended the call');
  }

  return {
    label: `${sttProvider} → ${llmProvider} → ${ttsProvider}`,
    outputRate: ttsProvider === 'openai' ? 24000 : 16000,
    usage: () => { usage.stt.seconds = Math.round(stt.seconds() * 10) / 10; return usage; },
    start() {
      const greeting = fillVars(agent.first_message, vars).trim();
      if (greeting) {
        const t = { ctrl: new AbortController(), spoken: '', done: false, greeting: true };
        turn = t;
        history.push({ role: 'user', text: '(The call has just connected.)' });
        const sp = speaker(t);
        sp.say(greeting);
        sp.done().then(() => { if (t.ctrl.signal.aborted) return; t.done = true; history.push({ role: 'assistant', text: t.spoken }); events.onTurnComplete?.(); })
          .catch((e) => events.onError?.(e));
      } else {
        history.push({ role: 'user', text: '(The call has just connected. Greet the caller briefly and introduce yourself.)' });
        runTurn();
      }
    },
    sendAudio(samples) { if (!closed) stt.send(samples); },
    close() { if (closed) return; closed = true; cancelTurn(); stt.close(); events.onClose?.('closed'); },
  };
}
