# Deployment guide

## Local development

```bash
# API
cd backend
python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env            # AUTH_DEV_BYPASS=true for local only
.venv/bin/uvicorn app.main:app --reload --port 8000

# Web
cd frontend
npm install
cp .env.example .env.local
npm run dev                     # http://localhost:3000
```

Without Supabase settings, `npm run dev` opens the app with the API's development principal (shown as "Dev sign-in bypass" in the top bar). A production build without Supabase settings sends every visitor to the sign-in page.

## Docker Compose

```bash
docker compose up --build                         # db, api, web
docker compose --profile automation up -d n8n     # optional
```

Ports bind to `127.0.0.1` only. The compose passwords are development defaults.

## Checks (same as CI)

```bash
cd backend && ruff check app tests && ruff format --check app tests && mypy app && pytest -q
cd frontend && npx next typegen && npm run typecheck && npm run lint && npm test && npm run build
```

## Protected preview on Vercel (demo mode)

A preview for the StarFish team to click through, with demo data and no real sign-in. Vercel Authentication must stay on for both projects, so only members of the Vercel team can open them.

1. **API project.** Vercel: Add New, Project, import `starfish-voice`, name `starfish-ai-os-api`, Root Directory `starfish-ai-os/backend` (framework is detected as FastAPI from `index.py`). Environment variables (Preview): `ENVIRONMENT=development`, `AUTH_DEV_BYPASS=true`. Deploy.
2. In the API project: Settings, Deployment Protection, Protection Bypass for Automation, create a secret. Copy it.
3. **Web project.** Import the same repository again, name `starfish-ai-os`, Root Directory `starfish-ai-os/frontend`. Environment variables (Preview): `API_BASE_URL=<API preview or branch URL>`, `API_PROTECTION_BYPASS=<secret from step 2>`, `DEMO_ALLOW_NO_AUTH=true`. Deploy.
4. Open the web project's preview URL while signed in to Vercel.

`DEMO_ALLOW_NO_AUTH` and `AUTH_DEV_BYPASS` must never be set on a deployment without Vercel Authentication, and never in production once Supabase is connected.

## Staging and production

Not deployed. Before any external deployment, get explicit approval from StarFish. Requirements:

1. `ENVIRONMENT=staging|production`, `AUTH_DEV_BYPASS=false` (the API refuses to start otherwise).
2. Supabase project configured; `CORS_ORIGINS` set to the exact web origin.
3. TLS terminated in front of both services; API behind the same site or a private network.
4. Secrets from the hosting platform's secret store, never baked into images. `NEXT_PUBLIC_*` values are build arguments (they are public by design).
5. Database migrations run as a separate release step (`alembic upgrade head`, Milestone 2).
6. One API replica until rate limiting moves to a shared store.
7. Backups: Supabase point-in-time recovery enabled.
8. Monitoring: JSON logs shipped to the log platform; error monitoring (e.g. Sentry) planned in Milestone 8.
