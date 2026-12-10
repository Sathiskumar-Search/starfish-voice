# Integration guide

Status: no external integration is connected yet. This page lists each planned integration, its interface and the configuration StarFish must provide. Nothing is simulated as connected.

| Integration | Purpose | Interface | Configuration needed | Milestone |
|---|---|---|---|---|
| Supabase Auth | Sign in, sessions | `@supabase/ssr` (web), JWT verify (API) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, optionally `SUPABASE_JWT_SECRET`; users' `app_metadata.roles` and `branch_ids` set by an admin | 1 (code ready, needs project) |
| PostgreSQL / Supabase DB | Records | SQLAlchemy | `DATABASE_URL` | 2 |
| Supabase Storage | Documents | Storage API, private buckets | service role key (server only) | 6 |
| Anthropic Claude | Agents | `LLMProvider` interface in `app/integrations/llm/` | `ANTHROPIC_API_KEY`, model ids per tier | 4 |
| OpenAI (optional) | Embeddings or fallback | same interface | `OPENAI_API_KEY` | 6 |
| n8n | Schedules, email, WhatsApp, ERP sync | Signed webhooks both ways | `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET` | 7 |
| Accounting system (e.g. Tally, Zoho Books) | Finance read model | n8n flow or connector; read only | Which system and export access | 8 |
| Email / WhatsApp | Notifications, drafts | via n8n | Provider accounts | 7 |

## Setting up Supabase Auth (Milestone 1)

1. Create a Supabase project. Copy the project URL and the publishable key.
2. Web: set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. API: set `SUPABASE_URL`. If the project uses the legacy JWT secret, also set `SUPABASE_JWT_SECRET`; otherwise the API uses the JWKS endpoint.
4. Create users in Supabase. For each, set `app_metadata` with the service role (dashboard or Admin API):
   ```json
   {"roles": ["branch_manager"], "branch_ids": ["<branch uuid>"]}
   ```
   Roles: `ceo, board, admin, branch_manager, department_manager, employee, auditor`.
5. Set `AUTH_DEV_BYPASS=false`.

## Webhook contract (Milestone 7)

Inbound: `POST /api/v1/webhooks/inbound/{source}` with headers `X-StarFish-Timestamp`, `X-StarFish-Signature: sha256=<HMAC(secret, timestamp + "." + body)>`, `Idempotency-Key`. Requests older than 5 minutes or replayed keys are rejected. Payloads are untrusted data and cannot trigger restricted actions directly; they can create tasks or approval requests only.

Outbound: the API signs deliveries the same way and records each attempt in `webhook_deliveries`.
