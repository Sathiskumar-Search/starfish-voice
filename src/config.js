// Loads settings from environment variables, with an optional .env file in the project root.
// API keys can also be saved from the dashboard (encrypted in the database); env vars win when both exist.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv(path.join(root, '.env'));

export const env = (k, d = '') => (process.env[k] ?? d).trim();

export const config = {
  root,
  port: Number(env('PORT', '8080')),
  host: env('HOST', '0.0.0.0'),
  publicUrl: env('PUBLIC_URL', '').replace(/\/$/, ''),
  // Extra origins allowed to call the API from a browser (for example your Vercel address), comma separated.
  allowedOrigins: env('ALLOWED_ORIGINS', '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  dataDir: path.resolve(root, env('DATA_DIR', 'data')),
  adminPassword: env('ADMIN_PASSWORD', ''),
  sessionSecret: env('SESSION_SECRET', ''),
  secretKey: env('SECRET_KEY', ''),
  // "live" for real calls, "mock" for demos and tests without any API key.
  voiceMode: env('VOICE_MODE', env('VOICE_ENGINE', '') === 'mock' ? 'mock' : 'live'),
  maxCallSeconds: Number(env('MAX_CALL_SECONDS', '600')),
  // Base URLs, overridable for tests or proxies.
  urls: {
    openai: env('OPENAI_BASE_URL', 'https://api.openai.com'),
    openaiWs: env('OPENAI_WS_URL', 'wss://api.openai.com/v1/realtime'),
    elevenlabs: env('ELEVENLABS_BASE_URL', 'https://api.elevenlabs.io'),
    sarvam: env('SARVAM_BASE_URL', 'https://api.sarvam.ai'),
    deepgramWs: env('DEEPGRAM_WS_URL', 'wss://api.deepgram.com/v1/listen'),
    deepgram: env('DEEPGRAM_BASE_URL', 'https://api.deepgram.com'),
    gemini: env('GEMINI_BASE_URL', ''),
  },
};
