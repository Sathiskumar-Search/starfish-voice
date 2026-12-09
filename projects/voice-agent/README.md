# Starfish hot-lead voice agent

When a lead's status in the Starfish CRM changes to **Hot**, the CRM calls the voice platform's API.
The agent (Meera) phones the lead within seconds and holds a ~2 minute qualification call in Tamil,
English or Hindi. It then books a free consultation with a Starfish expert. The result is pushed back to the CRM.

Files:
- `system_prompt.md`: persona, 2-minute call plan, language rules, Starfish knowledge, guardrails.
- `welcome_messages.md`: first message (static and `{{name}}` version), inactivity and timeout lines.
- `context_variables.md`: the per-lead context the CRM sends with every call.

Starfish facts come from starfishlaundrymachines.com (checked 9 Dec 2026): products, the service care plans,
the AMC, the Palladam (Tiruppur) office, working hours and contacts.

## Flow
```
CRM: lead.status -> "Hot"
   -> (only Mon-Sat 9:30-18:30 IST; otherwise queue for next 9:30)
   -> POST voice-platform /calls  {to: lead.phone, variables: lead context}
   -> agent calls, ~2 min, books consultation
   -> post-call webhook -> CRM: outcome, language, business type, town, timeline, budget, slot, notes
   -> CRM: notify sales team; set follow-up task at the booked slot
```

## Platform option A: Fish Audio Agents (what the user asked for)
Docs: docs.fish.audio/agents. Create/publish the agent in the Fish console (Agents > Builder) or via
`/v1/agent/*` REST with a Fish API key.

Settings:
- Voice: Fish voice library, model `s3-pro`; speaking language `ta` (Tamil) by default.
- First message: `welcome_messages.md` (dynamic version, `{{name}}`).
- System prompt: `system_prompt.md`.
- Dynamic variables: see `context_variables.md`.
- Post-call analysis + webhook (`call.analyzed`) to the CRM; `phone_call.dial_finished` for busy/no answer.
- Allow `overrides.language` so the CRM can start a call in English (`en`) or Hindi (`hi`) when it knows the
  lead's preference.

CRM trigger:
```
POST https://api.fish.audio/v1/agent/phone-calls
Authorization: Bearer <FISH_API_KEY>
Idempotency-Key: lead-<lead_id>-hot-1
{
  "agent_id": "<agent id>",
  "phone_number_id": "<imported Indian SIP number id>",
  "to_number": "+91XXXXXXXXXX",
  "dynamic_variables": { "name": "...", "city": "...", "interest": "...", "source": "...", "notes": "..." },
  "overrides": { "language": "ta" },
  "metadata": { "lead_id": "..." }
}
```

Limits found in the docs (9 Dec 2026):
1. **India calling needs your own SIP trunk.** Numbers bought inside Fish are US/Canada only and can call only
   US, CA, JP, UK, IT, AU and MX. To call Indian mobiles, import an Indian number from your own SIP provider
   (Exotel, Plivo, Tata Tele, etc.), set up outbound termination, and use it as `phone_number_id`.
2. **Billing is separate from TTS credits.** Agents bill $0.035/min (until 31 Dec 2026, then $0.07) from a
   one-time $5 trial balance, then API credit. The 8,000 text-to-speech package credits are not used.
   $5 is about 140 minutes, roughly 70 two-minute calls on an imported SIP number, which has no phone surcharge.
3. **One language per call.** Each session speaks the language set on the agent or in `overrides.language`.
   The agent cannot switch mid-call the way a multi-language setup can, so the CRM should store each lead's
   preferred language and pass it. Default to Tamil.

## Platform option B: Vomyra AI (already connected, Indian calling built in)
- Calls Indian numbers through Exotel (Vomyra live number, or its demo number for tests).
- Speech recognition: Sarvam `auto` (Tamil, English and Hindi, code-mixed) for mid-call language switching.
- Voice: ElevenLabs "Meera, Conversational Tamil" (multilingual flash model), or Sarvam voices.
- LLM: Gemini 3.7 Flash.
- `maximum_duration` 150 s, `silence_timeout` 12 s.
- CRM trigger: `POST https://api.vomyra.com/v1/calls`, with `x-api-key`, `assistant_id`, `customer_number`,
  `customer_name` and `additional_data` (lead context).
- Billing: Vomyra credits, not Fish.
