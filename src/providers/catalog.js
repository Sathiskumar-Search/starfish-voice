// What each provider offers. Model names are suggestions: any model string the provider accepts works.
export const PROVIDERS = {
  gemini: {
    name: 'Google Gemini', kinds: ['realtime', 'llm'], env: 'GEMINI_API_KEY',
    keyUrl: 'https://aistudio.google.com/api-keys', billingUrl: 'https://aistudio.google.com/usage',
    billing: 'Google bills your Cloud billing account monthly for tokens used. Turn on billing in AI Studio to remove free-tier limits.',
  },
  openai: {
    name: 'OpenAI', kinds: ['realtime', 'llm', 'stt', 'tts'], env: 'OPENAI_API_KEY',
    keyUrl: 'https://platform.openai.com/api-keys', billingUrl: 'https://platform.openai.com/settings/organization/billing',
    billing: 'Prepaid credits. Turn on auto recharge so calls never stop when credits run out.',
  },
  elevenlabs: {
    name: 'ElevenLabs', kinds: ['tts'], env: 'ELEVENLABS_API_KEY',
    keyUrl: 'https://elevenlabs.io/app/settings/api-keys', billingUrl: 'https://elevenlabs.io/app/subscription',
    billing: 'Monthly plan with a character quota; enable usage-based billing so extra characters are charged instead of blocked.',
  },
  sarvam: {
    name: 'Sarvam AI', kinds: ['stt', 'tts'], env: 'SARVAM_API_KEY',
    keyUrl: 'https://dashboard.sarvam.ai', billingUrl: 'https://dashboard.sarvam.ai',
    billing: 'Prepaid credits in rupees. Best for Tamil, Hindi and other Indian languages.',
  },
  deepgram: {
    name: 'Deepgram', kinds: ['stt'], env: 'DEEPGRAM_API_KEY',
    keyUrl: 'https://console.deepgram.com', billingUrl: 'https://console.deepgram.com',
    billing: 'Pay as you go per audio minute, with free starting credit. Add a card to keep going after it.',
  },
};

export const TELEPHONY = {
  exotel: {
    name: 'Exotel', fields: [
      ['exotel_sid', 'Account SID', 'EXOTEL_SID', false],
      ['exotel_api_key', 'API key', 'EXOTEL_API_KEY', true],
      ['exotel_api_token', 'API token', 'EXOTEL_API_TOKEN', true],
      ['exotel_caller_id', 'ExoPhone (caller ID)', 'EXOTEL_CALLER_ID', false],
      ['exotel_flow_id', 'Voicebot flow ID', 'EXOTEL_FLOW_ID', false],
      ['exotel_api_host', 'API host (api.exotel.com or api.in.exotel.com)', 'EXOTEL_API_HOST', false],
    ],
    billingUrl: 'https://my.exotel.com',
    billing: 'Prepaid account. Calls are charged per minute (or pulse) from your Exotel balance.',
  },
};

export const MODELS = {
  realtime: {
    gemini: ['gemini-3.1-flash-live-preview', 'gemini-2.5-flash-native-audio-preview-12-2025'],
    openai: ['gpt-realtime-mini', 'gpt-realtime-1.5', 'gpt-realtime-2'],
  },
  llm: {
    gemini: ['gemini-3.7-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    openai: ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4.1', 'gpt-5.4-nano'],
  },
  stt: {
    deepgram: ['nova-3', 'nova-2'],
    sarvam: ['saarika:v2.5'],
    openai: ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe'],
  },
  tts: {
    elevenlabs: ['eleven_flash_v2_5', 'eleven_multilingual_v2', 'eleven_v3'],
    sarvam: ['bulbul:v2', 'bulbul:v3'],
    openai: ['gpt-4o-mini-tts'],
  },
};

// [id, label]
export const VOICES = {
  'realtime:gemini': ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Orus', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Achernar', 'Sulafat', 'Vindemiatrix', 'Achird'].map((v) => [v, v]),
  'realtime:openai': ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'].map((v) => [v, v[0].toUpperCase() + v.slice(1)]),
  'tts:elevenlabs': [
    ['gCr8TeSJgJaeaIoV4RWH', 'Meera · Tamil, conversational (female)'], ['Z0ocGS7BSRxFSMhV00nB', 'Madsri · Tamil, friendly (female)'],
    ['8J24wCDJGSNy9xjbiMla', 'Ramaa · Tamil, energetic (male)'], ['8FsOrsZSELg9otqX9nPu', 'Reva · Indian (female)'],
    ['L6H4G7Unr9ZUx0t4qtB9', 'Rani · Indian (female)'], ['SGbOfpm28edC83pZ9iGb', 'Ranbir · calm, Indian (male)'],
    ['gHu9GtaHOXcSqFTK06ux', 'Anjali · Hindi, soothing (female)'], ['IvLWq57RKibBrqZGpQrC', 'Leo · Hindi, energetic (male)'],
    ['EXAVITQu4vr4xnSDxMaL', 'Sarah · American (female)'], ['JBFqnCBsd6RMkjVDRZzb', 'George · British (male)'],
  ],
  'tts:sarvam:bulbul:v2': ['anushka', 'manisha', 'vidya', 'arya', 'abhilash', 'karun', 'hitesh'].map((v) => [v, v[0].toUpperCase() + v.slice(1)]),
  'tts:sarvam:bulbul:v3': ['kavya', 'priya', 'ritu', 'neha', 'pooja', 'simran', 'ishita', 'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali', 'shubh', 'aditya', 'rahul', 'rohan', 'amit', 'dev', 'varun', 'kabir', 'anand', 'mani', 'gokul', 'vijay'].map((v) => [v, v[0].toUpperCase() + v.slice(1)]),
  'tts:openai': ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'].map((v) => [v, v[0].toUpperCase() + v.slice(1)]),
};

export const LANGUAGES = {
  'ta-IN': 'Tamil', 'en-IN': 'English (India)', 'hi-IN': 'Hindi', 'te-IN': 'Telugu', 'kn-IN': 'Kannada',
  'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'bn-IN': 'Bengali', 'gu-IN': 'Gujarati', 'en-US': 'English (US)',
};

// Rate keys used for cost estimates. Values are entered by the user in their own currency.
export const RATE_KEYS = [
  ['realtime.gemini', 'Gemini Live', 'per minute'],
  ['realtime.openai', 'OpenAI Realtime', 'per minute'],
  ['stt.deepgram', 'Deepgram speech to text', 'per minute'],
  ['stt.sarvam', 'Sarvam speech to text', 'per minute'],
  ['stt.openai', 'OpenAI speech to text', 'per minute'],
  ['llm.gemini.in', 'Gemini model input', 'per 1M tokens'],
  ['llm.gemini.out', 'Gemini model output', 'per 1M tokens'],
  ['llm.openai.in', 'OpenAI model input', 'per 1M tokens'],
  ['llm.openai.out', 'OpenAI model output', 'per 1M tokens'],
  ['tts.elevenlabs', 'ElevenLabs voice', 'per 1K characters'],
  ['tts.sarvam', 'Sarvam voice', 'per 1K characters'],
  ['tts.openai', 'OpenAI voice', 'per 1K characters'],
  ['phone.exotel', 'Exotel phone line', 'per minute'],
];
