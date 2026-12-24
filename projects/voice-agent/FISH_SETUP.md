# Build the Starfish agent in the Fish Audio console

No API key is needed for these steps. Everything is done in the Fish console (Agents > Builder).
Each step names the file in this folder to copy from.

## 1. Create the agent
1. Open fish.audio, then **Agents**, then **Create agent** (Builder).
2. Name: `Starfish Meera - Hot lead caller`.
3. **System prompt**: paste all of `system_prompt.md`.
4. **First message**: paste the dynamic welcome from `welcome_messages.md`, the one that starts with
   `வணக்கம் {{name}}!`.
5. **Voice**: choose a warm female Tamil voice from the Fish library, model `s3-pro`.
   Play a test line first and check that Tamil words sound natural.
6. **Speaking language**: `ta` (Tamil).
7. **Max call duration**: about 150 seconds, so the 2-minute plan has a short buffer.
8. **Dynamic variables**: add `name`, `city`, `interest`, `source`, `enquiry_date`, `preferred_language`,
   `notes` and `lead_id` (see `context_variables.md`). Give each a safe default, for example
   `name` = `sir/madam`.

## 2. Test it in the browser first
Use the console's test or preview call. Run these 5 checks:
1. Reply in Tamil: it should keep to Tamil with common English terms.
2. Say "I'm busy": it should offer a callback time and end politely.
3. Ask "what is the price?": it must not give a price and should offer the expert consultation.
4. Ask "are you a robot?": it must say honestly that it is an AI assistant.
5. Reply in English: check whether it answers in English. Fish sets one speaking language per call,
   so if this fails, the CRM must pass the lead's language when it starts the call (step 5).

## 3. Phone number for Indian leads
Numbers bought inside Fish are US/Canada only and cannot call India.
1. Get an Indian number with SIP trunking and outbound calling from a provider (Exotel, Plivo,
   Tata Tele Business, Knowlarity, etc.).
2. In Fish: **Phone numbers**, then **Import (SIP)**. Enter the SIP termination details from the provider.
3. Assign the number to the Starfish agent.
4. Make one test call to your own mobile before any lead is called.

## 4. Publish and webhooks
1. **Publish** the agent. Calls only work on a published agent.
2. Add a webhook to your CRM for `call.analyzed` (summary, outcome and fields) and
   `phone_call.dial_finished` (busy, no answer, failed).
3. In post-call analysis, add the fields from the "INFORMATION TO CAPTURE" list in `system_prompt.md`.

## 5. Connect the CRM (Hot lead, then call)
When a lead's status changes to Hot (Mon to Sat, 9:30 to 18:30 IST), the CRM server sends this request.
The API key stays on the CRM server only. Never put it in the browser or in this repository.

```
POST https://api.fish.audio/v1/agent/phone-calls
Authorization: Bearer <FISH_API_KEY>
Idempotency-Key: lead-<lead_id>-hot-1
Content-Type: application/json

{
  "agent_id": "<agent id from the console>",
  "phone_number_id": "<imported Indian SIP number id>",
  "to_number": "+91XXXXXXXXXX",
  "dynamic_variables": {
    "name": "Ravi", "city": "Coimbatore", "interest": "laundromat",
    "source": "Website form", "enquiry_date": "9 Dec", "preferred_language": "Tamil",
    "notes": "", "lead_id": "L-1042"
  },
  "overrides": { "language": "ta" },
  "metadata": { "lead_id": "L-1042" }
}
```
Use `"language": "en"` or `"hi"` when the CRM knows the lead prefers English or Hindi.

## Costs
- Agent calls: $0.035 per minute until 31 Dec 2026, then $0.07. Paid from the $5 trial balance,
  then API credit. A 2-minute call costs about $0.07 now.
- The 8,000 text-to-speech credits are **not** used by agent calls.
- The Indian SIP provider bills its own call charges.
