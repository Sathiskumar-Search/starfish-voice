// StarFish Voice dashboard. Talks to the StarFish Voice server API; no sample data.
const API = (window.SF_API_BASE || '').replace(/\/$/, '');
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { status: null, catalog: null, settings: null, providers: null, me: null };

// ---------- helpers ----------
const cur = () => S.settings?.workspace?.currency || '₹';
const money = (n) => `${cur()}${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: n && n < 10 ? 2 : 0, maximumFractionDigits: 2 })}`;
const dur = (s) => { s = Math.round(Number(s) || 0); const m = Math.floor(s / 60); return m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
const mins = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)} min`);
const when = (iso) => { if (!iso) return ''; const d = new Date(iso); const today = new Date().toDateString() === d.toDateString(); return today ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
const initials = (n) => String(n || '?').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
const pill = (tone, text, plain = false) => `<span class="pill ${tone}${plain ? ' plain' : ''}">${esc(text)}</span>`;
const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const PROV_COLORS = { gemini: '#1A73E8', openai: '#10A37F', elevenlabs: '#16171B', sarvam: '#E8590C', deepgram: '#13EF93', exotel: '#2B59C3' };
const provName = (p) => S.catalog?.providers?.[p]?.name || ({ exotel: 'Exotel' })[p] || p;
const OUTCOME = { booked: ['green', 'Booked'], interested: ['blue', 'Interested'], callback: ['amber', 'Callback'], not_interested: ['', 'Not interested'], wrong_number: ['', 'Wrong number'], other: ['', 'Other'] };
const outcomePill = (c) => {
  if (c.live) return '<span class="row" style="gap:6px"><span class="dot-live"></span>Live</span>';
  if (c.status === 'failed') return pill('red', c.end_reason && c.end_reason.length < 20 ? c.end_reason : 'Not connected');
  if (['queued', 'ringing'].includes(c.status)) return pill('amber', 'Ringing');
  const o = OUTCOME[c.summary?.outcome]; return o ? pill(o[0], o[1]) : pill('', 'Completed');
};
const crmPill = (s) => (!s ? '<span class="muted small">Not sent</span>' : s === 'delivered' ? pill('green', 'Sent') : s === 'failed' ? pill('red', 'Failed') : pill('amber', 'Sending'));
const contact = (c) => {
  const phone = c.direction === 'inbound' ? c.from_number : c.to_number;
  const name = c.summary?.name || c.lead?.name;
  if (c.direction === 'test') return { title: name || 'Browser test call', sub: 'Test' };
  return { title: name || phone || 'Unknown', sub: name ? phone : c.direction === 'inbound' ? 'Inbound' : 'Outbound' };
};

function toast(msg, err = false) { const t = $('#toast'); t.textContent = msg; t.className = `toast show${err ? ' err' : ''}`; clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3400); }

class ApiError extends Error { constructor(msg, status, code) { super(msg); this.status = status; this.code = code; } }
async function api(path, { method = 'GET', body, raw = false } = {}) {
  let res;
  try {
    res = await fetch(API + path, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError('Cannot reach the StarFish Voice server.', 0, 'offline'); }
  if (raw) { if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error || `Error ${res.status}`, res.status); return res; }
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new ApiError('The StarFish Voice server is not connected yet.', res.status, 'no-server');
  const data = await res.json();
  if (res.status === 401 && path !== '/api/login') { showGate(); throw new ApiError('Please sign in', 401); }
  if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status);
  return data;
}

const ICON = {
  overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  agents: '<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M2 14h2M20 14h2M9 13v2M15 13v2"/>',
  calls: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  campaigns: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  knowledge: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  integrations: '<path d="M12 22v-5M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
  usage: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>', play: '<polygon points="6 4 20 12 6 20 6 4"/>', upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  spark: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>', check: '<path d="M20 6 9 17l-5-5"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;
const NAV = [
  ['Workspace', [['overview', 'Overview'], ['agents', 'Agents'], ['calls', 'Calls'], ['campaigns', 'Campaigns']]],
  ['Build', [['knowledge', 'Knowledge base'], ['integrations', 'Integrations']]],
  ['Account', [['usage', 'Usage & billing'], ['settings', 'Settings']]],
];
$('#nav').innerHTML = NAV.map(([g, items]) => `<div class="nav-group">${g}</div>${items.map(([id, label]) => `<a class="nav-item" href="#${id}" data-id="${id}">${icon(id)}<span>${label}</span><span class="count" data-count="${id}"></span></a>`).join('')}`).join('');

function header(title, sub = '', actions = '') { $('#page-title').textContent = title; $('#page-sub').textContent = sub; $('#page-actions').innerHTML = actions; document.title = `${title} · StarFish Voice`; }
const empty = (ic, title, text, action = '') => `<div class="empty"><span class="ic">${icon(ic)}</span><b>${esc(title)}</b><p>${esc(text)}</p>${action}</div>`;
const notice = (tone, title, text, action = '') => `<div class="notice ${tone}"><div class="t">${title ? `<b>${esc(title)}</b> ` : ''}${esc(text)}</div>${action}</div>`;
const loading = () => '<div class="card"><div class="skel" style="width:35%"></div><div class="skel"></div><div class="skel" style="width:65%"></div></div>';
const opts = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('');

// ---------- drawer ----------
function openDrawer(html) { $('#drawer-body').innerHTML = html; $('#drawer').classList.add('open'); $('#drawer-scrim').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#drawer-scrim').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
$('#drawer-scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
const drawerHead = (title, sub = '', right = '') => `<div class="drawer-head"><div class="t"><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${right}<button class="icon-btn" type="button" data-act="close-drawer" aria-label="Close">${icon('close')}</button></div>`;

// confirm-by-second-click for destructive buttons
function armed(btn, label = 'Click again to confirm') {
  if (btn.classList.contains('armed')) return true;
  const old = btn.innerHTML; btn.classList.add('armed'); btn.textContent = label;
  setTimeout(() => { btn.classList.remove('armed'); btn.innerHTML = old; }, 4000);
  return false;
}
async function busy(btn, fn) {
  const old = btn?.innerHTML; if (btn) { btn.disabled = true; }
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}

// =====================================================================
// OVERVIEW
// =====================================================================
const V = {};
V.overview = async () => {
  header('Overview', 'Last 30 days across all your agents.', `<a class="btn secondary" href="#calls">All calls</a><a class="btn primary" href="#agent/new">${icon('plus')}New agent</a>`);
  const [o, st] = await Promise.all([api('/api/overview'), api('/api/status')]);
  const rates = Object.keys(S.settings.rates || {}).length;
  const crm = S.settings.crm;
  const steps = [
    [st.providersReady.length > 0, 'Add an AI provider key', 'Gemini, OpenAI, ElevenLabs, Sarvam or Deepgram', '#integrations'],
    [o.agents > 0, 'Create your first agent', 'Pick its brain and voice, then talk to it in the browser', '#agent/new'],
    [st.exotelConfigured, 'Connect your phone line', 'Exotel number for real calls and campaigns', '#integrations'],
    [crm.enabled && crm.url, 'Connect your CRM', 'Every finished call is posted to your webhook', '#integrations'],
    [rates > 0, 'Enter your rates', 'So the dashboard can show what each call costs', '#usage'],
  ];
  const left = steps.filter((s) => !s[0]).length;
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.now() - (29 - i) * 864e5); return d.toISOString().slice(0, 10); });
  const max = Math.max(1, ...days.map((d) => o.byDay[d]?.calls || 0));
  const outcomes = Object.entries(o.outcomes).sort((a, b) => b[1] - a[1]); const omax = Math.max(1, ...outcomes.map((x) => x[1]));
  return `
  ${left ? `<div class="card"><div class="card-head"><div class="t"><h2>Get StarFish Voice ready</h2><p>${5 - left} of 5 done</p></div></div>
    <ol class="steps">${steps.map(([ok, t, s, href], i) => `<li class="${ok ? 'done' : ''}"><span class="n">${ok ? icon('check') : i + 1}</span><div class="t"><b>${esc(t)}</b><small>${esc(s)}</small></div>${ok ? '' : `<a class="btn secondary sm" href="${href}">Set up</a>`}</li>`).join('')}</ol></div>` : ''}
  <section class="grid cols-5">
    ${stat('Calls', o.calls.toLocaleString('en-IN'), `${o.live.length} live now`)}
    ${stat('Answered', o.calls ? `${Math.round((o.answered / o.calls) * 100)}%` : '0%', `${o.answered} conversations`)}
    ${stat('Talk time', mins(o.minutes), o.answered ? `avg ${dur((o.minutes * 60) / o.answered)} per call` : 'no calls yet')}
    ${stat('Hot leads', o.hotLeads, 'booked or interested')}
    ${stat('Estimated cost', money(o.cost), rates ? 'from your rates' : 'set rates in Usage')}
  </section>
  <section class="split">
    <div class="card"><div class="card-head"><div class="t"><h2>Calls per day</h2><p>Answered and not answered</p></div><div class="legend"><span><i style="background:var(--yellow)"></i>Answered</span><span><i style="background:#DCDAD2"></i>Not answered</span></div></div>
      <div class="bars">${days.map((d) => { const v = o.byDay[d] || { calls: 0, answered: 0 }; return `<div class="b" data-tip="${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${v.calls} calls, ${v.answered} answered"><i class="miss" style="height:${((v.calls - v.answered) / max) * 100}%"></i><i class="ans" style="height:${(v.answered / max) * 100}%"></i></div>`; }).join('')}</div>
      <div class="axis"><span>${new Date(days[0]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span><span>Today</span></div></div>
    <div class="grid">
      <div class="card"><div class="card-head"><div class="t"><h2>Live now</h2></div>${o.live.length ? pill('green', `${o.live.length} on call`) : ''}</div>
        ${o.live.length ? o.live.map((l) => `<div class="row"><span class="dot-live"></span><div class="who" style="flex:1"><b>${esc(l.agent)}</b><small>${l.channel === 'exotel' ? 'Phone' : 'Browser'} · started ${when(new Date(l.startedAt).toISOString())}</small></div><button class="btn ghost sm" data-call="${l.id}">Open</button></div>`).join('') : '<p class="muted" style="margin:0">No calls in progress.</p>'}</div>
      <div class="card"><div class="card-head"><div class="t"><h2>Outcomes</h2><p>From the AI summary of each call</p></div></div>
        ${outcomes.length ? outcomes.map(([k, n]) => `<div class="hrow"><span>${esc(OUTCOME[k]?.[1] || k)}</span><div class="meter"><i style="width:${(n / omax) * 100}%"></i></div><b>${n}</b></div>`).join('') : '<p class="muted" style="margin:0">Appears after the first answered calls.</p>'}</div>
    </div>
  </section>
  <div class="card flush"><div class="card-pad card-head"><div class="t"><h2>Latest calls</h2></div><a class="btn ghost sm" href="#calls">View all</a></div>
    ${o.recent.length ? callTable(o.recent, true) : empty('calls', 'No calls yet', 'Talk to an agent in your browser, call your phone, or start a campaign.', '<a class="btn primary" href="#agents">Go to agents</a>')}</div>`;
};
const stat = (label, value, note) => `<div class="card stat"><span class="label">${esc(label)}</span><span class="value">${esc(value)}</span><span class="note">${esc(note)}</span></div>`;

function callTable(calls, compact = false) {
  return `<div class="table-wrap"><table><thead><tr><th>Contact</th><th>Agent</th><th>Outcome</th><th class="num">Length</th>${compact ? '' : '<th class="num hide-sm">Cost</th><th class="hide-sm">CRM</th>'}<th class="num">When</th></tr></thead><tbody>
  ${calls.map((c) => { const p = contact(c); return `<tr class="click" data-call="${c.id}" tabindex="0"><td><div class="who"><b>${esc(p.title)}</b><small>${esc(p.sub || '')}</small></div></td><td>${esc(c.agent_name || '·')}</td><td>${outcomePill(c)}</td><td class="num">${c.duration_sec ? dur(c.duration_sec) : '·'}</td>${compact ? '' : `<td class="num hide-sm">${c.cost ? money(c.cost) : '·'}</td><td class="hide-sm">${crmPill(c.crm_status)}</td>`}<td class="num muted">${when(c.created_at)}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}

// =====================================================================
// AGENTS
// =====================================================================
V.agents = async () => {
  header('Agents', 'Voice agents that call and answer for StarFish.', `<button class="btn secondary" data-act="templates">Use a template</button><a class="btn primary" href="#agent/new">${icon('plus')}New agent</a>`);
  const agents = await api('/api/agents');
  setCount('agents', agents.length);
  if (!agents.length) return `<div class="card">${empty('agents', 'No agents yet', 'Create an agent from scratch or start from the saved Kavya sales script.', '<div class="row"><button class="btn secondary" data-act="templates">Use a template</button><a class="btn primary" href="#agent/new">New agent</a></div>')}</div>`;
  return `<section class="grid cols-3">${agents.map((a) => `<div class="card agent-card">
    <div class="top"><span class="avatar">${esc(initials(a.name))}</span><div style="flex:1"><h3>${esc(a.name)}</h3><span class="muted small">${esc(engineLabel(a))}</span></div></div>
    <dl class="kv"><dt>Language</dt><dd>${esc(S.catalog.languages[a.language] || a.language)}</dd><dt>Calls</dt><dd>${a.calls}${a.last_call ? ` · last ${when(a.last_call)}` : ''}</dd><dt>Knowledge</dt><dd>${a.kb_ids.length ? `${a.kb_ids.length} document${a.kb_ids.length > 1 ? 's' : ''}` : 'None'}</dd></dl>
    <div class="row"><a class="btn dark sm" href="#agent/${a.id}/test">${icon('mic')}Talk</a><a class="btn secondary sm" href="#agent/${a.id}">Edit</a><button class="btn ghost sm" data-act="dup-agent" data-id="${a.id}">Duplicate</button><span class="spacer"></span><button class="btn danger sm" data-act="del-agent" data-id="${a.id}">Delete</button></div>
  </div>`).join('')}</section>`;
};
function engineLabel(a) {
  if (a.engine === 'pipeline') return `${provName(a.stt_provider)} → ${provName(a.llm_provider)} → ${provName(a.tts_provider)}`;
  return a.realtime_provider === 'openai' ? 'OpenAI Realtime' : 'Gemini Live';
}

// ----- agent editor -----
const BLANK = { name: '', language: 'ta-IN', first_message: '', system_prompt: '', engine: 'realtime', realtime_provider: 'gemini', realtime_model: '', voice: 'Kore',
  llm_provider: 'gemini', llm_model: '', stt_provider: 'sarvam', stt_model: '', tts_provider: 'sarvam', tts_model: 'bulbul:v3', tts_voice: 'kavya', speed: 1, temperature: 0.6,
  kb_ids: [], allow_end_call: 1, crm_enabled: 1, max_call_seconds: 600 };
let ED = null; let edTab = 'basics'; let edDirty = false;

V.agent = async (id, sub) => {
  const [agent, kb, prov] = await Promise.all([id === 'new' ? null : api(`/api/agents/${id}`), api('/api/kb'), api('/api/providers')]);
  S.providers = prov;
  ED = agent ? { ...agent } : { ...BLANK, ...(S.template || {}) }; S.template = null; edDirty = !agent && !!ED.name;
  ED._kb = kb; edTab = sub === 'test' ? edTab : 'basics';
  header(agent ? agent.name : 'New agent', agent ? engineLabel(agent) : 'Set up how it talks, sounds and thinks.',
    `<a class="btn ghost" href="#agents">Back</a><button class="btn primary" data-act="save-agent">${agent ? 'Save changes' : 'Create agent'}</button>`);
  setTimeout(() => { if (sub === 'test') $('#tc-browser')?.focus(); }, 50);
  return `<div class="split"><div class="card" id="ed-card">${editorBody()}</div><div class="sticky" id="test-panel">${testPanel()}</div></div>`;
};
const hasKey = (p) => S.providers?.providers?.find((x) => x.id === p)?.key?.set;
const keyWarn = (p) => (hasKey(p) ? '' : notice('warn', `${provName(p)} key missing.`, 'Calls with this choice will fail until you add the key.', '<a class="btn secondary sm" href="#integrations">Add key</a>'));
function voiceList(kind, p, model) {
  const k = kind === 'realtime' ? `realtime:${p}` : p === 'sarvam' ? `tts:sarvam:${model || 'bulbul:v3'}` : `tts:${p}`;
  return S.catalog.voices[k] || [];
}
function editorBody() {
  const e = ED; const c = S.catalog;
  const tabs = [['basics', 'Basics'], ['brain', 'Brain & voice'], ['knowledge', 'Knowledge'], ['rules', 'Call rules']];
  let body = '';
  if (edTab === 'basics') {
    body = `<div class="fields two"><label class="field"><span>Agent name</span><input class="input" data-k="name" value="${esc(e.name)}" placeholder="Kavya, laundry franchise leads"></label>
      <label class="field"><span>Main language</span><select class="input" data-k="language">${opts(Object.entries(c.languages), e.language)}</select></label></div>
      <label class="field"><span>Opening line</span><input class="input" data-k="first_message" value="${esc(e.first_message)}" placeholder="Vanakkam {{name}}! I am calling from StarFish India..."><small>What the agent says first. Leave empty to let it greet in its own words.</small></label>
      <label class="field"><span>Instructions</span><textarea class="input tall" data-k="system_prompt" id="ed-prompt" placeholder="Who the agent is, the goal of the call, the questions to ask, what never to say.">${esc(e.system_prompt)}</textarea></label>
      <div class="row"><span class="muted small">Insert lead details:</span><div class="chips">${['name', 'phone', 'city', 'interest', 'source'].map((v) => `<button type="button" class="chip" data-var="${v}">{{${v}}}</button>`).join('')}</div></div>`;
  } else if (edTab === 'brain') {
    const rtVoices = voiceList('realtime', e.realtime_provider);
    const ttsVoices = voiceList('tts', e.tts_provider, e.tts_model);
    const custom = e.tts_voice && !ttsVoices.some(([v]) => v === e.tts_voice);
    body = `<div class="field"><span>How the agent works</span><div class="seg" data-seg="engine">${[['realtime', 'Realtime (one model)'], ['pipeline', 'Pipeline (mix providers)']].map(([v, l]) => `<button type="button" data-v="${v}" class="${e.engine === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <small>${e.engine === 'realtime' ? 'One speech-to-speech model listens, thinks and talks. Fastest and most natural.' : 'Pick speech to text, the AI model and the voice separately. Best for Tamil voices like Sarvam and ElevenLabs.'}</small></div>`;
    if (e.engine === 'realtime') {
      body += `<div class="field"><span>Provider</span><div class="seg" data-seg="realtime_provider">${[['gemini', 'Gemini Live'], ['openai', 'OpenAI Realtime']].map(([v, l]) => `<button type="button" data-v="${v}" class="${e.realtime_provider === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${keyWarn(e.realtime_provider)}
        <div class="fields two"><label class="field"><span>Model</span><input class="input" data-k="realtime_model" list="dl-rt" value="${esc(e.realtime_model)}" placeholder="${esc(c.models.realtime[e.realtime_provider][0])}"><datalist id="dl-rt">${c.models.realtime[e.realtime_provider].map((m) => `<option value="${esc(m)}">`).join('')}</datalist></label>
        <label class="field"><span>Voice</span><select class="input" data-k="voice">${opts(rtVoices, e.voice)}</select></label></div>
        <div class="fields two"><label class="field"><span>Creativity (${Number(e.temperature).toFixed(1)})</span><input type="range" min="0" max="1.2" step="0.1" data-k="temperature" value="${e.temperature}"></label>
        ${e.realtime_provider === 'openai' ? `<label class="field"><span>Speaking speed (${Number(e.speed).toFixed(2)}×)</span><input type="range" min="0.7" max="1.3" step="0.05" data-k="speed" value="${e.speed}"></label>` : '<span></span>'}</div>`;
    } else {
      body += `<h3 class="section-title">1 · Hearing (speech to text)</h3>
        <div class="fields two"><label class="field"><span>Provider</span><select class="input" data-k="stt_provider" data-re>${opts(Object.keys(c.models.stt).map((p) => [p, provName(p)]), e.stt_provider)}</select></label>
        <label class="field"><span>Model</span><input class="input" data-k="stt_model" list="dl-stt" value="${esc(e.stt_model)}" placeholder="${esc(c.models.stt[e.stt_provider]?.[0] || '')}"><datalist id="dl-stt">${(c.models.stt[e.stt_provider] || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist></label></div>
        ${keyWarn(e.stt_provider)}
        <h3 class="section-title">2 · Thinking (AI model)</h3>
        <div class="fields three"><label class="field"><span>Provider</span><select class="input" data-k="llm_provider" data-re>${opts(Object.keys(c.models.llm).map((p) => [p, provName(p)]), e.llm_provider)}</select></label>
        <label class="field"><span>Model</span><input class="input" data-k="llm_model" list="dl-llm" value="${esc(e.llm_model)}" placeholder="${esc(c.models.llm[e.llm_provider]?.[0] || '')}"><datalist id="dl-llm">${(c.models.llm[e.llm_provider] || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist></label>
        <label class="field"><span>Creativity (${Number(e.temperature).toFixed(1)})</span><input type="range" min="0" max="1.2" step="0.1" data-k="temperature" value="${e.temperature}"></label></div>
        ${keyWarn(e.llm_provider)}
        <h3 class="section-title">3 · Speaking (voice)</h3>
        <div class="fields three"><label class="field"><span>Provider</span><select class="input" data-k="tts_provider" data-re>${opts(Object.keys(c.models.tts).map((p) => [p, provName(p)]), e.tts_provider)}</select></label>
        <label class="field"><span>Voice model</span><select class="input" data-k="tts_model" data-re>${opts((c.models.tts[e.tts_provider] || []).map((m) => [m, m]), e.tts_model)}</select></label>
        <label class="field"><span>Voice</span><select class="input" data-k="tts_voice" data-re>${opts([...ttsVoices, ['__custom', 'Custom voice ID…']], custom ? '__custom' : e.tts_voice)}</select></label></div>
        ${custom || e.tts_voice === '__custom' ? `<label class="field"><span>Custom voice ID</span><input class="input" data-k="tts_voice" value="${esc(e.tts_voice === '__custom' ? '' : e.tts_voice)}" placeholder="Paste a voice ID from your ${esc(provName(e.tts_provider))} account"></label>` : ''}
        <div class="row"><label class="field" style="flex:1"><span>Speaking speed (${Number(e.speed).toFixed(2)}×)</span><input type="range" min="0.7" max="1.3" step="0.05" data-k="speed" value="${e.speed}"></label>
        <button type="button" class="btn secondary" data-act="preview-voice">${icon('play')}Preview voice</button></div>
        ${keyWarn(e.tts_provider)}`;
    }
  } else if (edTab === 'knowledge') {
    body = ED._kb.length ? `<p class="muted" style="margin:0">Ticked documents are added to the agent's instructions on every call.</p>
      <div class="grid">${ED._kb.map((d) => `<label class="check ${e.kb_ids.includes(d.id) ? 'on' : ''}"><input type="checkbox" data-kb="${d.id}"${e.kb_ids.includes(d.id) ? ' checked' : ''}><div style="flex:1"><b>${esc(d.title)}</b><div class="muted small">${d.content.length.toLocaleString('en-IN')} characters</div></div></label>`).join('')}</div>
      <a class="btn ghost sm" href="#knowledge">Manage knowledge base</a>`
      : empty('knowledge', 'No documents yet', 'Add price lists, machine specs and FAQs, then tick them here.', '<a class="btn primary" href="#knowledge">Add a document</a>');
  } else {
    body = `<div class="opt"><div class="t"><b>Agent can hang up</b><small>Ends the call politely when the conversation is finished.</small></div><button type="button" class="switch" data-sw="allow_end_call" role="switch" aria-checked="${!!e.allow_end_call}"></button></div>
      <div class="opt"><div class="t"><b>Send calls to your CRM</b><small>Uses the webhook in Integrations.</small></div><button type="button" class="switch" data-sw="crm_enabled" role="switch" aria-checked="${!!e.crm_enabled}"></button></div>
      <div class="opt"><div class="t"><b>Longest call</b><small>The call ends after this, whatever happens.</small></div><select class="input" style="width:150px" data-k="max_call_seconds">${opts([[180, '3 minutes'], [300, '5 minutes'], [600, '10 minutes'], [900, '15 minutes'], [1800, '30 minutes']], e.max_call_seconds || 600)}</select></div>`;
  }
  return `<div class="editor-nav">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${edTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
}
function testPanel() {
  const saved = !!ED?.id;
  return `<div class="card"><div class="card-head"><div class="t"><h2>Test this agent</h2><p>${saved ? 'Talk to it before it calls anyone.' : 'Create the agent first, then test it here.'}</p></div></div>
    <div class="call-box"><div class="row"><b style="flex:1" id="tc-state">Ready</b><span class="mono muted" id="tc-timer">0:00</span></div><div class="level"><i id="tc-level"></i></div>
      <div class="row"><button class="btn primary" style="flex:1" id="tc-browser" data-act="talk"${saved ? '' : ' disabled'}>${icon('mic')}Talk in browser</button><button class="btn danger hidden" id="tc-hang" data-act="hangup-test">End</button></div></div>
    <div class="transcript" id="tc-lines"></div>
    <div class="field"><span>Or call a phone</span><div class="key-row"><input class="input" id="tc-number" inputmode="tel" placeholder="98765 43210"><button class="btn dark" data-act="call-phone"${saved && S.status?.exotelConfigured ? '' : ' disabled'}>${icon('phone')}Call</button></div>
      <small>${S.status?.exotelConfigured ? 'Uses your Exotel number.' : 'Connect Exotel in Integrations to call phones.'}</small></div></div>`;
}
function rerenderEditor() { const y = window.scrollY; $('#ed-card').innerHTML = editorBody(); window.scrollTo(0, y); }

async function saveAgent(btn) {
  const body = { ...ED }; delete body._kb;
  if (body.tts_voice === '__custom') body.tts_voice = '';
  if (!String(body.name || '').trim()) { edTab = 'basics'; rerenderEditor(); toast('Give the agent a name', true); return null; }
  return busy(btn, async () => {
    const saved = ED.id ? await api(`/api/agents/${ED.id}`, { method: 'PUT', body }) : await api('/api/agents', { method: 'POST', body });
    const kb = ED._kb; ED = { ...saved, _kb: kb }; edDirty = false;
    toast('Agent saved');
    if (location.hash !== `#agent/${saved.id}`) { history.replaceState(null, '', `#agent/${saved.id}`); header(saved.name, engineLabel(saved), $('#page-actions').innerHTML.replace('Create agent', 'Save changes')); $('#test-panel').innerHTML = testPanel(); }
    return saved;
  });
}

// ----- browser test call -----
class BrowserCall {
  constructor(agentId) { this.agentId = agentId; this.sources = new Set(); this.nextTime = 0; }
  async start() {
    const { token, wsUrl } = await api('/api/ws-token');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    this.micCtx = new AudioContext();
    await this.micCtx.audioWorklet.addModule('/mic-worklet.js');
    this.playCtx = new AudioContext({ sampleRate: 24000 });
    const base = wsUrl || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/browser`;
    this.ws = new WebSocket(`${base}?agentId=${encodeURIComponent(this.agentId)}&token=${encodeURIComponent(token)}`);
    this.ws.binaryType = 'arraybuffer';
    this.ws.onmessage = (ev) => (typeof ev.data === 'string' ? this.onEvent(JSON.parse(ev.data)) : this.play(ev.data));
    this.ws.onclose = () => this.cleanup();
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('Could not connect to the voice server')); });
    const src = this.micCtx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.micCtx, 'mic-capture');
    this.node.port.onmessage = ({ data }) => { const l = $('#tc-level'); if (l) l.style.width = `${Math.min(100, data.peak * 160)}%`; if (this.ws.readyState === 1) this.ws.send(data.pcm); };
    src.connect(this.node);
  }
  play(buf) {
    const pcm = new Int16Array(buf); const a = this.playCtx.createBuffer(1, pcm.length, 24000); const ch = a.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const n = this.playCtx.createBufferSource(); n.buffer = a; n.connect(this.playCtx.destination);
    const t = Math.max(this.playCtx.currentTime + 0.03, this.nextTime); n.start(t); this.nextTime = t + a.duration;
    this.sources.add(n); n.onended = () => this.sources.delete(n);
  }
  clear() { for (const s of this.sources) { try { s.stop(); } catch { /* done */ } } this.sources.clear(); this.nextTime = 0; }
  onEvent(ev) {
    if (ev.type === 'started') { setTc('On call'); this.t0 = Date.now(); this.timer = setInterval(() => { const s = Math.floor((Date.now() - this.t0) / 1000); const el = $('#tc-timer'); if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500); }
    else if (ev.type === 'clear' || ev.type === 'interrupted') this.clear();
    else if (ev.type === 'partial') line(ev.role, ev.text, true);
    else if (ev.type === 'line') line(ev.role, ev.text);
    else if (ev.type === 'error') line('system', ev.message);
    else if (ev.type === 'ended' && !this.endShown) { this.endShown = true; line('system', `Call ended: ${ev.reason}`); }
  }
  hangup() { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type: 'hangup' })); setTimeout(() => this.ws?.close(), 300); }
  cleanup() {
    if (this.done) return; this.done = true; clearInterval(this.timer);
    this.node?.disconnect(); this.stream?.getTracks().forEach((t) => t.stop()); this.micCtx?.close(); setTimeout(() => this.playCtx?.close(), 1500);
    setTc('Call ended'); $('#tc-hang')?.classList.add('hidden'); const b = $('#tc-browser'); if (b) b.disabled = false; const l = $('#tc-level'); if (l) l.style.width = '0';
    S.call = null;
  }
}
const setTc = (t) => { const el = $('#tc-state'); if (el) el.textContent = t; };
function line(role, text, partial = false) {
  const box = $('#tc-lines'); if (!box) return;
  $('.bubble.partial', box)?.remove();
  const label = role === 'agent' ? 'Agent' : role === 'caller' ? 'You' : '';
  box.insertAdjacentHTML('beforeend', `<div class="bubble ${esc(role)}${partial ? ' partial' : ''}">${label ? `<small>${label}</small>` : ''}${esc(text)}</div>`);
  box.scrollTop = 1e9;
}

// =====================================================================
// CALLS
// =====================================================================
const CF = { status: '', agentId: '', q: '', offset: 0 };
V.calls = async () => {
  header('Calls', 'Every call with its transcript, lead summary and cost.');
  const [{ total, calls }, agents] = await Promise.all([
    api(`/api/calls?limit=50&offset=${CF.offset}${CF.status ? `&status=${CF.status}` : ''}${CF.agentId ? `&agentId=${CF.agentId}` : ''}${CF.q ? `&q=${encodeURIComponent(CF.q)}` : ''}`),
    api('/api/agents'),
  ]);
  return `<div class="row"><div class="seg" data-filter="status">${[['', 'All'], ['completed', 'Completed'], ['failed', 'Not connected'], ['in-progress', 'Live']].map(([v, l]) => `<button type="button" data-v="${v}" class="${CF.status === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <span class="spacer"></span><select class="input" style="width:200px" id="cf-agent">${opts([['', 'All agents'], ...agents.map((a) => [a.id, a.name])], CF.agentId)}</select>
    <input class="input" style="width:240px" id="cf-q" type="search" placeholder="Search number, name, agent" value="${esc(CF.q)}"></div>
  <div class="card flush">${calls.length ? callTable(calls) : empty('calls', CF.q || CF.status || CF.agentId ? 'No calls match' : 'No calls yet', CF.q || CF.status || CF.agentId ? 'Try another filter.' : 'Calls appear here as soon as they start.')}
    ${total > 50 ? `<div class="row card-pad" style="border-top:1px solid var(--border)"><span class="muted small" style="flex:1">${CF.offset + 1} to ${Math.min(total, CF.offset + 50)} of ${total}</span><button class="btn secondary sm" data-act="page" data-d="-50"${CF.offset ? '' : ' disabled'}>Previous</button><button class="btn secondary sm" data-act="page" data-d="50"${CF.offset + 50 < total ? '' : ' disabled'}>Next</button></div>` : ''}</div>`;
};
async function openCall(id) {
  openDrawer(loading());
  try {
    const c = await api(`/api/calls/${id}`);
    const p = contact(c); const s = c.summary || {};
    const rec = c.recording_file ? `${API}/recordings/${encodeURIComponent(c.recording_file)}` : null;
    const fields = [['Name', s.name], ['City', s.city], ['Interest', s.interest], ['Budget', s.budget], ['Timeline', s.timeline], ['Next step', s.next_step], ['Callback', s.callback_time], ['Lead score', s.lead_score != null ? `${s.lead_score} / 100` : null]].filter(([, v]) => v);
    openDrawer(`${drawerHead(p.title, `${c.agent?.name || 'Deleted agent'} · ${new Date(c.created_at).toLocaleString('en-IN')}`)}
      <div class="row">${outcomePill(c)}${pill('', c.direction === 'test' ? 'Browser test' : c.direction === 'inbound' ? 'Inbound' : 'Outbound', true)}${c.duration_sec ? pill('', dur(c.duration_sec), true) : ''}${c.engine_label ? pill('', c.engine_label, true) : ''}</div>
      <div class="row">${c.live ? `<button class="btn danger" data-act="end-live" data-id="${c.id}">End call</button>` : ''}<button class="btn dark" data-act="send-crm" data-id="${c.id}">Send to CRM</button><button class="btn secondary" data-act="summarise" data-id="${c.id}">${icon('spark')}${c.summary ? 'Redo summary' : 'AI summary'}</button></div>
      ${c.error ? notice('err', 'Error.', c.error) : ''}
      ${s.summary ? `<div class="notice tip"><div class="t"><b>Summary.</b> ${esc(s.summary)}</div></div>` : ''}
      ${fields.length ? `<dl class="kv">${fields.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      ${rec ? `<audio controls preload="none" src="${esc(rec)}" style="width:100%"></audio><span class="muted small">Left ear: customer · right ear: agent</span>` : ''}
      <h3 class="section-title">Transcript</h3>
      ${c.transcript.length ? `<div class="transcript" style="max-height:none">${c.transcript.map((l) => `<div class="bubble ${esc(l.role)}"><small>${l.role === 'agent' ? 'Agent' : l.role === 'caller' ? 'Customer' : ''} ${l.role !== 'system' ? `· ${dur(l.at_ms / 1000)}` : ''}</small>${esc(l.text)}</div>`).join('')}</div>` : '<p class="muted" style="margin:0">No transcript.</p>'}
      ${c.cost.lines.length ? `<h3 class="section-title">Cost</h3><div class="table-wrap"><table><tbody>${c.cost.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="num muted">${l.qty.toFixed(l.qty < 1 ? 3 : 1)} ${esc(l.unit)}</td><td class="num">${l.rate ? money(l.amount) : '<span class="muted">no rate</span>'}</td></tr>`).join('')}<tr><td><b>Total</b></td><td></td><td class="num"><b>${money(c.cost.total)}</b></td></tr></tbody></table></div>` : ''}
      ${c.deliveries.length ? `<h3 class="section-title">CRM deliveries</h3>${c.deliveries.map((d) => `<div class="row small"><span>${crmPill(d.status)}</span><span class="muted">${when(d.created_at)} · ${d.attempts} attempt${d.attempts > 1 ? 's' : ''}${d.http_status ? ` · HTTP ${d.http_status}` : ''}</span>${d.error ? `<span class="muted" style="flex-basis:100%">${esc(d.error)}</span>` : ''}</div>`).join('')}` : ''}`);
  } catch (e) { openDrawer(`${drawerHead('Call')}${notice('err', '', e.message)}`); }
}

// =====================================================================
// CAMPAIGNS
// =====================================================================
V.campaigns = async () => {
  header('Campaigns', 'Call a lead list automatically inside your calling hours.', `<button class="btn primary" data-act="new-campaign">${icon('plus')}New campaign</button>`);
  const [list, st] = await Promise.all([api('/api/campaigns'), api('/api/status')]);
  setCount('campaigns', list.filter((c) => c.status === 'running').length || '');
  const tone = { running: 'green', paused: 'amber', draft: '', completed: 'blue' };
  return `${st.exotelConfigured ? '' : notice('warn', 'Exotel is not connected.', 'Campaigns dial from your Exotel number. You can prepare campaigns now and start them once Exotel is set up.', '<a class="btn secondary sm" href="#integrations">Connect</a>')}
  ${list.length ? `<div class="grid">${list.map((c) => { const s = c.stats; const pct = s.total ? Math.round(((s.done + s.failed) / s.total) * 100) : 0; return `<div class="card">
    <div class="card-head"><div class="t"><h2>${esc(c.name)}</h2><p>${esc(c.agent_name || 'Deleted agent')} · ${c.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')} · ${c.call_from} to ${c.call_to} · ${c.concurrency} at a time</p></div>${pill(tone[c.status], c.status[0].toUpperCase() + c.status.slice(1))}</div>
    ${c.last_error ? notice('err', 'Paused.', c.last_error) : ''}
    <div class="meter"><i style="width:${pct}%"></i></div>
    <div class="row small"><span><b>${s.total}</b> leads</span><span class="muted">·</span><span><b>${s.done}</b> reached</span><span class="muted">·</span><span><b>${s.calling}</b> calling</span><span class="muted">·</span><span><b>${s.pending}</b> waiting</span><span class="muted">·</span><span><b>${s.failed}</b> unreachable</span>
      <span class="spacer"></span>${c.status === 'running' ? `<button class="btn secondary sm" data-act="camp" data-do="pause" data-id="${c.id}">Pause</button>` : c.status !== 'completed' ? `<button class="btn primary sm" data-act="camp" data-do="start" data-id="${c.id}">Start</button>` : ''}
      <button class="btn ghost sm" data-act="camp-leads" data-id="${c.id}">Leads</button><button class="btn danger sm" data-act="camp-del" data-id="${c.id}">Delete</button></div></div>`; }).join('')}</div>`
    : `<div class="card">${empty('campaigns', 'No campaigns yet', 'Upload a CSV of leads, choose an agent and the hours to call.', `<button class="btn primary" data-act="new-campaign">New campaign</button>`)}</div>`}`;
};
function parseCsv(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t' || ch === ';') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
function leadsFrom(text) {
  const rows = parseCsv(text); if (!rows.length) return [];
  const head = rows[0].map((h) => h.toLowerCase());
  const hasHead = head.some((h) => /name|phone|mobile|number|city/.test(h)) && !rows[0].some((c) => /\d{7,}/.test(c.replace(/\D/g, '')));
  if (!hasHead) return rows.map((r) => { const ph = r.find((c) => c.replace(/\D/g, '').length >= 10) || ''; return { name: r.find((c) => c !== ph) || '', phone: ph }; });
  const pi = head.findIndex((h) => /phone|mobile|number|contact/.test(h)); const ni = head.findIndex((h) => /name/.test(h));
  return rows.slice(1).map((r) => { const o = {}; head.forEach((h, i) => { if (i !== pi && i !== ni && h) o[h.replace(/[^\w]+/g, '_')] = r[i] || ''; }); return { ...o, name: r[ni] || '', phone: r[pi] || '' }; });
}
async function newCampaign() {
  const agents = await api('/api/agents');
  if (!agents.length) { toast('Create an agent first', true); location.hash = '#agent/new'; return; }
  openDrawer(`${drawerHead('New campaign', 'Saved as a draft. Nothing is dialled until you press Start.')}
    <div class="fields two"><label class="field"><span>Name</span><input class="input" id="cp-name" placeholder="Meta leads, December"></label>
    <label class="field"><span>Agent</span><select class="input" id="cp-agent">${opts(agents.map((a) => [a.id, a.name]))}</select></label></div>
    <label class="field"><span>Lead list (CSV with a phone column; other columns become {{variables}})</span><input class="input" type="file" id="cp-file" accept=".csv,text/csv,text/plain"></label>
    <label class="field"><span>Or paste leads</span><textarea class="input" id="cp-leads" placeholder="name,phone,city&#10;Ramesh,9840211118,Coimbatore"></textarea><small id="cp-count">0 leads</small></label>
    <div class="field"><span>Calling days</span><div class="chips" id="cp-days">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="check${i ? ' on' : ''}" style="padding:6px 10px"><input type="checkbox" value="${i}"${i ? ' checked' : ''}>${d}</label>`).join('')}</div></div>
    <div class="fields three"><label class="field"><span>From</span><input class="input" type="time" id="cp-from" value="10:00"></label><label class="field"><span>To</span><input class="input" type="time" id="cp-to" value="19:00"></label>
    <label class="field"><span>Calls at a time</span><input class="input" type="number" min="1" max="20" id="cp-conc" value="2"></label></div>
    <div class="fields two"><label class="field"><span>Attempts per lead</span><select class="input" id="cp-att">${opts([[1, '1'], [2, '2'], [3, '3'], [4, '4']], 2)}</select></label>
    <label class="field"><span>Retry after</span><select class="input" id="cp-retry">${opts([[30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [1440, 'Next day']], 60)}</select></label></div>
    <div class="row"><button class="btn secondary" data-act="create-campaign" data-start="0">Save draft</button><button class="btn primary" data-act="create-campaign" data-start="1">Save and start</button></div>
    <p class="muted small" style="margin:0">Only call people who asked to hear from StarFish. Numbers on DND should be removed before upload.</p>`);
}
async function campaignLeads(id) {
  openDrawer(loading());
  const c = await api(`/api/campaigns/${id}`);
  const tone = { pending: '', calling: 'amber', done: 'green', failed: 'red' };
  openDrawer(`${drawerHead(c.name, `${c.stats.total} leads`)}
    <div class="table-wrap"><table><thead><tr><th>Lead</th><th>Status</th><th class="num">Tries</th><th>Result</th></tr></thead><tbody>
    ${c.leads.map((l) => `<tr${l.last_call_id ? ` class="click" data-call="${l.last_call_id}"` : ''}><td><div class="who"><b>${esc(l.name || l.phone)}</b><small>${esc(l.name ? l.phone : '')}</small></div></td><td>${pill(tone[l.status], l.status)}</td><td class="num">${l.attempts}</td><td class="muted small">${esc(l.outcome || '')}</td></tr>`).join('')}
    </tbody></table></div>`);
}

// =====================================================================
// KNOWLEDGE BASE
// =====================================================================
V.knowledge = async () => {
  header('Knowledge base', 'Facts your agents answer from: price lists, specs, FAQs, policies.', `<button class="btn primary" data-act="kb-new">${icon('plus')}New document</button>`);
  const docs = await api('/api/kb'); S.docs = docs;
  return docs.length ? `<div class="card flush"><div class="table-wrap"><table><thead><tr><th>Document</th><th>Used by</th><th class="num">Size</th><th class="num">Updated</th></tr></thead><tbody>
    ${docs.map((d) => `<tr class="click" data-act="kb-edit" data-id="${d.id}"><td><div class="who"><b>${esc(d.title)}</b><small>${esc(d.content.slice(0, 90))}${d.content.length > 90 ? '…' : ''}</small></div></td><td>${d.used_by.length ? esc(d.used_by.join(', ')) : '<span class="muted">No agent</span>'}</td><td class="num">${d.content.length.toLocaleString('en-IN')}</td><td class="num muted">${when(d.updated_at)}</td></tr>`).join('')}
    </tbody></table></div></div>` : `<div class="card">${empty('knowledge', 'No documents yet', 'Paste or upload text. Agents read it on every call, so keep it factual and short.', '<button class="btn primary" data-act="kb-new">New document</button>')}</div>`;
};
function kbDrawer(d = null) {
  openDrawer(`${drawerHead(d ? 'Edit document' : 'New document', d?.used_by?.length ? `Used by ${d.used_by.join(', ')}` : '')}
    <label class="field"><span>Title</span><input class="input" id="kb-title" value="${esc(d?.title || '')}" placeholder="Machine price list 2026"></label>
    <label class="field"><span>Upload a text, Markdown or CSV file</span><input class="input" type="file" id="kb-file" accept=".txt,.md,.csv,text/plain"></label>
    <label class="field"><span>Content</span><textarea class="input tall" id="kb-content">${esc(d?.content || '')}</textarea></label>
    <div class="row"><button class="btn primary" data-act="kb-save" data-id="${d?.id || ''}">Save</button>${d ? `<span class="spacer"></span><button class="btn danger" data-act="kb-del" data-id="${d.id}">Delete</button>` : ''}</div>`);
}

// =====================================================================
// INTEGRATIONS
// =====================================================================
V.integrations = async () => {
  header('Integrations', 'Your API keys, phone line and CRM. Keys are encrypted on your server and never shown again.');
  const [p, del] = await Promise.all([api('/api/providers'), api('/api/crm/deliveries')]); S.providers = p;
  const crm = S.settings.crm; const ex = p.telephony[0];
  const keyLabel = (k) => (k.source === 'server' ? pill('green', 'Set on server') : k.set ? pill('green', `Connected ${k.hint}`) : pill('', 'Not connected'));
  return `
  <div class="card"><div class="card-head"><div class="t"><h2>How a call flows</h2><p>Each step is a provider you pay directly, using your own key.</p></div></div>
    <div class="flow"><div><span class="k">1 · Phone</span><b>Exotel</b><small>Carries the call audio</small></div><div><span class="k">2 · Hearing</span><b>Speech to text</b><small>Sarvam, Deepgram, OpenAI</small></div>
    <div><span class="k">3 · Thinking</span><b>AI model</b><small>Gemini, OpenAI</small></div><div><span class="k">4 · Speaking</span><b>Voice</b><small>ElevenLabs, Sarvam, OpenAI</small></div><div><span class="k">5 · After</span><b>Your CRM</b><small>Summary and lead posted</small></div></div>
    <p class="muted small" style="margin:0">Realtime agents (Gemini Live, OpenAI Realtime) do steps 2 to 4 in one model.</p></div>

  <h3 class="section-title">AI and voice providers</h3>
  <section class="grid cols-3">${p.providers.map((x) => `<div class="card prov">
    <div class="card-head"><span class="logo" style="background:${PROV_COLORS[x.id]}${x.id === 'deepgram' ? ';color:#111' : ''}">${esc(initials(x.name))}</span><div class="t"><h2>${esc(x.name)}</h2><p>${esc(x.kinds.map((k) => ({ realtime: 'Realtime', llm: 'AI model', stt: 'Speech to text', tts: 'Voice' })[k]).join(' · '))}</p></div></div>
    <div>${keyLabel(x.key)}</div>
    ${x.key.source === 'server' ? '<p class="muted small" style="margin:0">Set as an environment variable on the server.</p>' : `<div class="key-row"><input class="input" type="password" autocomplete="off" id="key-${x.id}" placeholder="${x.key.set ? 'Paste a new key to replace' : 'Paste API key'}"><button class="btn dark" data-act="save-key" data-id="${x.id}">Save</button></div>`}
    <div class="row">${x.key.set ? `<button class="btn secondary sm" data-act="test-key" data-id="${x.id}">Test</button>${x.key.source === 'dashboard' ? `<button class="btn ghost sm" data-act="del-key" data-id="${x.id}">Remove</button>` : ''}` : ''}<span class="spacer"></span><div class="links"><a href="${esc(x.keyUrl)}" target="_blank" rel="noopener">Get key</a><a href="${esc(x.billingUrl)}" target="_blank" rel="noopener">Billing</a></div></div>
    <p class="muted small" style="margin:0">${esc(x.billing)}</p></div>`).join('')}</section>

  <h3 class="section-title">Phone line</h3>
  <div class="card"><div class="card-head"><span class="logo" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#fff;font-weight:700;background:${PROV_COLORS.exotel}">EX</span><div class="t"><h2>Exotel</h2><p>Indian numbers for outbound calls, campaigns and inbound calls.</p></div>${ex.configured ? pill('green', 'Connected') : pill('', 'Not connected')}</div>
    <div class="fields three">${ex.fields.map((f) => `<label class="field"><span>${esc(f.label)}</span>${f.source === 'server' ? `<input class="input" disabled value="Set on server">` : `<input class="input" data-exo="${f.name}" ${f.secret ? 'type="password" autocomplete="off"' : ''} value="${esc(f.value || '')}" placeholder="${f.set && f.secret ? esc(f.hint) : ''}">`}</label>`).join('')}</div>
    <div class="row"><button class="btn dark" data-act="save-exotel">Save Exotel details</button>${ex.configured ? '<button class="btn secondary" data-act="test-key" data-id="exotel">Test</button>' : ''}<span class="spacer"></span><div class="links"><a href="${esc(ex.billingUrl)}" target="_blank" rel="noopener">Exotel dashboard</a></div></div>
    <details><summary>Connect the Voicebot applet</summary><ol class="muted" style="margin:10px 0 0;padding-left:18px;line-height:1.8">
      <li>In Exotel App Bazaar, create a flow with a <b>Voicebot</b> applet followed by a <b>Hangup</b> applet.</li>
      <li>In the Voicebot applet choose the dynamic URL option and paste: ${ex.streamUrlEndpoint ? `<code class="mono">${esc(ex.streamUrlEndpoint)}</code>` : '<b>the server address is not set yet (PUBLIC_URL)</b>'}</li>
      <li>Copy the flow ID into the field above, and assign the flow to your ExoPhone for inbound calls.</li></ol></details>
    <p class="muted small" style="margin:0">${esc(ex.billing)}</p></div>

  <h3 class="section-title">Your CRM</h3>
  <div class="split">
    <div class="card"><div class="card-head"><div class="t"><h2>CRM webhook</h2><p>After each call, StarFish Voice posts the lead, AI summary and transcript to your CRM.</p></div>${crm.enabled && crm.url ? pill('green', 'On') : pill('', 'Off')}</div>
      <div class="opt"><div class="t"><b>Send calls to my CRM</b><small>Only phone calls; browser tests are sent when you press Send to CRM.</small></div><button type="button" class="switch" id="crm-enabled" role="switch" aria-checked="${!!crm.enabled}"></button></div>
      <label class="field"><span>Webhook URL</span><input class="input" id="crm-url" value="${esc(crm.url)}" placeholder="https://your-crm.example.com/api/leads/webhook"></label>
      <div class="fields two"><label class="field"><span>Signing secret</span><input class="input" type="password" autocomplete="off" id="crm-secret" placeholder="${p.crmSecret.set ? esc(p.crmSecret.hint) : 'Optional, recommended'}"><small>Sent as X-StarFish-Signature: sha256=HMAC of the body.</small></label>
      <label class="field"><span>Skip calls shorter than</span><select class="input" id="crm-min">${opts([[0, 'Send every call'], [10, '10 seconds'], [15, '15 seconds'], [30, '30 seconds'], [60, '1 minute']], crm.minSeconds)}</select></label></div>
      <div class="opt"><div class="t"><b>AI lead summary</b><small>Name, city, interest, budget, outcome and score, read from the transcript.</small></div><button type="button" class="switch" id="crm-extract" role="switch" aria-checked="${!!crm.extractLead}"></button></div>
      <div class="opt"><div class="t"><b>Include transcript</b></div><button type="button" class="switch" id="crm-transcript" role="switch" aria-checked="${!!crm.includeTranscript}"></button></div>
      <div class="opt"><div class="t"><b>Also send unanswered calls</b><small>Busy, no answer and failed calls, as call.not_answered.</small></div><button type="button" class="switch" id="crm-failed" role="switch" aria-checked="${!!crm.sendFailed}"></button></div>
      <div class="row"><button class="btn dark" data-act="save-crm">Save</button><button class="btn secondary" data-act="test-crm"${crm.url ? '' : ' disabled'}>Send a test</button></div></div>
    <div class="card"><div class="card-head"><div class="t"><h2>What your CRM receives</h2><p>POST, JSON, retried 3 times</p></div></div>
      <pre class="code">${esc(JSON.stringify({ event: 'call.completed', call: { id: '…', direction: 'outbound', phone: '+9198…', duration_sec: 142, recording_url: 'https://…', cost: 6.4 }, agent: { name: 'Kavya' }, lead: { name: 'Ramesh', city: 'Coimbatore', interest: 'Laundry setup', budget: '8-10 lakh', outcome: 'booked', lead_score: 86, summary: '…' }, transcript: [{ role: 'agent', text: '…' }] }, null, 2))}</pre></div>
  </div>
  <div class="card flush"><div class="card-pad card-head"><div class="t"><h2>Recent deliveries</h2></div></div>
    ${del.length ? `<div class="table-wrap"><table><thead><tr><th>Event</th><th>Status</th><th class="num">Attempts</th><th>Response</th><th class="num">When</th></tr></thead><tbody>${del.slice(0, 15).map((d) => `<tr${d.call_id ? ` class="click" data-call="${d.call_id}"` : ''}><td class="mono">${esc(d.event)}</td><td>${crmPill(d.status)}</td><td class="num">${d.attempts}</td><td class="muted small">${esc(d.error || (d.http_status ? `HTTP ${d.http_status}` : ''))}</td><td class="num muted">${when(d.created_at)}</td></tr>`).join('')}</tbody></table></div>` : empty('integrations', 'Nothing sent yet', 'Save your webhook and press Send a test.')}</div>`;
};

// =====================================================================
// USAGE & BILLING
// =====================================================================
let usageMonth = new Date().toISOString().slice(0, 7);
V.usage = async () => {
  header('Usage & billing', 'Estimated from what every call used and the rates you enter.', `<input class="input" type="month" id="usage-month" value="${usageMonth}" style="width:170px">`);
  const [u, p] = await Promise.all([api(`/api/usage?month=${usageMonth}`), api('/api/providers')]);
  const rates = S.settings.rates || {};
  const agents = Object.entries(u.byAgent).sort((a, b) => b[1].amount - a[1].amount);
  return `<section class="grid cols-3">${stat('Estimated cost', money(u.total), u.missingRates.length ? `${u.missingRates.length} rate${u.missingRates.length > 1 ? 's' : ''} missing` : 'all rates set')}${stat('Calls', u.calls.toLocaleString('en-IN'), u.month)}${stat('Talk time', mins(u.minutes), u.calls ? `avg ${dur((u.minutes * 60) / u.calls)}` : '')}</section>
  ${u.missingRates.length ? notice('warn', 'Some usage has no rate:', `${u.missingRates.join(', ')}. Enter them below to complete the estimate.`) : ''}
  <div class="split">
    <div class="card flush"><div class="card-pad card-head"><div class="t"><h2>By provider</h2><p>What you will see on each provider's bill</p></div></div>
      ${u.lines.length ? `<div class="table-wrap"><table><thead><tr><th>Item</th><th class="num">Used</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${u.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="num">${l.qty.toFixed(l.qty < 1 ? 3 : 1)} ${esc(l.unit)}</td><td class="num muted">${l.rate ? money(l.rate) : '·'}</td><td class="num">${money(l.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('usage', 'No usage this month', 'Usage appears after the first calls.')}</div>
    <div class="card flush"><div class="card-pad card-head"><div class="t"><h2>By agent</h2></div></div>
      ${agents.length ? `<div class="table-wrap"><table><tbody>${agents.map(([n, a]) => `<tr><td><div class="who"><b>${esc(n)}</b><small>${a.calls} calls · ${mins(a.minutes)}</small></div></td><td class="num">${money(a.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted card-pad" style="margin:0">No calls this month.</p>'}</div>
  </div>
  <div class="split">
    <div class="card"><div class="card-head"><div class="t"><h2>Your rates</h2><p>Copy them from each provider's pricing page, in ${esc(cur())}. Leave empty for providers you do not use.</p></div><button class="btn dark" data-act="save-rates">Save rates</button></div>
      <div class="fields two">${S.catalog.rateKeys.map(([k, l, unit]) => `<label class="field"><span>${esc(l)} <span class="muted">${esc(unit)}</span></span><input class="input" type="number" step="any" min="0" data-rate="${k}" value="${rates[k] ?? ''}" placeholder="0"></label>`).join('')}</div></div>
    <div class="card"><div class="card-head"><div class="t"><h2>How billing works</h2><p>There is no StarFish Voice bill. Each provider charges your own account automatically.</p></div></div>
      <ol class="steps">${[...p.providers.map((x) => [x.name, x.billing, x.billingUrl, x.key.set]), ['Exotel', p.telephony[0].billing, p.telephony[0].billingUrl, p.telephony[0].configured]].map(([n, b, url, on]) => `<li class="${on ? 'done' : ''}"><span class="n">${on ? icon('check') : '·'}</span><div class="t"><b>${esc(n)}</b><small>${esc(b)}</small></div><a class="btn ghost sm" href="${esc(url)}" target="_blank" rel="noopener">Billing</a></li>`).join('')}</ol></div>
  </div>`;
};

// =====================================================================
// SETTINGS
// =====================================================================
V.settings = async () => {
  header('Settings', 'Workspace details used across StarFish Voice.');
  const [agents, st] = await Promise.all([api('/api/agents'), api('/api/status')]);
  const w = S.settings.workspace;
  return `<div class="card" style="max-width:760px"><div class="card-head"><div class="t"><h2>Workspace</h2></div></div>
    <div class="fields two"><label class="field"><span>Business name</span><input class="input" id="ws-company" value="${esc(w.company)}"></label>
    <label class="field"><span>Currency symbol</span><input class="input" id="ws-currency" value="${esc(w.currency)}" maxlength="5"></label></div>
    <div class="fields two"><label class="field"><span>Time zone (campaign hours)</span><input class="input" id="ws-tz" value="${esc(w.timezone)}" list="dl-tz"><datalist id="dl-tz"><option value="Asia/Kolkata"><option value="Asia/Dubai"><option value="Asia/Singapore"><option value="Europe/London"></datalist></label>
    <label class="field"><span>Agent for inbound calls</span><select class="input" id="ws-inbound">${opts([['', 'Newest agent'], ...agents.map((a) => [a.id, a.name])], w.inboundAgentId)}</select></label></div>
    <div class="row"><button class="btn dark" data-act="save-ws">Save</button></div></div>
  <div class="card" style="max-width:760px"><div class="card-head"><div class="t"><h2>Server</h2></div></div>
    <dl class="kv"><dt>Address</dt><dd>${esc(st.publicUrl || 'Not set (PUBLIC_URL)')}</dd><dt>Mode</dt><dd>${st.mode === 'mock' ? 'Demo (no AI)' : 'Live'}</dd><dt>Calls now</dt><dd>${st.activeCalls}</dd></dl>
    ${S.me?.passwordRequired ? '<div class="row"><button class="btn secondary" data-act="logout">Sign out</button></div>' : ''}</div>`;
};

// =====================================================================
// ROUTER
// =====================================================================
function setCount(id, n) { const el = $(`[data-count="${id}"]`); if (el) el.textContent = n || ''; }
let seq = 0;
async function render() {
  const [id, a, b] = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
  const view = V[id] ? id : 'overview';
  $$('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.id === (view === 'agent' ? 'agents' : view)));
  $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show');
  if (S.call && view !== 'agent') { S.call.hangup(); }
  const my = ++seq; const main = $('#view');
  if (main.dataset.view !== `${view}/${a || ''}`) main.innerHTML = loading();
  try {
    const html = await V[view](a, b);
    if (my !== seq) return;
    main.innerHTML = html; main.dataset.view = `${view}/${a || ''}`;
  } catch (e) {
    if (my !== seq || e.status === 401) return;
    main.dataset.view = '';
    main.innerHTML = e.code === 'no-server' || e.code === 'offline' ? noServer() : `<div class="card">${notice('err', 'Could not load this page.', e.message)}</div>`;
  }
}
const noServer = () => `<div class="card" style="max-width:760px">${empty('integrations', 'Connect your StarFish Voice server', 'This dashboard is online, but the voice server it talks to is not reachable yet.')}
  <ol class="steps">${[['Deploy the server', 'Run the StarFish Voice server on Railway, Render or any VPS (Docker image included).'], ['Point the dashboard to it', 'Set the server address in vercel.json (rewrites for /api and /recordings), then redeploy.'], ['Add your keys', 'Open Integrations and paste your provider keys.']].map(([t, s], i) => `<li><span class="n">${i + 1}</span><div class="t"><b>${t}</b><small>${s}</small></div></li>`).join('')}</ol></div>`;

window.addEventListener('hashchange', render);

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const callEl = e.target.closest('[data-call]'); if (callEl && !e.target.closest('[data-act]')) { openCall(callEl.dataset.call); return; }
  const tab = e.target.closest('[data-tab]'); if (tab) { edTab = tab.dataset.tab; rerenderEditor(); return; }
  const segBtn = e.target.closest('[data-seg] button'); if (segBtn && ED) {
    const k = segBtn.closest('[data-seg]').dataset.seg; ED[k] = segBtn.dataset.v; edDirty = true;
    if (k === 'realtime_provider') { ED.voice = (S.catalog.voices[`realtime:${ED.realtime_provider}`] || [[]])[0][0]; ED.realtime_model = ''; }
    rerenderEditor(); return;
  }
  const filt = e.target.closest('[data-filter] button'); if (filt) { CF.status = filt.dataset.v; CF.offset = 0; render(); return; }
  const sw = e.target.closest('.switch'); if (sw) { const on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', on); if (sw.dataset.sw && ED) { ED[sw.dataset.sw] = on ? 1 : 0; edDirty = true; } }
  const chip = e.target.closest('[data-var]'); if (chip) { const ta = $('#ed-prompt'); const v = `{{${chip.dataset.var}}}`; const p = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p) + v + ta.value.slice(p); ta.focus(); ta.selectionStart = ta.selectionEnd = p + v.length; ED.system_prompt = ta.value; edDirty = true; }
  const kbBox = e.target.closest('[data-kb]'); if (kbBox && ED) { const id = kbBox.dataset.kb; ED.kb_ids = kbBox.checked ? [...new Set([...ED.kb_ids, id])] : ED.kb_ids.filter((x) => x !== id); kbBox.closest('.check').classList.toggle('on', kbBox.checked); edDirty = true; }
  const dayBox = e.target.closest('#cp-days input'); if (dayBox) dayBox.closest('.check').classList.toggle('on', dayBox.checked);

  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'close-drawer': closeDrawer(); break;
    case 'templates': {
      const t = await api('/api/templates');
      openDrawer(`${drawerHead('Templates', 'Start from a saved script, then change anything.')}${t.length ? t.map((x, i) => `<div class="card"><div class="card-head"><div class="t"><h2>${esc(x.title)}</h2><p>${esc(x.first_message.slice(0, 120))}</p></div><button class="btn primary sm" data-act="use-template" data-i="${i}">Use</button></div></div>`).join('') : '<p class="muted">No templates on the server.</p>'}`);
      S.templates = t; break;
    }
    case 'use-template': { const t = S.templates[+b.dataset.i]; S.template = { name: t.title, first_message: t.first_message, system_prompt: t.system_prompt, engine: 'pipeline', stt_provider: 'sarvam', llm_provider: 'gemini', tts_provider: 'sarvam', tts_model: 'bulbul:v3', tts_voice: 'kavya' }; closeDrawer(); location.hash = '#agent/new'; break; }
    case 'save-agent': await saveAgent(b); break;
    case 'dup-agent': await busy(b, async () => { await api(`/api/agents/${id}/duplicate`, { method: 'POST' }); toast('Agent duplicated'); render(); }); break;
    case 'del-agent': if (armed(b, 'Delete?')) await busy(b, async () => { await api(`/api/agents/${id}`, { method: 'DELETE' }); toast('Agent deleted'); render(); }); break;
    case 'preview-voice': await busy(b, async () => {
      const res = await api('/api/voice-preview', { method: 'POST', raw: true, body: { provider: ED.tts_provider, model: ED.tts_model, voice: ED.tts_voice === '__custom' ? '' : ED.tts_voice, language: ED.language, speed: ED.speed, text: ED.first_message || undefined } });
      const url = URL.createObjectURL(await res.blob()); const a = new Audio(url); a.play(); a.onended = () => URL.revokeObjectURL(url);
    }); break;
    case 'talk': {
      if (S.call) return;
      if (edDirty || !ED.id) { const saved = await saveAgent($('[data-act="save-agent"]')); if (!saved) return; }
      b.disabled = true; $('#tc-lines').innerHTML = ''; setTc('Connecting…');
      S.call = new BrowserCall(ED.id);
      try { await S.call.start(); $('#tc-hang').classList.remove('hidden'); }
      catch (err) { toast(err.message || 'Could not start the call', true); S.call?.cleanup(); S.call = null; b.disabled = false; setTc('Ready'); }
      break;
    }
    case 'hangup-test': S.call?.hangup(); break;
    case 'call-phone': await busy(b, async () => { if (edDirty) await saveAgent($('[data-act="save-agent"]')); const c = await api('/api/calls/outbound', { method: 'POST', body: { agentId: ED.id, to: $('#tc-number').value } }); toast(`Calling ${c.to_number}…`); }); break;
    case 'page': CF.offset = Math.max(0, CF.offset + Number(b.dataset.d)); render(); break;
    case 'end-live': await busy(b, async () => { await api(`/api/calls/${id}/hangup`, { method: 'POST' }); toast('Call ended'); openCall(id); }); break;
    case 'send-crm': await busy(b, async () => { const r = await api(`/api/calls/${id}/crm`, { method: 'POST' }); toast(r.status === 'delivered' ? 'Sent to your CRM' : r.status === 'failed' ? `CRM refused it: ${r.error || ''}` : 'Sending…', r.status === 'failed'); openCall(id); }); break;
    case 'summarise': await busy(b, async () => { const r = await api(`/api/calls/${id}/summary`, { method: 'POST' }); toast(r ? 'Summary updated' : 'Not enough conversation to summarise', !r); openCall(id); }); break;
    case 'new-campaign': newCampaign(); break;
    case 'create-campaign': await busy(b, async () => {
      const leads = leadsFrom($('#cp-leads').value);
      if (!leads.length) throw new Error('Add at least one lead with a phone number');
      const c = await api('/api/campaigns', { method: 'POST', body: {
        name: $('#cp-name').value, agent_id: $('#cp-agent').value, leads, call_from: $('#cp-from').value, call_to: $('#cp-to').value,
        concurrency: $('#cp-conc').value, max_attempts: $('#cp-att').value, retry_minutes: $('#cp-retry').value, days: $$('#cp-days input:checked').map((x) => +x.value),
      } });
      toast(`Campaign saved with ${c.stats.total} leads${c.skipped ? `, ${c.skipped} invalid numbers skipped` : ''}`);
      if (b.dataset.start === '1') { try { await api(`/api/campaigns/${c.id}/start`, { method: 'POST' }); toast('Campaign started'); } catch (err) { toast(err.message, true); } }
      closeDrawer(); render();
    }); break;
    case 'camp': await busy(b, async () => { await api(`/api/campaigns/${id}/${b.dataset.do}`, { method: 'POST' }); toast(b.dataset.do === 'start' ? 'Campaign started' : 'Campaign paused'); render(); }); break;
    case 'camp-leads': campaignLeads(id); break;
    case 'camp-del': if (armed(b, 'Delete?')) await busy(b, async () => { await api(`/api/campaigns/${id}`, { method: 'DELETE' }); toast('Campaign deleted'); render(); }); break;
    case 'kb-new': kbDrawer(); break;
    case 'kb-edit': kbDrawer(S.docs.find((d) => d.id === id)); break;
    case 'kb-save': await busy(b, async () => { const body = { title: $('#kb-title').value, content: $('#kb-content').value }; if (id) await api(`/api/kb/${id}`, { method: 'PUT', body }); else await api('/api/kb', { method: 'POST', body }); toast('Document saved'); closeDrawer(); render(); }); break;
    case 'kb-del': if (armed(b, 'Delete?')) await busy(b, async () => { await api(`/api/kb/${id}`, { method: 'DELETE' }); toast('Document deleted'); closeDrawer(); render(); }); break;
    case 'save-key': await busy(b, async () => { const v = $(`#key-${id}`).value.trim(); if (!v) throw new Error('Paste the key first'); await api(`/api/secrets/${id}`, { method: 'PUT', body: { value: v } }); toast(`${provName(id)} key saved`); render(); }); break;
    case 'del-key': if (armed(b, 'Remove?')) await busy(b, async () => { await api(`/api/secrets/${id}`, { method: 'DELETE' }); toast('Key removed'); render(); }); break;
    case 'test-key': await busy(b, async () => { await api(`/api/providers/${id}/test`, { method: 'POST' }); toast(`${provName(id)} works`); }); break;
    case 'save-exotel': await busy(b, async () => { for (const inp of $$('[data-exo]')) { if (inp.value.trim() || !inp.type.includes('password')) await api(`/api/secrets/${inp.dataset.exo}`, { method: 'PUT', body: { value: inp.value } }); } toast('Exotel details saved'); render(); }); break;
    case 'save-crm': await busy(b, async () => {
      const body = { enabled: $('#crm-enabled').getAttribute('aria-checked') === 'true', url: $('#crm-url').value.trim(), minSeconds: +$('#crm-min').value,
        extractLead: $('#crm-extract').getAttribute('aria-checked') === 'true', includeTranscript: $('#crm-transcript').getAttribute('aria-checked') === 'true', sendFailed: $('#crm-failed').getAttribute('aria-checked') === 'true' };
      const sec = $('#crm-secret').value.trim(); if (sec) body.secret = sec;
      S.settings.crm = await api('/api/crm', { method: 'PUT', body }); toast('CRM settings saved'); render();
    }); break;
    case 'test-crm': await busy(b, async () => { const r = await api('/api/crm/test', { method: 'POST' }); toast(r.status === 'delivered' ? 'Test delivered to your CRM' : `Your CRM answered ${r.http || 'nothing'}: ${String(r.error || '').slice(0, 120)}`, r.status !== 'delivered'); render(); }); break;
    case 'save-rates': await busy(b, async () => { const body = {}; for (const i of $$('[data-rate]')) body[i.dataset.rate] = i.value; S.settings.rates = await api('/api/settings/rates', { method: 'PUT', body }); toast('Rates saved'); render(); }); break;
    case 'save-ws': await busy(b, async () => { S.settings.workspace = await api('/api/settings/workspace', { method: 'PUT', body: { company: $('#ws-company').value, currency: $('#ws-currency').value, timezone: $('#ws-tz').value, inboundAgentId: $('#ws-inbound').value } }); $('#account-name').textContent = S.settings.workspace.company; toast('Settings saved'); }); break;
    case 'logout': await api('/api/logout', { method: 'POST' }); location.reload(); break;
    default: break;
  }
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset?.k;
  if (k && ED) { ED[k] = e.target.type === 'range' || e.target.type === 'number' ? Number(e.target.value) : e.target.value; edDirty = true; if (e.target.type === 'range') { const lab = e.target.closest('.field')?.querySelector('span'); if (lab) lab.textContent = lab.textContent.replace(/\([^)]*\)/, `(${k === 'speed' ? `${Number(e.target.value).toFixed(2)}×` : Number(e.target.value).toFixed(1)})`); } }
  if (e.target.id === 'cp-leads') $('#cp-count').textContent = `${leadsFrom(e.target.value).length} leads`;
  if (e.target.id === 'cf-q') searchCalls(e.target.value);
});
const searchCalls = debounce((v) => { CF.q = v.trim(); CF.offset = 0; render().then(() => { const i = $('#cf-q'); if (i) { i.focus(); i.selectionStart = i.value.length; } }); }, 350);
document.addEventListener('change', async (e) => {
  if (e.target.dataset?.re !== undefined && ED) {
    const k = e.target.dataset.k; ED[k] = e.target.value; edDirty = true;
    if (k === 'tts_provider') { ED.tts_model = S.catalog.models.tts[ED.tts_provider][0]; ED.tts_voice = (voiceList('tts', ED.tts_provider, ED.tts_model)[0] || [''])[0]; }
    if (k === 'tts_model') ED.tts_voice = (voiceList('tts', ED.tts_provider, ED.tts_model)[0] || [''])[0];
    if (k === 'stt_provider') ED.stt_model = ''; if (k === 'llm_provider') ED.llm_model = '';
    rerenderEditor();
  }
  if (e.target.id === 'cf-agent') { CF.agentId = e.target.value; CF.offset = 0; render(); }
  if (e.target.id === 'usage-month') { usageMonth = e.target.value || usageMonth; render(); }
  if (e.target.id === 'cp-file' && e.target.files[0]) { const t = await e.target.files[0].text(); $('#cp-leads').value = t; $('#cp-count').textContent = `${leadsFrom(t).length} leads`; }
  if (e.target.id === 'kb-file' && e.target.files[0]) { const f = e.target.files[0]; $('#kb-content').value = await f.text(); if (!$('#kb-title').value) $('#kb-title').value = f.name.replace(/\.[^.]+$/, ''); }
});
document.addEventListener('keydown', (e) => { const r = e.target.closest?.('tr[data-call]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCall(r.dataset.call); } });
window.addEventListener('beforeunload', (e) => { if (edDirty && location.hash.startsWith('#agent/')) { e.preventDefault(); e.returnValue = ''; } });
$('#menu-btn').addEventListener('click', () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); });
$('#scrim').addEventListener('click', () => { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); });

// ---------- sign in & boot ----------
function showGate() { $('#gate').classList.remove('hidden'); $('#login-password').focus(); }
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('/api/login', { method: 'POST', body: { password: $('#login-password').value } }); $('#gate').classList.add('hidden'); boot(); }
  catch (err) { $('#login-error').textContent = err.message; }
});

async function boot() {
  try {
    S.me = await api('/api/me');
    if (!S.me.loggedIn) { showGate(); return; }
    [S.catalog, S.settings, S.status] = await Promise.all([api('/api/catalog'), api('/api/settings'), api('/api/status')]);
    $('#account-name').textContent = S.settings.workspace.company || 'StarFish India';
    api('/api/agents').then((a) => setCount('agents', a.length)).catch(() => {});
    api('/api/campaigns').then((c) => setCount('campaigns', c.filter((x) => x.status === 'running').length || '')).catch(() => {});
    render();
    setInterval(() => { if (!document.hidden && $('#view').dataset.view === 'overview/') render(); }, 30000);
  } catch (e) {
    header('StarFish Voice');
    $('#view').innerHTML = e.code === 'no-server' || e.code === 'offline' ? noServer() : `<div class="card">${notice('err', 'Could not start.', e.message)}</div>`;
  }
}
boot();
