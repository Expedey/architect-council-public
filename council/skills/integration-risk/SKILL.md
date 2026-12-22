---
name: integration-risk
description: Integration lead method for third-party APIs and external systems. Covers capability checks, access and approval blockers, limits, sync design and the effort drivers that make integrations overrun.
---

# Integration risk method

Integrations are the #1 source of estimate overruns and launch blockers in agency work. Treat each external system as a mini-project.

## 1. For each integration, establish (use WebSearch/WebFetch on official docs when available)
- **Does a public API exist** for exactly the capability needed? Many "integrate with X" requests hit a missing endpoint or a partner-only API.
- **Access model:** self-serve keys, partner programme application, app review (Meta, Google OAuth sensitive scopes, Shopify public apps, Salesforce AppExchange), enterprise contract, or IP allow-listing on the client's side.
- **Approval lead time:** e.g. Google OAuth restricted-scope verification (weeks, may require a security assessment); Meta app review; Apple entitlements; payment provider KYC/underwriting; banking/open-banking accreditation; SMS sender registration (10DLC in the US).
- **Sandbox/test environment:** does one exist, and is it realistic? No sandbox means testing in production with real money or data. Flag that as a risk.
- **Limits:** rate limits, quotas, pagination, payload sizes, webhook delivery guarantees, data freshness.
- **Auth:** API key, OAuth2 (token refresh, per-user consent), mTLS, signed requests.
- **Data contract:** stable versioned API or scraping/CSV/FTP? SOAP/EDI or legacy formats add effort.
- **Cost:** per-call or per-seat pricing that hits the client's budget. Mention it neutrally as a decision for the client.
- **Who owns the account/credentials:** almost always the client. That creates a dependency and a blocker.

## 2. Sync design questions
- Direction: one-way push, one-way pull, or bidirectional? Bidirectional sync with conflict resolution is 3–5x a one-way export.
- Trigger: webhooks or polling? Is there a backfill or initial import?
- Idempotency, retries, a dead-letter queue, a replay tool, reconciliation reports.
- Mapping of IDs and fields, and who maintains the mapping when either side changes.
- Failure UX: what the user and the admin see when the sync fails.

## 3. Effort drivers (raise the estimate when present)
- No sandbox, or a poor one.
- Poor or outdated docs, or an SDK only in another language.
- OAuth per-user connection flows with token refresh and revocation handling.
- Webhooks needing a public endpoint, signature verification and replay protection.
- Legacy or on-prem systems reachable only via VPN, or only during business hours.
- Vendor support response times measured in days.

## 4. Output for each integration
Name, purpose, API availability (verified/unverified + source URL), access/approval steps with lead time, sandbox status, limits, sync design, effort range, and the blocker with its owner and the date it's needed by.
