// Browser test calls: the dashboard streams mic audio (PCM16, 16 kHz) over a WebSocket
// and plays back agent audio (PCM16, 24 kHz). Text frames carry live transcript events.
import { bufToInt16, int16ToBuf } from '../audio.js';
import { CallSession } from '../callSession.js';
import { createCall, getAgent } from '../db.js';

export function handleBrowserSocket(ws, url) {
  const agent = getAgent(url.searchParams.get('agentId') || '');
  const send = (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  if (!agent) {
    send({ type: 'error', message: 'Agent not found' });
    ws.close(1008, 'agent not found');
    return;
  }
  const call = createCall({ agent_id: agent.id, channel: 'browser', direction: 'test' });
  const session = new CallSession({
    call, agent, channel: 'browser',
    transport: {
      inputRate: 16000,
      outputRate: 24000,
      sendAudio: (samples) => { if (ws.readyState === 1) ws.send(int16ToBuf(samples)); },
      clear: () => send({ type: 'clear' }),
      hangup: (reason) => { send({ type: 'ended', reason }); setTimeout(() => ws.close(1000, 'call ended'), 200); },
    },
    onEvent: send,
  });

  ws.on('message', (data, isBinary) => {
    if (isBinary) { session.callerAudio(bufToInt16(Buffer.from(data))); return; }
    try {
      const msg = JSON.parse(String(data));
      if (msg.type === 'hangup') session.hangup('caller hung up');
    } catch { /* ignore malformed */ }
  });
  ws.on('close', () => session.end('browser disconnected'));
  ws.on('error', () => session.end('browser socket error'));

  session.start().catch((err) => {
    send({ type: 'error', message: `Could not start the voice engine: ${err.message}` });
    ws.close(1011, 'engine failed');
  });
}
