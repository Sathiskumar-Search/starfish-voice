// A stand-in voice engine for demos and automated tests: no API key, no network.
// It "speaks" short tones and replies after the caller has spoken for about a second.
export const MOCK_OUTPUT_RATE = 24000;

function tone(ms, freq, rate = MOCK_OUTPUT_RATE) {
  const n = Math.floor((rate * ms) / 1000);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 600, (n - i) / 600);
    out[i] = Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 6000 * env);
  }
  return out;
}

export async function createMockEngine({ agent, inputRate, events }) {
  let closed = false;
  let heardSamples = 0;
  let replies = 0;
  const say = (text, ms = 600) => {
    // Deliver in 100 ms pieces, as a real engine streams.
    const t = tone(ms, 440 + 80 * (replies % 4));
    for (let i = 0; i < t.length; i += 2400) events.onAudio?.(t.subarray(i, i + 2400), MOCK_OUTPUT_RATE);
    events.onTranscript?.('agent', text);
    events.onTurnComplete?.();
  };
  return {
    label: 'Demo engine (no AI)',
    usage: () => ({ engine: 'mock' }),
    outputRate: MOCK_OUTPUT_RATE,
    start() {
      setTimeout(() => !closed && say(agent.first_message?.trim() || `Hello, this is ${agent.name}.`), 20);
    },
    sendAudio(samples) {
      if (closed) return;
      let energy = 0;
      for (let i = 0; i < samples.length; i++) energy += Math.abs(samples[i]);
      if (samples.length && energy / samples.length < 200) return; // silence
      heardSamples += samples.length;
      if (heardSamples >= inputRate) {
        heardSamples = 0;
        replies += 1;
        events.onTranscript?.('caller', `(caller spoke, turn ${replies})`);
        say(`Demo reply number ${replies}. Add a provider key for real conversations.`);
        if (replies >= 3 && agent.allow_end_call) setTimeout(() => !closed && events.onEndCall?.('mock: three turns done'), 50);
      }
    },
    close() {
      if (closed) return;
      closed = true;
      events.onClose?.('closed');
    },
  };
}
