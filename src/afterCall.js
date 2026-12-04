// Runs once when a call finishes: lead summary and CRM webhook first, then the campaign lead update.
import { getCall } from './db.js';
import { afterCallCrm } from './crm.js';
import { onCampaignCallFinished } from './campaigns.js';

const done = new Set();
export async function afterCall(callId) {
  if (!callId || done.has(callId)) return;
  done.add(callId);
  if (done.size > 5000) done.clear();
  try { await afterCallCrm(callId); } catch (e) { console.error(`[after-call] CRM for ${callId}:`, e.message); }
  try { onCampaignCallFinished(getCall(callId)); } catch (e) { console.error(`[after-call] campaign for ${callId}:`, e.message); }
}
