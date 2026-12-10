# Environment variables

## API (`backend/.env`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `ENVIRONMENT` | yes | `development` | `development`, `test`, `staging`, `production` |
| `LOG_LEVEL` | no | `INFO` | |
| `CORS_ORIGINS` | prod | `["http://localhost:3000"]` | JSON list. `*` refused outside development. |
| `DATABASE_URL` | M2 | | `postgresql+psycopg://...` |
| `SUPABASE_URL` | prod | | Used for issuer and JWKS. |
| `SUPABASE_JWT_SECRET` | optional | | Legacy HS256 secret. Secret. |
| `SUPABASE_JWT_AUDIENCE` | no | `authenticated` | |
| `AUTH_DEV_BYPASS` | no | `false` | Development only; startup refused elsewhere. |
| `AI_KILL_SWITCH` | no | `false` | `true` stops all AI execution. |
| `RATE_LIMIT_REQUESTS` | no | `120` | |
| `RATE_LIMIT_WINDOW_SECONDS` | no | `60` | |

Planned: `ANTHROPIC_API_KEY`, `LLM_MODEL_TRIAGE`, `LLM_MODEL_STANDARD`, `LLM_MODEL_PLANNING` (M4), `OPENAI_API_KEY` (optional, M6), `SUPABASE_SERVICE_ROLE_KEY` (M6, server only), `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET` (M7), `SENTRY_DSN` (M8).

## Web (`frontend/.env.local`)

| Variable | Required | Notes |
|---|---|---|
| `API_BASE_URL` | yes | Server-side only. Default `http://localhost:8000`. |
| `NEXT_PUBLIC_SUPABASE_URL` | prod | Public. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | prod | Public publishable (or legacy anon) key. Never the service role key. |
| `API_PROTECTION_BYPASS` | preview | Server-side only. Vercel automation bypass secret of the API project, sent as `x-vercel-protection-bypass`. Secret. |
| `DEMO_ALLOW_NO_AUTH` | preview | `true` lets a production build open without Supabase. Only behind Vercel Authentication. |

## Compose

`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` can be exported in the shell; they are passed as build arguments to the web image.
