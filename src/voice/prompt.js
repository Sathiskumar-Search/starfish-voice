// Builds the instructions an agent runs with on every call.
import { LANGUAGES } from '../providers/catalog.js';
import { docsByIds } from '../db.js';

export { LANGUAGES };
export const END_MARKER = '[[END_CALL]]';

/** Replaces {{name}}, {{phone}}, {{city}}... with the lead's values; unknown variables become empty. */
export function fillVars(text, vars = {}) {
  const lower = Object.fromEntries(Object.entries(vars || {}).map(([k, v]) => [String(k).toLowerCase(), String(v ?? '')]));
  return String(text || '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) => lower[k.toLowerCase()] ?? '');
}

export function buildSystemInstruction(agent, { channel, vars = {}, textMode = false } = {}) {
  const language = LANGUAGES[agent.language] || agent.language || 'English';
  const lines = [
    fillVars(agent.system_prompt?.trim() || `You are ${agent.name}, a helpful voice assistant.`, vars),
    '',
    '# How to speak on this call',
    `- This is a live ${channel === 'exotel' ? 'phone call' : 'voice call'}. Speak naturally, like a polite human caller.`,
    `- Speak mainly in ${language}. If the caller switches language, follow them.`,
    '- Keep each reply short: one to three sentences, then let the caller speak.',
    '- Never read out lists, links, markdown or symbols. Say numbers the way people say them on the phone.',
    '- If you do not know something, say so and offer a callback from the team. Never invent prices, dates or promises.',
  ];
  if (textMode) lines.push('- Write exactly the words to be spoken: no stage directions, emojis, brackets or formatting.');
  if (agent.allow_end_call) {
    lines.push(textMode
      ? `- When the conversation is clearly finished, say a short goodbye and end that final reply with ${END_MARKER}.`
      : '- When the conversation is clearly finished, say a short goodbye and then call the end_call tool.');
  }
  const known = Object.entries(vars || {}).filter(([, v]) => v !== '' && v != null);
  if (known.length) lines.push('', '# About this caller', ...known.map(([k, v]) => `- ${k}: ${v}`));
  const docs = docsByIds(agent.kb_ids);
  if (docs.length) {
    lines.push('', '# Knowledge base', 'Answer from these facts when they apply. If something is not covered here, say the team will confirm.');
    for (const d of docs) lines.push('', `## ${d.title}`, d.content);
  }
  return lines.join('\n');
}

export function firstTurnText(agent, vars) {
  const first = fillVars(agent.first_message, vars).trim();
  if (first) return `(The call has just connected. Open the call by saying this, naturally, in the call language: "${first}")`;
  return '(The call has just connected. Greet the caller briefly and introduce yourself.)';
}

export const END_CALL_TOOL = {
  functionDeclarations: [{
    name: 'end_call',
    description: 'Hang up the call after you have said goodbye. Use only when the conversation is finished.',
    parameters: { type: 'OBJECT', properties: { reason: { type: 'STRING', description: 'Short reason, for example "caller not interested" or "visit booked"' } } },
  }],
};
