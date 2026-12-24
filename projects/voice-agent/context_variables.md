# Per-call context from the CRM

Send these with every call (Fish: `dynamic_variables`; Vomyra: `additional_data`). Empty values are fine.

| Variable | Example | Used for |
|---|---|---|
| name | Ramesh | greeting |
| city | Erode | "unga area-la..." |
| interest | laundromat / dry cleaning / commercial laundry / in-house hotel laundry | skip question (a) if known |
| source | Facebook ad, website form, IndiaMART | "you enquired through our Facebook ad" |
| enquiry_date | 8 Dec 2026 | context |
| preferred_language | ta / en / hi | start language (Fish: `overrides.language`) |
| notes | "asked for 2 machine laundromat" | personalise |
| lead_id | CRM-10234 | returned in webhook metadata |

Contextual prompt block (append to the system prompt, filled per call):

```
# THIS LEAD
Name: {{name}}
Town/area: {{city}}
Interested in: {{interest}}
Enquiry source: {{source}} on {{enquiry_date}}
Preferred language: {{preferred_language}}
Sales notes: {{notes}}
Use these details naturally. Do not ask again for anything already known; confirm it instead
("You're planning a laundromat in Erode, right sir?").
```
