import { config } from '../config.js';
import { createGeminiEngine } from './gemini.js';
import { createOpenAIRealtimeEngine } from './openaiRealtime.js';
import { createPipelineEngine } from './pipeline.js';
import { createMockEngine } from './mock.js';

/** Picks the engine an agent is set up for. */
export async function createEngine(opts) {
  if (config.voiceMode === 'mock') return createMockEngine(opts);
  const a = opts.agent;
  if (a.engine === 'pipeline') return createPipelineEngine(opts);
  if (a.realtime_provider === 'openai') return createOpenAIRealtimeEngine(opts);
  return createGeminiEngine(opts);
}
