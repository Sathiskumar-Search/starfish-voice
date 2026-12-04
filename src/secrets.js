// Encrypted storage for API keys entered in the dashboard (AES-256-GCM).
// The master key comes from SECRET_KEY, or a random key file kept in the data folder.
// Environment variables always take priority, so keys can live only in the host's settings if preferred.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, env } from './config.js';
import { getDb } from './db.js';

let masterKey = null;
function key() {
  if (masterKey) return masterKey;
  let seed = config.secretKey;
  if (!seed) {
    const file = path.join(config.dataDir, '.secret_key');
    fs.mkdirSync(config.dataDir, { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    seed = fs.readFileSync(file, 'utf8').trim();
  }
  masterKey = crypto.createHash('sha256').update(seed).digest();
  return masterKey;
}

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}
function decrypt(blob) {
  const [iv, tag, enc] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

// name -> environment variable
export const SECRET_ENV = {
  gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY', elevenlabs: 'ELEVENLABS_API_KEY', sarvam: 'SARVAM_API_KEY', deepgram: 'DEEPGRAM_API_KEY',
  exotel_sid: 'EXOTEL_SID', exotel_api_key: 'EXOTEL_API_KEY', exotel_api_token: 'EXOTEL_API_TOKEN', exotel_caller_id: 'EXOTEL_CALLER_ID',
  exotel_flow_id: 'EXOTEL_FLOW_ID', exotel_api_host: 'EXOTEL_API_HOST', crm_secret: 'CRM_WEBHOOK_SECRET',
};

export function getSecret(name) {
  const e = SECRET_ENV[name] ? env(SECRET_ENV[name]) : '';
  if (e) return e;
  const row = getDb()?.prepare('SELECT value FROM secrets WHERE name = ?').get(name);
  if (!row) return '';
  try { return decrypt(row.value); } catch { return ''; }
}

export function setSecret(name, value) {
  if (!SECRET_ENV[name]) throw Object.assign(new Error('Unknown setting'), { status: 400 });
  const v = String(value || '').trim();
  if (!v) return deleteSecret(name);
  if (v.length > 4000) throw Object.assign(new Error('Value is too long'), { status: 400 });
  const hint = v.length > 8 ? `••••${v.slice(-4)}` : '••••';
  getDb().prepare('INSERT INTO secrets (name, value, hint, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value, hint = excluded.hint, updated_at = excluded.updated_at')
    .run(name, encrypt(v), hint, new Date().toISOString());
  return true;
}
export function deleteSecret(name) { getDb().prepare('DELETE FROM secrets WHERE name = ?').run(name); return true; }

/** Never returns the value itself. */
export function secretStatus(name) {
  if (SECRET_ENV[name] && env(SECRET_ENV[name])) return { set: true, source: 'server', hint: 'set on the server' };
  const row = getDb()?.prepare('SELECT hint, updated_at FROM secrets WHERE name = ?').get(name);
  return row ? { set: true, source: 'dashboard', hint: row.hint, updatedAt: row.updated_at } : { set: false };
}

/** Plain (non-secret) values such as caller ID can be shown back in full. */
export const PLAIN_SECRETS = new Set(['exotel_sid', 'exotel_caller_id', 'exotel_flow_id', 'exotel_api_host']);
