# Security policy

## Implemented in Milestone 1

| Control | Where |
|---|---|
| JWT verification (signature, `exp`, `aud`, `iss`; HS256 secret or JWKS ES256/RS256; `alg: none` rejected) | `backend/app/core/security.py` |
| Roles and branches read from `app_metadata` only (users cannot edit it); unknown roles dropped | `security.py` |
| Server-side RBAC per endpoint and branch filtering in services; query parameters cannot widen scope | `permissions.py`, `services/dashboard.py`, tests |
| Dev sign-in bypass allowed only when `ENVIRONMENT=development`; startup refused otherwise | `config.py`, tests |
| Startup refuses missing auth config and `*` CORS in staging and production | `config.py` |
| Rate limiting (sliding window, per client) | `core/middleware.py` |
| Security headers on API and web (`nosniff`, `DENY` framing, referrer policy, HSTS, permissions policy) | `middleware.py`, `next.config.ts` |
| Uniform error envelope, no stack traces to clients, request ids | `core/errors.py` |
| API docs disabled in production | `main.py` |
| Open redirect protection on sign in (`next` must be a same-site path) | `frontend/src/lib/validation/auth.ts` |
| Same error for unknown user and wrong password | login form |
| Containers run as non-root | Dockerfiles |
| Kill switch state exposed and shown in the UI | `AI_KILL_SWITCH`, `/system/ai-status` |
| AI execution gated by kill switch | design; enforced in orchestrator (Milestone 4) |

## Risk register

| # | Risk | Mitigation | Status |
|---|---|---|---|
| 1 | Prompt injection through documents, emails or web content makes an agent misuse a tool | Tools validated in code against agent allow list and caller scope; untrusted content delimited; restricted tools need approval | Design, M4 |
| 2 | Agent approves or executes its own restricted action | Approval engine checks approver is an authenticated human and not the requester chain; payload hash binding | Design, M5 |
| 3 | Cross-branch data leak | API filters by branch on every query; RLS as second layer; tests for violations | API done (dashboard); RLS M2 |
| 4 | Privilege escalation via editable user metadata | Only `app_metadata` is trusted | Done, tested |
| 5 | Frontend-only authorization | All checks in API; UI hides but never authorizes | Done |
| 6 | Leaked service keys | Secrets only in server env or secret store; browser gets publishable key only; `.env` ignored by git | Done |
| 7 | Uncontrolled AI spend | Per-agent budgets, model router, cost dashboard, kill switch | Design, M4 |
| 8 | Fabricated business data shown as real | `data_source` flag, Demo banner and labels; no seeded company data | Done |
| 9 | Hallucinated prices, specs, quantities | Agents may only quote values returned by tools from approved records; drafts need human review | Design, M4/M6 |
| 10 | Bank detail fraud (supplier change) | Bank changes are restricted actions with dual approval and call-back verification outside the app | Design, M5/M6 |
| 11 | Webhook spoofing from n8n or third parties | HMAC signatures, timestamp window, idempotency keys | Design, M7 |
| 12 | Malicious uploads | Type and size limits, stored in private Supabase Storage buckets, never executed, text extraction in a sandboxed worker | Design, M6 |
| 13 | Audit tampering | Append-only table, no UPDATE/DELETE grants, hash chain | Design, M2/M5 |
| 14 | Session theft | HttpOnly cookies managed by `@supabase/ssr`, HSTS, short token lifetime | Partly done |
| 15 | Brute force sign in | Supabase Auth rate limits; API rate limit | Done (API), configure Supabase |
| 16 | Dependency vulnerabilities | Lockfiles, CI, Dependabot recommended | Partly done |

## Planned

- Content Security Policy with nonces (Milestone 4, when chat streaming is added).
- Distributed rate limiting (Redis or Postgres) when running more than one API replica.
- MFA required for CEO, admin and approver roles (Supabase Auth setting).

## Reporting

Report suspected vulnerabilities privately to the StarFish IT owner. Do not open public issues for security problems.
