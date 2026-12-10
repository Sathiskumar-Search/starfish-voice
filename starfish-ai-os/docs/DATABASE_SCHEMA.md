# Database schema

Status: **design**. Tables are created by Alembic migrations from Milestone 2. Nothing below exists in a database yet.

## Conventions

- PostgreSQL 16 (Supabase). Primary keys are `uuid` (`gen_random_uuid()`).
- Every business row carries `company_id`; branch-owned rows also carry `branch_id`. These two columns drive authorization and RLS.
- `created_at`, `updated_at` (`timestamptz`, UTC), `created_by` (user or agent id). Soft delete with `archived_at` where records must be kept.
- Money is `numeric(14,2)` plus `currency char(3)` (default `INR`). Never floats.
- Quantities use `numeric(14,3)` with an explicit `uom`.
- Enums are Postgres `text` with `CHECK` constraints, so adding a value is a migration, not a type rewrite.
- No company data is seeded. Seeds create only structure (roles, permissions) and, in development, rows clearly named `Demo`.

## Entities by domain

### Organisation and identity
| Table | Purpose | Key relations |
|---|---|---|
| `companies` | Legal entity (StarFish India Pvt. Ltd.) | |
| `branches` | Branch or plant | company |
| `departments` | Department template (Production, QC, ...) | company |
| `branch_departments` | A department active in a branch, with its manager | branch, department, manager user |
| `users` | Mirror of Supabase `auth.users` with profile | company |
| `roles`, `permissions`, `role_permissions` | RBAC catalogue (seeded from code) | |
| `user_roles` | Role grants, optionally scoped to a branch or department | user, role, branch?, department? |
| `employees` | HR record (restricted columns) | user?, branch, department |

### AI workforce
| Table | Purpose |
|---|---|
| `ai_agents` | Registry: name, level (2 to 6), branch, department, supervisor (human or agent), model policy, tools allowed, risk ceiling, status (`active`, `paused`, `retired`), version |
| `agent_versions` | Immutable prompt and config history |
| `agent_runs` | One execution: trigger, input hash, model, tokens, cost, status, started/finished |
| `agent_messages` | Conversation steps of a run (redacted where needed) |
| `tool_calls` | Every tool invocation: tool, arguments hash, result status, approval id if blocked |
| `ai_usage_daily` | Cost and token roll-up by agent, model and day |

### Work and control
| Table | Purpose |
|---|---|
| `tasks` | Work item: title, branch, department, assignee (user or agent), priority, due, status (`draft`, `open`, `in_progress`, `blocked`, `awaiting_approval`, `done`, `cancelled`) |
| `task_events` | Status history and comments |
| `approval_requests` | Restricted action: type, payload JSON, `payload_sha256`, requester (agent or user), branch, amount, required approver role, status (`pending`, `approved`, `rejected`, `expired`, `executed`, `failed`), expiry |
| `approval_decisions` | Decision by an authenticated human: decision, reason, decided payload hash |
| `approval_policies` | Thresholds: action type, amount bands, approver roles, number of approvers |
| `audit_log` | Append-only: actor, action, entity, before/after hash, request id, IP. No UPDATE or DELETE grants. |
| `notifications` | In-app notifications |

### Knowledge
| Table | Purpose |
|---|---|
| `documents` | Uploaded file metadata, Storage path, branch, classification, uploader |
| `document_chunks` | Text chunks with `embedding vector(1536)` (pgvector) and source page |
| `knowledge_sources` | Approved sources an agent may retrieve from |

### Operations (Milestones 3 and 6)
| Domain | Tables |
|---|---|
| Products and engineering | `products`, `product_variants`, `boms`, `bom_lines`, `engineering_specs` (versioned, approved, read-only to agents), `drawings` |
| Production | `work_centres`, `machines`, `production_orders`, `production_operations`, `downtime_events` |
| Quality | `inspection_plans`, `inspections`, `nonconformances`, `capa_actions` |
| Inventory | `items`, `warehouses`, `stock_balances`, `stock_movements` (append only), `reorder_rules` |
| Procurement | `suppliers` (bank details restricted, change needs approval), `purchase_requisitions`, `purchase_orders`, `po_lines`, `goods_receipts` |
| Sales and CRM | `customers`, `contacts`, `leads`, `opportunities`, `quotations`, `quotation_lines`, `sales_orders` |
| Service | `installations`, `service_tickets`, `service_visits`, `amc_contracts`, `spare_part_requests` |
| Logistics | `shipments`, `deliveries`, `vehicles` |
| Finance (read model) | `invoices`, `payments_received`, `payables`, `expense_claims`, `budgets`. Synced from the accounting system; this app is not the ledger. |
| HR | `attendance`, `leave_requests`, `training_records` |
| Marketing | `campaigns`, `campaign_leads` |

### Integrations
| Table | Purpose |
|---|---|
| `integrations` | Configured external systems and status (secrets stay in the secret store, not here) |
| `webhook_endpoints` | Outbound targets with HMAC key reference |
| `webhook_deliveries` | Delivery attempts and responses |
| `inbound_events` | Signed inbound events (idempotency key unique) |

## Relationships (core)

```
companies 1─* branches 1─* branch_departments *─1 departments
companies 1─* users *─* roles (user_roles, optional branch/department scope)
branches 1─* ai_agents ─ supervisor ─► users | ai_agents
ai_agents 1─* agent_runs 1─* tool_calls ─?─► approval_requests 1─* approval_decisions
branches 1─* tasks, approval_requests, production_orders, stock_balances, quotations, ...
documents 1─* document_chunks
```

## Row Level Security

- Enabled on every table with `company_id`.
- Helper functions read claims set by Supabase: `auth.jwt() -> 'app_metadata' -> 'branch_ids'` and `roles`.
- Policy pattern: allow when the row's `branch_id` is in the caller's branches, or the caller has a company-wide role (`ceo`, `board`, `admin`, `auditor`).
- Restricted tables (`employees` salary columns, supplier bank details, `audit_log`) have narrower policies or column-level grants.
- The API connects with a dedicated role and **also** filters by branch in every query, so a missing policy is not a data leak, and a policy bug is not either.

## Retention

| Data | Retention |
|---|---|
| `audit_log`, `approval_*` | 8 years (aligns with Indian statutory book-keeping periods; confirm with StarFish's auditors) |
| `agent_messages` | 180 days, then summarised |
| `tool_calls`, `agent_runs` | 2 years |
| Documents | Per classification, set by StarFish |
