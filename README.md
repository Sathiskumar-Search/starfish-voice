# StarFish Voice

AI voice agents for StarFish India. They call leads, answer inbound calls, and send every conversation to your CRM. The agents run on **your own API keys**, so each provider bills your account directly. There is no middleman per-minute fee.

## How a call flows

```
Phone line (Exotel)
   │  caller audio, live
   ▼
StarFish Voice server
   ├─ Realtime agent:  Gemini Live or OpenAI Realtime  (hears, thinks and speaks in one model)
   └─ Pipeline agent:  speech to text  →  AI model  →  voice
                       Sarvam/Deepgram/OpenAI   Gemini/OpenAI   ElevenLabs/Sarvam/OpenAI
   │  after the call
   ▼
AI lead summary  →  your CRM webhook (signed JSON, 3 retries)
```

- **Keys:** paste them once in **Integrations**. They are encrypted on the server (AES-256-GCM with `SECRET_KEY`) and never sent back to the browser. Environment variables work too and take priority.
- **Billing:** each provider charges your card or prepaid credits automatically. Turn on auto recharge in OpenAI, Sarvam and Exotel, and usage-based billing in ElevenLabs, so calls never stop. Enter each provider's rates in **Usage & billing** to see an estimated cost per call, per agent and per month.

## What is in the dashboard

| Section | What it does |
|---|---|
| Overview | Setup checklist, 30-day calls, answer rate, talk time, hot leads, cost, live calls, outcomes |
| Agents | Create agents, pick a realtime model or mix STT, model and voice, preview voices, talk to the agent in the browser, call your phone |
| Calls | Every call with recording, transcript, AI lead summary, cost breakdown, CRM delivery log |
| Campaigns | Upload a CSV lead list; calling days, hours, concurrency, attempts and retries |
| Knowledge base | Price lists and FAQs attached to agents |
| Integrations | Provider keys, Exotel, CRM webhook with test and delivery log |
| Usage & billing | Monthly cost by provider and agent, your rates, how each provider bills |
| Settings | Business name, time zone, currency, inbound agent |

## Deploy

The dashboard can live on Vercel, but the voice server must run somewhere that keeps phone audio streams open for minutes (WebSockets). Vercel functions cannot do that, so the server goes on Railway, Render or any VPS.

1. **Server (Railway or Render).** Deploy this repo with its `Dockerfile`. Use `railway.json` on Railway or `render.yaml` on Render. Attach a disk at `/data` and set `PUBLIC_URL`, `SECRET_KEY`, `SESSION_SECRET` and (recommended) `ADMIN_PASSWORD`. The server also serves the full dashboard at its own address.
2. **Dashboard on Vercel (optional).** In `vercel.json`, replace `your-starfish-server.example.com` with the server's host name and deploy. `/api` and `/recordings` are forwarded to the server; browser test calls connect to the server directly with a short-lived token.
3. **Exotel.** Create an App Bazaar flow with a Voicebot applet and then a Hangup applet. Set the Voicebot URL to `https://YOUR-SERVER/api/exotel/stream-url`, then paste the SID, API key, token, ExoPhone and flow ID in Integrations.
4. **CRM.** Paste your webhook URL and a signing secret, then press **Send a test**.

## Run on your computer

```
npm install
npm run demo     # demo mode: no keys, beeps instead of AI
npm start        # live mode: add keys in Integrations
npm test         # automated tests with fake providers
```

Open http://localhost:8080.

## CRM webhook

`POST` with `Content-Type: application/json`, headers `X-StarFish-Event` (`call.completed`, `call.not_answered`, `test`) and, when a secret is set, `X-StarFish-Signature: sha256=<HMAC-SHA256 of the raw body>`.

```json
{
  "event": "call.completed",
  "call": { "id": "…", "direction": "outbound", "phone": "+9198…", "duration_sec": 142, "recording_url": "https://…", "cost": 6.4 },
  "agent": { "id": "…", "name": "Kavya" },
  "lead": { "name": "Ramesh", "city": "Coimbatore", "interest": "Laundry setup", "budget": "8-10 lakh", "outcome": "booked", "lead_score": 86, "summary": "…" },
  "transcript": [{ "role": "agent", "text": "…", "at_ms": 0 }]
}
```

Reply with any 2xx status. Other answers are retried after 30 seconds and again after 2 minutes.

## Templates

`templates/kavya-starfish-sales.md` is the Tamil sales script that ran on Vomyra, saved before those agents were deleted. Use it from **Agents → Use a template**.
