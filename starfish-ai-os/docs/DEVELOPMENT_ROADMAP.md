# Development roadmap

Each milestone ends with tests, lint, type check, a security review, updated docs and an honest status report in `DEVELOPMENT_STATUS.md`.

| # | Milestone | Scope |
|---|---|---|
| 1 | Foundation | Environment, architecture and docs, folder structure, web shell (25-item navigation, responsive), CEO Command Centre on labelled demo data, auth foundation (Supabase JWT, RBAC, branch scope), API hardening, Docker, CI, Figma design system |
| 2 | Data and organisation | SQLAlchemy models, Alembic, RLS policies, companies, branches, departments, users, roles, audit log; Command Centre KPIs from real queries where data exists; branch scope switcher |
| 3 | Tasks | Task system with statuses and events, assignment to people or agents, task views |
| 4 | AI agents | LLM provider interface and model router, agent registry, 12-step orchestrator, tool registry with risk levels, AI management chat (streamed, no SQL or shell), usage and cost tracking, kill switch enforcement |
| 5 | Approvals | Approval engine with payload hash binding, policies, decision UI, notifications, kill switch control for CEO |
| 6 | Operations and knowledge | Production, engineering (read-only specs to agents), QC, inventory, procurement, sales and CRM, service, logistics modules; document upload, chunking, pgvector retrieval |
| 7 | Automation | n8n integration, signed webhooks, schedules for agents, email and WhatsApp via n8n |
| 8 | Finance, HR, reports, hardening | Finance read models with defined accounting controls, HR module, reports, error monitoring, load and security testing, production deployment runbook |
