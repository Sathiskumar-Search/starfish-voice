// Exotel Voicebot applet (bidirectional stream) handler.
// Protocol: JSON frames with events connected | start | media | dtmf | mark | stop;
// audio is base64 raw PCM16 mono at the applet's sample rate (8000, 16000 or 24000).
import { bufToInt16, int16ToBuf, ExotelChunker } from '../audio.js';
import { CallSession } from '../callSession.js';
import { exotelSettings } from '../exotelApi.js';
import { getSetting } from '../db.js';
import { createCall, getAgent, getCall, findCallByExotelSid, listAgents, updateCall, findRecentOutboundByNumber } from '../db.js';

function resolveCallAndAgent(start) {
  const custom = start.custom_parameters || {};
  let call = (custom.call_id && getCall(custom.call_id)) || (start.call_sid && findCallByExotelSid(start.call_sid)) || null;
  if (!call) {
    // Fallback for outbound calls whose stream reports a different leg SID: match the number we dialled.
    call = findRecentOutboundByNumber(start.from) || findRecentOutboundByNumber(start.to);
  }
  const agentId = custom.agent_id || call?.agent_id || getSetting('workspace', {}).inboundAgentId || exotelSettings().defaultAgentId || listAgents().at(-1)?.id;
  const agent = agentId ? getAgent(agentId) : null;
  if (!call) {
    call = createCall({
      agent_id: agent?.id ?? null, channel: 'exotel', direction: 'inbound',
      from_number: start.from || null, to_number: start.to || null, exotel_call_sid: start.call_sid || null,
    });
  } else if (start.call_sid && !call.exotel_call_sid) {
    call = updateCall(call.id, { exotel_call_sid: start.call_sid });
  }
  return { call, agent };
}

export function handleExotelSocket(ws) {
  let session = null;
  let streamSid = null;
  let chunker = null;

  const sendJson = (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(String(data)); } catch { return; }
    switch (msg.event) {
      case 'connected':
        break;
      case 'start': {
        const start = msg.start || {};
        streamSid = msg.stream_sid || start.stream_sid;
        const rate = Number(start.media_format?.sample_rate) || 8000;
        const { call, agent } = resolveCallAndAgent(start);
        if (!agent) {
          updateCall(call.id, { status: 'failed', error: 'No agent available for this call' });
          ws.close(1011, 'no agent');
          return;
        }
        chunker = new ExotelChunker(rate, (chunk) => sendJson({ event: 'media', stream_sid: streamSid, media: { payload: chunk.toString('base64') } }));
        session = new CallSession({
          call, agent, channel: 'exotel',
          transport: {
            inputRate: rate,
            outputRate: rate,
            sendAudio: (samples) => chunker.push(int16ToBuf(samples)),
            flush: () => chunker.flush(),
            clear: () => { chunker.clear(); sendJson({ event: 'clear', stream_sid: streamSid }); },
            // Closing the stream hands the call to the next applet in the flow (put a Hangup applet there).
            hangup: () => setTimeout(() => ws.close(1000, 'call ended'), 100),
          },
        });
        session.start().catch((err) => {
          console.error('[exotel] could not start engine:', err.message);
          ws.close(1011, 'engine failed');
        });
        break;
      }
      case 'media':
        if (session && msg.media?.payload) session.callerAudio(bufToInt16(Buffer.from(msg.media.payload, 'base64')));
        break;
      case 'dtmf':
        if (session && msg.dtmf?.digit) session.transcript('system', `Caller pressed ${msg.dtmf.digit}`);
        break;
      case 'stop':
        session?.end(msg.stop?.reason === 'callended' ? 'caller hung up' : 'stream stopped');
        break;
      default:
        break;
    }
  });
  ws.on('close', () => session?.end('stream closed'));
  ws.on('error', () => session?.end('stream error'));
}
