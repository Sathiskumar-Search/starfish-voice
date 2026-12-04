// Outbound campaigns: a lead list dialled through Exotel inside calling hours, with retries.
import { randomUUID } from 'node:crypto';
import { getDb, getAgent, getCall, getSetting } from './db.js';
import { placeOutboundCall, normalisePhone, exotelConfigured } from './exotelApi.js';

const now = () => new Date().toISOString();
const db = () => getDb();

export function createCampaign(input) {
  const agent = getAgent(input.agent_id || '');
  if (!agent) throw Object.assign(new Error('Choose an agent'), { status: 400 });
  const name = String(input.name || '').trim() || `Campaign ${new Date().toLocaleDateString('en-IN')}`;
  const seen = new Set(); const leads = []; const skipped = [];
  for (const l of input.leads || []) {
    const phone = normalisePhone(l.phone || l.mobile || l.number);
    if (!phone) { skipped.push(l.phone || l.mobile || ''); continue; }
    if (seen.has(phone)) continue;
    seen.add(phone);
    const { name: ln = '', phone: _p, mobile: _m, number: _n, ...fields } = l;
    leads.push({ name: String(ln).slice(0, 200), phone, fields });
  }
  if (!leads.length) throw Object.assign(new Error('No valid phone numbers in the lead list'), { status: 400 });
  if (leads.length > 10000) throw Object.assign(new Error('Up to 10,000 leads per campaign'), { status: 400 });
  const days = Array.isArray(input.days) && input.days.length ? input.days.map(Number).filter((d) => d >= 0 && d <= 6) : [1, 2, 3, 4, 5, 6];
  const c = {
    id: randomUUID(), name: name.slice(0, 200), agent_id: agent.id, status: 'draft',
    concurrency: Math.min(20, Math.max(1, Number(input.concurrency) || 2)), max_attempts: Math.min(5, Math.max(1, Number(input.max_attempts) || 2)),
    retry_minutes: Math.min(1440, Math.max(5, Number(input.retry_minutes) || 60)),
    call_from: /^\d\d:\d\d$/.test(input.call_from) ? input.call_from : '10:00', call_to: /^\d\d:\d\d$/.test(input.call_to) ? input.call_to : '19:00',
    days: JSON.stringify(days), created_at: now(),
  };
  db().prepare(`INSERT INTO campaigns (id, name, agent_id, status, concurrency, max_attempts, retry_minutes, call_from, call_to, days, created_at)
    VALUES (:id, :name, :agent_id, :status, :concurrency, :max_attempts, :retry_minutes, :call_from, :call_to, :days, :created_at)`).run(c);
  const ins = db().prepare('INSERT INTO campaign_leads (id, campaign_id, name, phone, fields, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  db().exec('BEGIN');
  try { for (const l of leads) ins.run(randomUUID(), c.id, l.name, l.phone, JSON.stringify(l.fields), 'pending', now()); db().exec('COMMIT'); }
  catch (e) { db().exec('ROLLBACK'); throw e; }
  return { ...getCampaign(c.id), skipped: skipped.length };
}

function stats(id) {
  const rows = db().prepare('SELECT status, COUNT(*) AS n FROM campaign_leads WHERE campaign_id = ? GROUP BY status').all(id);
  const s = { pending: 0, calling: 0, done: 0, failed: 0, total: 0 };
  for (const r of rows) { s[r.status] = r.n; s.total += r.n; }
  return s;
}
export function getCampaign(id) {
  const c = db().prepare('SELECT c.*, a.name AS agent_name FROM campaigns c LEFT JOIN agents a ON a.id = c.agent_id WHERE c.id = ?').get(id);
  return c ? { ...c, days: JSON.parse(c.days), stats: stats(id) } : null;
}
export function listCampaigns() {
  return db().prepare('SELECT id FROM campaigns ORDER BY created_at DESC').all().map((r) => getCampaign(r.id));
}
export function listLeads(id, { status, limit = 200, offset = 0 } = {}) {
  const w = status ? 'AND status = :status' : '';
  return db().prepare(`SELECT * FROM campaign_leads WHERE campaign_id = :id ${w} ORDER BY updated_at DESC LIMIT :limit OFFSET :offset`)
    .all({ id, status: status || null, limit, offset }).map((l) => ({ ...l, fields: JSON.parse(l.fields || '{}') }));
}
export function setCampaignStatus(id, status) {
  const c = getCampaign(id);
  if (!c) return null;
  if (status === 'running' && !exotelConfigured()) throw Object.assign(new Error('Exotel is not set up yet. Add the Exotel details in Integrations.'), { status: 400 });
  db().prepare('UPDATE campaigns SET status = ?, started_at = COALESCE(started_at, ?), last_error = NULL WHERE id = ?').run(status, status === 'running' ? now() : null, id);
  if (status === 'running') tick();
  return getCampaign(id);
}
export function deleteCampaign(id) {
  db().prepare('DELETE FROM campaign_leads WHERE campaign_id = ?').run(id);
  return db().prepare('DELETE FROM campaigns WHERE id = ?').run(id).changes > 0;
}

/** Is it inside the campaign's calling days and hours, in the workspace time zone? */
export function inWindow(c, date = new Date()) {
  const tz = getSetting('workspace', {}).timezone || 'Asia/Kolkata';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(date).map((p) => [p.type, p.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  const hm = `${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`;
  return c.days.includes(day) && hm >= c.call_from && hm < c.call_to;
}

let ticking = false;
export async function tick() {
  if (ticking) return; ticking = true;
  try {
    for (const c of listCampaigns().filter((x) => x.status === 'running')) {
      // Leads stuck in "calling" for 20 minutes are released according to their call's state.
      for (const l of db().prepare("SELECT * FROM campaign_leads WHERE campaign_id = ? AND status = 'calling' AND updated_at < ?").all(c.id, new Date(Date.now() - 20 * 60000).toISOString())) {
        const call = l.last_call_id ? getCall(l.last_call_id) : null;
        onCampaignCallFinished(call || { lead_id: l.id, status: 'failed', end_reason: 'no status from Exotel' });
      }
      if (c.stats.pending === 0 && c.stats.calling === 0) {
        db().prepare("UPDATE campaigns SET status = 'completed', completed_at = ? WHERE id = ?").run(now(), c.id); continue;
      }
      if (!inWindow(c)) continue;
      const agent = getAgent(c.agent_id);
      if (!agent) { db().prepare("UPDATE campaigns SET status = 'paused', last_error = 'The agent was deleted' WHERE id = ?").run(c.id); continue; }
      const free = c.concurrency - c.stats.calling;
      if (free <= 0) continue;
      const leads = db().prepare("SELECT * FROM campaign_leads WHERE campaign_id = ? AND status = 'pending' AND (next_at IS NULL OR next_at <= ?) ORDER BY attempts, updated_at LIMIT ?").all(c.id, now(), free);
      for (const l of leads) {
        db().prepare("UPDATE campaign_leads SET status = 'calling', attempts = attempts + 1, updated_at = ? WHERE id = ?").run(now(), l.id);
        try {
          const call = await placeOutboundCall({ agent, to: l.phone, lead: { id: l.id, name: l.name, fields: JSON.parse(l.fields || '{}') }, campaignId: c.id });
          db().prepare('UPDATE campaign_leads SET last_call_id = ? WHERE id = ?').run(call.id, l.id);
        } catch (err) {
          if (err.callId) db().prepare('UPDATE campaign_leads SET last_call_id = ? WHERE id = ?').run(err.callId, l.id);
          onCampaignCallFinished({ lead_id: l.id, status: 'failed', end_reason: err.message });
          if (err.status === 400 || /401|403/.test(err.message)) {
            db().prepare("UPDATE campaigns SET status = 'paused', last_error = ? WHERE id = ?").run(err.message.slice(0, 300), c.id);
            break;
          }
        }
      }
    }
  } catch (e) { console.error('[campaigns]', e); } finally { ticking = false; }
}

/** Updates the lead after its call: done, retry later, or failed. */
export function onCampaignCallFinished(call) {
  if (!call?.lead_id) return;
  const l = db().prepare('SELECT l.*, c.max_attempts, c.retry_minutes FROM campaign_leads l JOIN campaigns c ON c.id = l.campaign_id WHERE l.id = ?').get(call.lead_id);
  if (!l || l.status === 'done') return;
  const answered = call.status === 'completed' && (call.duration_sec || 0) > 0;
  if (answered) {
    db().prepare("UPDATE campaign_leads SET status = 'done', outcome = ?, updated_at = ? WHERE id = ?").run(call.summary?.outcome || 'answered', now(), l.id);
  } else if (l.attempts < l.max_attempts) {
    db().prepare("UPDATE campaign_leads SET status = 'pending', outcome = ?, next_at = ?, updated_at = ? WHERE id = ?")
      .run(call.end_reason || 'not answered', new Date(Date.now() + l.retry_minutes * 60000).toISOString(), now(), l.id);
  } else {
    db().prepare("UPDATE campaign_leads SET status = 'failed', outcome = ?, updated_at = ? WHERE id = ?").run(call.end_reason || 'not answered', now(), l.id);
  }
}

let timer = null;
export function startCampaignRunner() { if (!timer) { timer = setInterval(tick, 5000); timer.unref?.(); } }
export function stopCampaignRunner() { clearInterval(timer); timer = null; }
