# StarFish AI OS

Enterprise AI operating system for StarFish India Pvt. Ltd.: a CEO Command Centre, an AI workforce organised like the company (AI CEO, branch and department managers, AI employees), and human approval for every action that commits money, stock, customers or safety.

> Status: **Milestone 1 (foundation)**. The Command Centre runs on clearly labelled demo data. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Stack

Next.js 16 + React 19 + Tailwind 4 (web) · FastAPI + Pydantic + SQLAlchemy (API) · PostgreSQL / Supabase (Auth, Storage, RLS, pgvector) · Anthropic Claude (agents) · n8n (automation) · Docker, GitHub Actions.

## Quick start

```bash
cd backend && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env && .venv/bin/uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend && npm install && cp .env.example .env.local && npm run dev
```

Open http://localhost:3000. Or run everything with `docker compose up --build`.

## Documentation

| Doc | |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | System design, folder structure, request flow |
| [Database schema](docs/DATABASE_SCHEMA.md) | Entities, relationships, RLS |
| [API](docs/API_DOCUMENTATION.md) | Endpoints and conventions |
| [Agent architecture](docs/AGENT_ARCHITECTURE.md) | Hierarchy, lifecycle, limits |
| [Approval workflow](docs/APPROVAL_WORKFLOW.md) | Restricted actions |
| [Security policy](docs/SECURITY_POLICY.md) | Controls and risk register |
| [Integration guide](docs/INTEGRATION_GUIDE.md) | Supabase, Claude, n8n, webhooks |
| [Deployment guide](docs/DEPLOYMENT_GUIDE.md) | Local, Docker, production checklist |
| [Environment variables](docs/ENVIRONMENT_VARIABLES.md) | All settings |
| [Roadmap](docs/DEVELOPMENT_ROADMAP.md) | Milestones 1 to 8 |
| [Design system](docs/DESIGN_SYSTEM.md) | Figma file and tokens |

## Data policy

No StarFish operational data is invented. Anything not read from the database is labelled **Demo**. Company details are configuration.
