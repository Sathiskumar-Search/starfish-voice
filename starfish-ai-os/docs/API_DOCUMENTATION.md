# API documentation

Base path `/api/v1`. Interactive docs at `/api/docs` (OpenAPI at `/api/openapi.json`), disabled in production.

## Conventions

- Auth: `Authorization: Bearer <Supabase access token>`. Missing or invalid token returns `401` with `WWW-Authenticate: Bearer`.
- Errors use one envelope: `{"error": {"code": "...", "message": "...", "request_id": "..."}}`.
- Every response carries `X-Request-ID` (send your own, 8 to 64 safe characters, to correlate logs).
- Rate limit: 120 requests per 60 seconds per client by default; `429` with `Retry-After`. Health endpoints are exempt.
- Branch scope is enforced on the server. Query parameters cannot widen it.

## Implemented (Milestone 1)

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| GET | `/health` | none | | Liveness: `{status, service, version}` |
| GET | `/health/ready` | none | | Readiness checks (database, auth config); `ready` or `degraded` |
| GET | `/auth/me` | yes | | Principal: `user_id, email, roles, permissions, branch_ids, company_wide, dev_bypass` |
| GET | `/system/ai-status` | yes | | Kill switch state: `{ai_execution_enabled, reason}` |
| GET | `/dashboard/summary` | yes | `dashboard:view` | Command Centre data (see below) |

### `GET /dashboard/summary`

```json
{
  "data_source": "demo",
  "data_notice": "Demo data. These figures are samples, not StarFish company records. ...",
  "generated_at": "2026-12-10T07:13:00Z",
  "scope": {"company_wide": true, "branch_ids": []},
  "ai_execution_enabled": true,
  "kpis": [{"key", "label", "value", "delta", "caption", "tone"}],
  "branches": [{"id", "name", "manager", "departments", "production_pct", "sales_mtd_inr", "open_tasks", "health"}],
  "briefing": [{"kind": "fact|risk|recommendation", "text", "source"}],
  "approvals": [{"id", "title", "requested_by", "branch_id", "amount_display", "kind"}],
  "risks": [{"title", "detail", "severity", "branch_id"}],
  "ai_cost": {"month_to_date_inr", "budget_inr", "daily": [{"day", "cost_inr"}], "routing_note"}
}
```

Scope rules: company-wide roles see all branches, the AI CEO briefing and AI cost. Branch-scoped roles see only their branches; briefing and company AI cost are empty. Users without `dashboard:view` get `403`.

## Planned endpoints

| Milestone | Endpoints |
|---|---|
| 2 | `GET/POST /branches`, `/departments`, `/users`, `/roles`, `/audit-log` |
| 3 | `/tasks` CRUD, `/tasks/{id}/events` |
| 4 | `/agents` registry, `/agents/{id}/runs`, `POST /chat` (AI management chat, streamed), `/ai/usage` |
| 5 | `/approvals`, `POST /approvals/{id}/decision`, `POST /system/kill-switch` (CEO only) |
| 6 | `/production-orders`, `/inventory/*`, `/procurement/*`, `/sales/*`, `/service/*`, `/documents`, `/knowledge/search` |
| 7 | `POST /webhooks/inbound/{source}` (HMAC signed), `/integrations` |
| 8 | `/reports/*`, `/finance/*` read models |
