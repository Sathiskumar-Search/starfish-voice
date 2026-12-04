// Text models for the pipeline engine: streams the reply as text chunks.
import { GoogleGenAI } from '@google/genai';
import { config } from '../../config.js';
import { getSecret } from '../../secrets.js';
import { MODELS } from '../../providers/catalog.js';

/**
 * @param {object} p { provider, model, system, history: [{role:'user'|'assistant', text}], temperature, signal, onUsage(inTok, outTok) }
 * @returns AsyncGenerator<string>
 */
export async function* streamReply({ provider, model, system, history, temperature = 0.6, maxTokens = 350, signal, onUsage }) {
  const key = getSecret(provider);
  if (!key) throw new Error(`Add your ${provider} API key in Integrations first`);

  if (provider === 'gemini') {
    const ai = new GoogleGenAI({ apiKey: key, httpOptions: config.urls.gemini ? { baseUrl: config.urls.gemini } : undefined });
    const m = model || MODELS.llm.gemini[0];
    const cfg = { systemInstruction: system, temperature, maxOutputTokens: maxTokens, abortSignal: signal };
    if (/flash/.test(m)) cfg.thinkingConfig = { thinkingBudget: 0 };
    const stream = await ai.models.generateContentStream({
      model: m, config: cfg,
      contents: history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
    });
    let usage = null;
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      if (chunk.usageMetadata) usage = chunk.usageMetadata;
      const t = chunk.text; if (t) yield t;
    }
    if (usage) onUsage?.(usage.promptTokenCount || 0, usage.candidatesTokenCount || 0);
    return;
  }

  if (provider === 'openai') {
    const m = model || MODELS.llm.openai[0];
    const body = {
      model: m, stream: true, stream_options: { include_usage: true }, max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, ...history.map((h) => ({ role: h.role, content: h.text }))],
    };
    if (!/^(gpt-5|o\d)/.test(m)) body.temperature = temperature;
    const res = await fetch(`${config.urls.openai}/v1/chat/completions`, {
      method: 'POST', signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const dec = new TextDecoder(); let buf = '';
    for await (const part of res.body) {
      buf += dec.decode(part, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        let j; try { j = JSON.parse(data); } catch { continue; }
        if (j.usage) onUsage?.(j.usage.prompt_tokens || 0, j.usage.completion_tokens || 0);
        const t = j.choices?.[0]?.delta?.content; if (t) yield t;
      }
    }
    return;
  }
  throw new Error(`Unknown model provider: ${provider}`);
}

/** One-shot JSON completion, used for post-call lead extraction. */
export async function completeJson({ provider, model, system, prompt, onUsage }) {
  let text = '';
  for await (const t of streamReply({ provider, model, system, history: [{ role: 'user', text: prompt }], temperature: 0.1, maxTokens: 700, onUsage })) text += t;
  const m = text.match(/\{[\s\S]*\}/);
  return m ? JSON.parse(m[0]) : null;
}
