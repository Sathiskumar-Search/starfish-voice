# Development status

Last updated: 10 December 2026 · Current milestone: **1 (foundation) complete** · Next: **Milestone 2**

## Milestone 1: completed and tested

| Area | Delivered | Verified by |
|---|---|---|
| Architecture and docs | Architecture, folder structure, database design, environment variables, roadmap, security risk register, agent, approval, integration, deployment and design docs | Review |
| Design | Figma file with variables, text styles, components and the CEO Command Centre screen | Screenshot review |
| Web shell | Dark sidebar with 25 navigation items in 4 groups, top bar with command search, demo and dev-bypass badges, mobile drawer navigation | Playwright screenshots at 1440 and 390 wide |
| CEO Command Centre | KPIs, branch performance, AI CEO briefing with sources, approval queue, critical risks, AI cost chart; streamed with skeletons; demo banner | Screenshots, component tests |
| Module pages | All 24 other modules show a "not built yet, Milestone N" page with no data | Build (prerendered), screenshot |
| Auth (web) | Supabase sign in (React Hook Form + Zod), sign out, session refresh and redirect in `proxy.ts`, open-redirect guard | Unit tests, production-mode redirect check |
| Auth (API) | JWT verify (HS256 or JWKS), principal from `app_metadata`, RBAC, branch scope, dev bypass limited to development | 29 backend tests |
| API | `/health`, `/health/ready`, `/auth/me`, `/system/ai-status`, `/dashboard/summary`; rate limit, security headers, error envelope, request ids, JSON logs | Backend tests |
| Infra | Dockerfiles (non-root), Docker Compose (Postgres + pgvector, API, web, optional n8n), GitHub Actions CI | Images built and smoke tested; compose config validated |

## Test status (10 December 2026)

| Check | Result |
|---|---|
| Backend `ruff check`, `ruff format --check` | pass |
| Backend `mypy --strict` (25 files) | pass |
| Backend `pytest` | 29 passed |
| Frontend `tsc --noEmit` | pass |
| Frontend `eslint` | pass |
| Frontend `vitest` | 10 passed |
| Frontend `next build` | pass |
| Docker images | both build; API refuses dev bypass in production; web serves security headers |
| CI workflow | written; first run happens on push |

## Not done yet (honest list)

- **No database.** All Command Centre figures are demo data, labelled as such. Live queries arrive in Milestone 2.
- **No Supabase project connected.** Sign in code is ready but untested against a real Supabase project.
- The branch scope switcher, notifications, command search, "Export daily report", "Ask the AI CEO" and kill switch control are visual only.
- No AI agent runs yet (Milestone 4). The AI CEO briefing is demo text.
- Rate limiting is in-process (single replica only).
- No Content Security Policy yet (planned with chat streaming).

## Known issues

- `fastapi.testclient` emits a third-party deprecation warning (`httpx` with Starlette test client). Harmless; revisit when FastAPI updates.
- In this cloud sandbox, Docker builds need the sandbox proxy CA; normal environments do not.

## Configuration needed from StarFish

1. A Supabase project (URL, publishable key) and the list of users with roles and branches.
2. Branch list and department structure (names, managers).
3. Approval thresholds per action type and amount.
4. Anthropic API key and monthly AI budget (Milestone 4).
5. Which accounting system is in use (Milestone 8).

## Next task

Milestone 2: SQLAlchemy models and Alembic migrations for organisation, identity and audit tables; RLS policies; branch and department admin pages; replace demo KPIs with real queries where data exists.
