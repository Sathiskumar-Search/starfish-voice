// SQLite storage (Node's built-in node:sqlite): agents, calls, transcripts, knowledge base,
// campaigns, CRM deliveries, settings and encrypted secrets.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

let db;
export const getDb = () => db;
const now = () => new Date().toISOString();

function addColumns(table, cols) {
  const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  for (const [name, def] of cols) if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
}

export function openDb(file = path.join(config.dataDir, 'starfish.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'ta-IN', voice TEXT NOT NULL DEFAULT 'Kore',
      first_message TEXT NOT NULL DEFAULT '', system_prompt TEXT NOT NULL DEFAULT '', allow_end_call INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS calls (
      id TEXT PRIMARY KEY, agent_id TEXT, channel TEXT NOT NULL, direction TEXT NOT NULL, to_number TEXT, from_number TEXT,
      status TEXT NOT NULL, exotel_call_sid TEXT, started_at TEXT, ended_at TEXT, duration_sec REAL, end_reason TEXT,
      recording_file TEXT, error TEXT, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS calls_exotel_sid ON calls(exotel_call_sid);
    CREATE INDEX IF NOT EXISTS calls_created ON calls(created_at);
    CREATE TABLE IF NOT EXISTS transcript_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS transcript_call ON transcript_lines(call_id);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL, hint TEXT, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS kb_docs (id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, agent_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
      concurrency INTEGER NOT NULL DEFAULT 2, max_attempts INTEGER NOT NULL DEFAULT 2, retry_minutes INTEGER NOT NULL DEFAULT 60,
      call_from TEXT NOT NULL DEFAULT '10:00', call_to TEXT NOT NULL DEFAULT '19:00', days TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',
      created_at TEXT NOT NULL, started_at TEXT, completed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS campaign_leads (
      id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, name TEXT, phone TEXT NOT NULL, fields TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_call_id TEXT, outcome TEXT,
      next_at TEXT, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS leads_campaign ON campaign_leads(campaign_id, status);
    CREATE TABLE IF NOT EXISTS crm_deliveries (
      id TEXT PRIMARY KEY, call_id TEXT, event TEXT NOT NULL, status TEXT NOT NULL, http_status INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
      error TEXT, response TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS crm_call ON crm_deliveries(call_id);
  `);
  addColumns('agents', [
    ['engine', "TEXT NOT NULL DEFAULT 'realtime'"], ['realtime_provider', "TEXT NOT NULL DEFAULT 'gemini'"], ['realtime_model', "TEXT NOT NULL DEFAULT ''"],
    ['llm_provider', "TEXT NOT NULL DEFAULT 'gemini'"], ['llm_model', "TEXT NOT NULL DEFAULT ''"],
    ['stt_provider', "TEXT NOT NULL DEFAULT 'sarvam'"], ['stt_model', "TEXT NOT NULL DEFAULT ''"],
    ['tts_provider', "TEXT NOT NULL DEFAULT 'sarvam'"], ['tts_model', "TEXT NOT NULL DEFAULT ''"], ['tts_voice', "TEXT NOT NULL DEFAULT ''"],
    ['speed', 'REAL NOT NULL DEFAULT 1'], ['temperature', 'REAL NOT NULL DEFAULT 0.6'],
    ['kb_ids', "TEXT NOT NULL DEFAULT '[]'"], ['crm_enabled', 'INTEGER NOT NULL DEFAULT 1'],
    ['max_call_seconds', 'INTEGER NOT NULL DEFAULT 0'], ['status', "TEXT NOT NULL DEFAULT 'active'"],
  ]);
  addColumns('calls', [
    ['usage_json', "TEXT NOT NULL DEFAULT '{}'"], ['engine_label', 'TEXT'], ['campaign_id', 'TEXT'], ['lead_id', 'TEXT'],
    ['lead_json', "TEXT NOT NULL DEFAULT '{}'"], ['crm_status', 'TEXT'], ['summary_json', 'TEXT'],
  ]);
  addColumns('campaigns', [['last_error', 'TEXT']]);
  return db;
}

// ---------- settings ----------
export function getSetting(key, fallback = {}) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .run(key, JSON.stringify(value), now());
  return value;
}

// ---------- agents ----------
const TEXT_FIELDS = { name: 200, language: 20, voice: 200, first_message: 2000, system_prompt: 40000, engine: 20, realtime_provider: 30, realtime_model: 120,
  llm_provider: 30, llm_model: 120, stt_provider: 30, stt_model: 120, tts_provider: 30, tts_model: 120, tts_voice: 200, status: 20 };
const NUM_FIELDS = { speed: [0.5, 2], temperature: [0, 2], max_call_seconds: [0, 3600] };
const BOOL_FIELDS = ['allow_end_call', 'crm_enabled'];

function cleanAgent(input) {
  const out = {};
  for (const [f, max] of Object.entries(TEXT_FIELDS)) if (input[f] !== undefined && input[f] !== null) out[f] = String(input[f]).slice(0, max);
  for (const [f, [lo, hi]] of Object.entries(NUM_FIELDS)) if (input[f] !== undefined && input[f] !== '' && !Number.isNaN(Number(input[f]))) out[f] = Math.min(hi, Math.max(lo, Number(input[f])));
  for (const f of BOOL_FIELDS) if (input[f] !== undefined) out[f] = input[f] ? 1 : 0;
  if (input.kb_ids !== undefined) out.kb_ids = JSON.stringify(Array.isArray(input.kb_ids) ? input.kb_ids.map(String).slice(0, 50) : []);
  if (out.engine && !['realtime', 'pipeline'].includes(out.engine)) out.engine = 'realtime';
  return out;
}
const parseAgent = (a) => (a ? { ...a, kb_ids: safeJson(a.kb_ids, []) } : null);
export const safeJson = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export function listAgents() { return db.prepare('SELECT * FROM agents ORDER BY created_at DESC').all().map(parseAgent); }
export function getAgent(id) { return parseAgent(db.prepare('SELECT * FROM agents WHERE id = ?').get(id)); }

export function createAgent(input) {
  const a = cleanAgent(input);
  if (!a.name?.trim()) throw Object.assign(new Error('Agent name is required'), { status: 400 });
  const row = { id: randomUUID(), created_at: now(), updated_at: now(), ...a, name: a.name.trim() };
  const cols = Object.keys(row);
  db.prepare(`INSERT INTO agents (${cols.join(',')}) VALUES (${cols.map((c) => ':' + c).join(',')})`).run(row);
  return getAgent(row.id);
}
export function updateAgent(id, input) {
  if (!getAgent(id)) return null;
  const a = cleanAgent(input);
  if (a.name !== undefined && !a.name.trim()) throw Object.assign(new Error('Agent name is required'), { status: 400 });
  const row = { ...a, updated_at: now() };
  db.prepare(`UPDATE agents SET ${Object.keys(row).map((k) => `${k} = :${k}`).join(', ')} WHERE id = :id`).run({ ...row, id });
  return getAgent(id);
}
export function deleteAgent(id) { return db.prepare('DELETE FROM agents WHERE id = ?').run(id).changes > 0; }

// ---------- calls ----------
const parseCall = (c) => (c ? { ...c, usage: safeJson(c.usage_json, {}), lead: safeJson(c.lead_json, {}), summary: safeJson(c.summary_json || 'null', null) } : null);
export function createCall(fields) {
  const row = {
    id: randomUUID(), agent_id: null, channel: 'browser', direction: 'test', to_number: null, from_number: null, status: 'queued',
    exotel_call_sid: null, started_at: null, ended_at: null, duration_sec: null, end_reason: null, recording_file: null, error: null,
    created_at: now(), campaign_id: null, lead_id: null, lead_json: '{}', ...fields,
  };
  const cols = Object.keys(row);
  db.prepare(`INSERT INTO calls (${cols.join(',')}) VALUES (${cols.map((c) => ':' + c).join(',')})`).run(row);
  return getCall(row.id);
}
export function updateCall(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return getCall(id);
  db.prepare(`UPDATE calls SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE id = :id`).run({ ...fields, id });
  return getCall(id);
}
export function getCall(id) { return parseCall(db.prepare('SELECT * FROM calls WHERE id = ?').get(id)); }
export function findCallByExotelSid(sid) { return parseCall(db.prepare('SELECT * FROM calls WHERE exotel_call_sid = ? ORDER BY created_at DESC LIMIT 1').get(sid)); }
export function findRecentOutboundByNumber(number) {
  const digits = String(number || '').replace(/\D/g, '').slice(-10);
  if (digits.length < 10) return null;
  const since = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const rows = db.prepare(`SELECT * FROM calls WHERE channel = 'exotel' AND direction = 'outbound' AND status IN ('queued', 'ringing') AND created_at >= ? ORDER BY created_at DESC`).all(since);
  return parseCall(rows.find((r) => String(r.to_number || '').replace(/\D/g, '').endsWith(digits)) ?? null);
}
export function listCalls({ limit = 100, offset = 0, agentId, status, since, until, q } = {}) {
  const where = []; const p = {};
  if (agentId) { where.push('c.agent_id = :agentId'); p.agentId = agentId; }
  if (status) { where.push('c.status = :status'); p.status = status; }
  if (since) { where.push('c.created_at >= :since'); p.since = since; }
  if (until) { where.push('c.created_at < :until'); p.until = until; }
  if (q) { where.push("(c.to_number LIKE :q OR c.from_number LIKE :q OR a.name LIKE :q OR c.lead_json LIKE :q OR c.id LIKE :q)"); p.q = `%${q}%`; }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT c.*, a.name AS agent_name FROM calls c LEFT JOIN agents a ON a.id = c.agent_id ${w} ORDER BY c.created_at DESC LIMIT :limit OFFSET :offset`).all({ ...p, limit, offset });
  const total = db.prepare(`SELECT COUNT(*) AS n FROM calls c LEFT JOIN agents a ON a.id = c.agent_id ${w}`).get(p).n;
  return { total, calls: rows.map(parseCall) };
}
export function addTranscriptLine(callId, role, text, atMs) {
  db.prepare('INSERT INTO transcript_lines (call_id, role, text, at_ms) VALUES (?, ?, ?, ?)').run(callId, role, text, Math.round(atMs));
}
export function getTranscript(callId) { return db.prepare('SELECT role, text, at_ms FROM transcript_lines WHERE call_id = ? ORDER BY at_ms, id').all(callId); }

// ---------- knowledge base ----------
export function listDocs() { return db.prepare('SELECT * FROM kb_docs ORDER BY updated_at DESC').all(); }
export function getDoc(id) { return db.prepare('SELECT * FROM kb_docs WHERE id = ?').get(id) ?? null; }
export function saveDoc({ id, title, content }) {
  if (!String(title || '').trim() || !String(content || '').trim()) throw Object.assign(new Error('Title and content are required'), { status: 400 });
  if (String(content).length > 100000) throw Object.assign(new Error('Keep a document under 100,000 characters'), { status: 400 });
  if (id && getDoc(id)) {
    db.prepare('UPDATE kb_docs SET title = ?, content = ?, updated_at = ? WHERE id = ?').run(title.trim(), content.trim(), now(), id);
    return getDoc(id);
  }
  const nid = randomUUID();
  db.prepare('INSERT INTO kb_docs (id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(nid, title.trim(), content.trim(), now(), now());
  return getDoc(nid);
}
export function deleteDoc(id) { return db.prepare('DELETE FROM kb_docs WHERE id = ?').run(id).changes > 0; }
export function docsByIds(ids) { return (ids || []).map(getDoc).filter(Boolean); }
