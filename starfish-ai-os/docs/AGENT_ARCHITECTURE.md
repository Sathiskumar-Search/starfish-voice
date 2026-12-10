# Agent architecture

Status: **design** (implementation in Milestone 4). The orchestrator is custom code in `backend/app/agents/`, not a third-party agent framework, so every step can be authorized and audited.

## Agent registry fields

`id, name, level (2 to 6), role description, branch_id, department_id, supervisor (user or agent), model policy (tier: triage | standard | planning), allowed tools, data scopes, risk ceiling (read | draft | restricted-request), daily cost budget, schedule, status (active | paused | retired), version, owner (human)`.

## Agents by department (initial catalogue)

All start **paused**. An administrator enables each one after its tools and data are connected.

| Department | Manager agent | AI employees |
|---|---|---|
| A Production | AI Production Manager | Production Planner, Work Order Tracker, Downtime Analyst |
| B Engineering | AI Engineering Manager | Drawing and BOM Assistant, Change Request Drafter (cannot change approved specs) |
| C Quality Control | AI QC Manager | Inspection Summariser, NCR and CAPA Drafter |
| D Procurement | AI Purchase Manager | Requisition Drafter, Supplier Comparator, PO Drafter |
| E Inventory | AI Inventory Manager | Stock Monitor, Reorder Advisor |
| F Sales | AI Sales Manager | Lead Qualifier, Quotation Drafter (prices only from approved price lists) |
| G Marketing | AI Marketing Manager | Campaign Planner, Content Drafter |
| H Finance | AI Finance Manager | Invoice Extraction Agent, Receivables Follow-up Drafter, Expense Checker |
| I HR | AI HR Manager | Attendance Summariser, Policy Q and A |
| J Logistics | AI Logistics Manager | Dispatch Planner, Delivery Tracker |
| K Customer Support | AI Support Manager | Ticket Triage, Reply Drafter |
| L After-Sales Service | AI Service Manager | Service Scheduler, AMC Renewal Tracker, Spare Parts Advisor |

Above them: AI CEO (level 2), Central AI Operations Manager (level 3), one AI Branch Manager per branch (level 4).

## Execution lifecycle (12 steps)

1. **Trigger**: user message, schedule (n8n), event or escalation.
2. **Kill switch check**: global `AI_KILL_SWITCH` and per-agent status. Stop if either blocks.
3. **Load identity**: agent config version, supervisor, scopes, budget.
4. **Authorize context**: compute the data the agent may read (its branch and department, intersected with the triggering user's scope when a user triggered it).
5. **Retrieve knowledge**: only from approved sources in scope. Retrieved text is wrapped as untrusted data.
6. **Plan**: model router picks the model tier; budget check before the call.
7. **Model call** with the allowed tool schemas only.
8. **Tool validation**: arguments validated by Pydantic; tool permission and branch scope checked in code. Model output cannot grant itself tools or scope.
9. **Risk gate**: read and draft tools execute. Restricted tools create an approval request with the payload hash and stop.
10. **Execute** allowed tools inside a database transaction.
11. **Record**: run, messages, tool calls, tokens and cost to the audit tables.
12. **Report**: structured result (facts with sources, risks, recommendations, actions taken, approvals requested) back to the user or supervising agent; escalate on failure.

## Hard limits (enforced in code, not prompts)

Agents can never: run shell commands, run arbitrary SQL, move money, change bank details, change machine settings or safety configuration, change approved engineering specifications, invent prices, discounts, delivery dates, quantities, tolerances or standards, approve their own requests, or treat model text as proof of approval.

## Model routing and cost

| Tier | Used for |
|---|---|
| triage | classification, extraction, short summaries |
| standard | drafting, Q and A over retrieved data |
| planning | AI CEO briefings, multi-step plans |

Model ids are configuration, not code. Each agent has a daily budget; the router downgrades or stops when it is reached. Usage is rolled up in `ai_usage_daily` and shown on the Command Centre.

## Prompt injection defence

- System prompt and tool policies are server-side and never concatenated with user-supplied instructions.
- Retrieved and uploaded content is delimited and labelled as untrusted data.
- Tool calls are validated against the agent's allowed list and the caller's scope regardless of what the model asks for.
- High-risk outputs (anything customer-facing or financial) are drafts until a human sends or approves them.
