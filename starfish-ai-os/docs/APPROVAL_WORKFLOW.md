# Approval workflow

Status: **design** (engine in Milestone 5). The Command Centre approval queue shows demo items today.

## What needs approval

Purchase orders, production order release, customer quotations and discounts, supplier creation or bank detail change, stock adjustments and write-offs, payments and refunds (request only, never executed by the app), price list changes, engineering change requests, agent enable or tool grant, kill switch release.

## Flow

```
agent/user proposes restricted action
   └─► approval_request {type, payload, payload_sha256, requester, branch, amount, policy}
          status = pending, expires_at set by policy
human approver (authenticated, role and branch checked server-side)
   └─► decision {approve|reject, reason, payload_sha256 seen}
          rejected  ─► requester notified, nothing runs
          approved  ─► executor re-checks:
                         1. hash of stored payload == hash approved
                         2. approver != requester (and != requester's agent chain)
                         3. approver role meets policy for amount and type
                         4. request not expired, kill switch off
                       then executes once (idempotency key) ─► executed | failed
```

## Rules

- **Payload binding**: any change to the payload after a decision invalidates it. A new request is needed.
- **No self-approval**: a user cannot approve a request they or an agent they supervise created.
- **Separation by amount**: policies in `approval_policies` set approver roles and number of approvers per amount band. Thresholds are StarFish configuration; none are assumed.
- **AI text is never approval**: only a decision row created by an authenticated human through the API counts.
- **Expiry**: pending requests expire (default 72 hours, configurable).
- **Audit**: request, decision and execution are each written to `audit_log`.
- **Real-world money**: the app records approved payment requests for the finance team. It does not transfer money.
