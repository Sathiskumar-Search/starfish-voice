# Architecture

StarFish AI OS is an AI operating layer for StarFish India Pvt. Ltd. (industrial and commercial laundry equipment). AI agents analyse, plan, draft and monitor. People approve anything that commits money, stock, customers, engineering specifications or safety.

It is a **modular monolith**: one API process and one web app, split into modules with clear boundaries. Modules can be extracted into services later if load or team size demands it; until then a monolith keeps transactions, authorization and audit in one place.

## 1. System overview

```
                         ┌──────────────────────────────┐
  Browser (Next.js UI) ──►  Next.js server (App Router)  │  session refresh (proxy.ts),
                         │  Server Components, no secrets│  server-side API calls with
                         └──────────────┬───────────────┘  the user's access token
                                        │ HTTPS, Bearer JWT
                         ┌──────────────▼───────────────┐
                         │  FastAPI  /api/v1            │
                         │  ├ auth: JWT verify, RBAC,   │
                         │  │  branch scope (server)    │
                         │  ├ modules (org, tasks,      │
                         │  │  approvals, ops, ...)     │
                         │  ├ agent orchestrator ───────┼──► Claude API (model router)
                         │  │  tool registry + policy   │     optional OpenAI
                         │  ├ approval engine           │
                         │  ├ audit log (append only)   │
                         │  └ webhooks in / out ────────┼──► n8n (schedules, email,
                         └──────┬───────────────┬───────┘     WhatsApp, ERP sync)
                                │ SQLAlchemy    │
                     ┌──────────▼──────┐  ┌─────▼─────────┐
                     │ PostgreSQL      │  │ Supabase      │
                     │ (Supabase)      │  │ Auth, Storage │
                     │ RLS + pgvector  │  └───────────────┘
                     └─────────────────┘
```

Key rules:

1. **The API is the only authority.** The web app never decides access. Every request is authorized again in FastAPI from the verified JWT, and Postgres RLS is a second wall for any direct database access.
2. **Agents act only through tools.** An agent cannot run SQL, shell commands, or call external systems directly. Each tool is a typed Python function with its own permission check, branch scope and risk level.
3. **Restricted actions become approval requests.** A tool marked restricted does not execute. It creates an approval bound to a SHA-256 hash of the exact payload. Execution later re-checks the hash, the approver's authority and that the approver is not the requester.
4. **Everything is audited.** Agent runs, tool calls, approvals, decisions and configuration changes are written to an append-only audit log.
5. **Untrusted content stays data.** Uploaded documents, emails, web pages and retrieved knowledge are passed to models as quoted data, never as instructions, and can never widen permissions.

## 2. Hierarchy

| Level | Actor | Scope |
|---|---|---|
| 1 | Human CEO and Board | Whole company. Final authority. Owns the kill switch. |
| 2 | AI CEO | Company-wide analysis, briefings, recommendations. No execution of restricted actions. |
| 3 | Central AI Operations Manager | Cross-branch coordination, escalation routing. |
| 4 | AI Branch Managers | One branch each. |
| 5 | AI Department Managers | One department in one branch. |
| 6 | AI Employees | Single-purpose agents (invoice extraction, stock monitor, ...). |
| 7 | Human managers and employees | Approve, reject, correct and do physical work. |

An AI agent's authority is always a subset of the authority of the human role that supervises it. See [AGENT_ARCHITECTURE.md](AGENT_ARCHITECTURE.md).

## 3. Technology choices

| Layer | Choice | Why |
|---|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript | Server Components keep tokens and API calls on the server; Partial Prerendering gives an instant shell. |
| Styling | Tailwind CSS 4 tokens mirrored from Figma | One source of truth for colour, spacing and type. See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). |
| Forms | React Hook Form + Zod | Typed validation shared between form and tests. |
| Charts | Recharts | Small, composable, SSR friendly. |
| API | FastAPI, Pydantic 2 | Typed request and response models, OpenAPI for free. |
| ORM and migrations | SQLAlchemy 2, Alembic | Explicit migrations reviewed in PRs (Milestone 2). |
| Database | PostgreSQL 16 on Supabase, pgvector | RLS, managed backups, embeddings in the same database. |
| Auth | Supabase Auth (JWT) | Roles and branches live in `app_metadata`, which only the service role can write. |
| AI | Anthropic Claude via a provider interface | Model router picks a low-cost model for triage and a high-capability model for planning; OpenAI optional. |
| Automation | n8n | Schedules, email, WhatsApp and ERP sync outside the core API, signed webhooks both ways. |
| Infra | Docker, Docker Compose, GitHub Actions | Same images in CI, staging and production. |

## 4. Folder structure

```
starfish-ai-os/
├── README.md, DEVELOPMENT_STATUS.md, docker-compose.yml
├── docs/                         architecture, schema, API, security, guides
├── backend/
│   ├── app/
│   │   ├── main.py               app factory, middleware, routers
│   │   ├── core/                 config, security (JWT, principal), permissions,
│   │   │                         errors, middleware (rate limit, headers), logging
│   │   ├── api/v1/endpoints/     health, auth, dashboard, system (+ one file per module)
│   │   ├── schemas/              Pydantic request and response models
│   │   ├── services/             business logic (dashboard, demo data)
│   │   ├── models/               SQLAlchemy models            (Milestone 2)
│   │   ├── db/                   session, base, RLS helpers     (Milestone 2)
│   │   ├── agents/               orchestrator, registry, tools  (Milestone 4)
│   │   ├── approvals/            approval engine                (Milestone 5)
│   │   └── integrations/         anthropic, openai, n8n, storage (Milestones 4 to 7)
│   ├── alembic/                  migrations                     (Milestone 2)
│   └── tests/
└── frontend/
    └── src/
        ├── app/
        │   ├── (app)/            signed-in shell: layout, Command Centre, [module]
        │   ├── login/            sign in
        │   └── auth/signout/     POST sign out
        ├── components/
        │   ├── shell/            sidebar, topbar, command search, logo
        │   ├── dashboard/        KPI card, branch table, briefing, approvals, risks, cost
        │   └── ui/               button, badge, card, skeleton
        ├── lib/                  api client, supabase clients, nav, validation, utils
        └── proxy.ts              session refresh and sign-in redirect
```

## 5. Request flow (signed-in page)

1. `proxy.ts` refreshes the Supabase session cookie and redirects to `/login` when there is no user.
2. A Server Component calls `apiGet()`, which reads the access token from the session and calls FastAPI with `Authorization: Bearer`.
3. FastAPI verifies the JWT (signature, `exp`, `aud`, `iss`), builds a `Principal` from `app_metadata` only, checks the endpoint permission and filters every query to the principal's branches.
4. The page streams: the static shell renders immediately, data sections stream in behind `Suspense` with skeletons.

## 6. Data honesty

Until a module is connected to the database, its API returns `data_source: "demo"` and a notice. The UI shows a **Demo** banner and badge whenever data is not live. Demo rows are named `Branch 0X · Demo`. Nothing presents invented numbers as StarFish records.

## 7. Milestones

See [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).
