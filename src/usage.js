// Turns what each call used (minutes, tokens, characters) into an estimated cost,
// using the per-unit rates entered in Billing. Rates are applied when read, so changing a rate updates history.
import { getSetting } from './db.js';
import { RATE_KEYS } from './providers/catalog.js';

const LABEL = Object.fromEntries(RATE_KEYS.map(([k, l, u]) => [k, [l, u]]));

export function usageLines(call) {
  const u = call.usage || {};
  const lines = [];
  const mins = (call.duration_sec || 0) / 60;
  const add = (key, qty, unitLabel) => { if (qty > 0) lines.push({ key, label: LABEL[key]?.[0] || key, qty, unit: unitLabel }); };
  if (u.engine === 'realtime') add(`realtime.${u.provider}`, mins, 'min');
  if (u.engine === 'pipeline') {
    add(`stt.${u.stt?.provider}`, (u.stt?.seconds || 0) / 60, 'min');
    add(`llm.${u.llm?.provider}.in`, (u.llm?.inputTokens || 0) / 1e6, 'M tokens');
    add(`llm.${u.llm?.provider}.out`, (u.llm?.outputTokens || 0) / 1e6, 'M tokens');
    add(`tts.${u.tts?.provider}`, (u.tts?.chars || 0) / 1000, 'K chars');
  }
  if (u.extract?.provider) {
    add(`llm.${u.extract.provider}.in`, (u.extract.inputTokens || 0) / 1e6, 'M tokens');
    add(`llm.${u.extract.provider}.out`, (u.extract.outputTokens || 0) / 1e6, 'M tokens');
  }
  if (call.channel === 'exotel' && call.duration_sec) add('phone.exotel', Math.ceil(call.duration_sec / 60), 'min');
  return lines;
}

export function callCost(call, rates = getSetting('rates', {})) {
  const lines = usageLines(call).map((l) => ({ ...l, rate: Number(rates[l.key]) || 0, amount: (Number(rates[l.key]) || 0) * l.qty }));
  return { total: lines.reduce((a, l) => a + l.amount, 0), lines, priced: lines.every((l) => l.rate > 0) };
}
