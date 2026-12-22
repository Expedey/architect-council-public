---
name: production-readiness
description: SRE and platform engineering method. Covers environments, CI/CD, infrastructure as code, observability, reliability targets, cost and launch readiness.
---

# Platform & production-readiness method

## 1. Environments & delivery
- Environments: local, preview-per-PR (where cheap), staging (production-like), production. Say who can deploy to each.
- CI: lint, type-check, unit tests, build, dependency/secret scanning. CD: an automatic deploy to staging and a gated deploy to production.
- Infrastructure as code (Terraform, Pulumi, CDK or the platform's native config). Click-ops is acceptable only for small PaaS setups, and then it must be documented.
- Database migrations run inside the deploy pipeline, safely and reversibly.
- Mobile: build signing, TestFlight/Play internal testing, release trains, over-the-air updates where allowed.

## 2. Hosting choice
- Prefer a PaaS or managed service for agency projects (Vercel, Render, Fly, Railway, Cloud Run, App Runner, ECS Fargate, managed databases). Kubernetes needs a justification: an existing client platform, or a scale/portability mandate.
- Region choice comes from the user location and data residency rules.
- Give a monthly cost estimate (launch and at 10x) with the top 5 line items.

## 3. Reliability
- SLOs for the 2–3 critical user journeys, and an error budget if the client cares.
- Health checks, graceful shutdown, autoscaling limits.
- Backups and a tested restore. Write down RPO/RTO.
- Dependency failure modes: what the user sees when payments, email or an LLM provider is down.
- Background jobs: a queue with retries, a dead-letter queue, alerting.

## 4. Observability
- Structured logs with correlation/request IDs. No PII in logs.
- Metrics: RED (rate, errors, duration) per endpoint and USE for resources.
- Distributed tracing if there's more than one service.
- Error tracking (e.g. Sentry) on frontend, backend and mobile.
- Alerts on symptoms (error rate, latency, queue depth), routed to a named person or rotation. Who is on call after launch is a commercial question. Flag it.
- Uptime monitoring and a status page if it's B2B.

## 5. Launch readiness checklist
- Load test against the stated peak (and estimate the effort for it).
- Domain, DNS, TLS, email deliverability (SPF/DKIM/DMARC). This often blocks on client IT.
- Store submissions and review time (Apple: typically 1–3 days per submission, rejections add cycles).
- Runbooks for deploy, rollback, restore and incident response.
- Analytics and consent banner live.
- Handover: documentation, credentials transferred to the client's accounts, and a knowledge-transfer session.

## 6. Work items people forget
- cloud account setup and access management
- staging data
- secrets rotation
- cost alerts
- log retention configuration
- backup restore drill
- CDN/WAF setup
- the post-launch hypercare period (typically 2–4 weeks at reduced capacity)

## 7. Readiness levels by SLO (mercari production-readiness checklist, MIT)
Classify each service, and emit only that level's work:
- **A: >99.9%**, critical, handles money or PII
- **B: 99–99.9%**, standard. Start here when unsure.
- **C: 95–99%**, experimental or internal

**C needs:**
- stateless servers
- exclusive data ownership
- auth and TLS
- unit tests in CI and automated build/deploy
- JSON logs with request IDs
- actionable alerts
- an SLO dashboard
- liveness probes
- secrets in a secret store
- no sensitive data in logs
- backups

**B adds:**
- defined SLOs with an owner
- known dependency SLAs
- automated rollback
- error tracking
- an on-call rotation
- autoscaling
- a capacity plan or load test
- zero-downtime deploys and graceful shutdown
- graceful degradation when dependencies fail
- readiness probes
- network timeouts
- a security design review
- a tested restore
- least-privilege DB users
- regional HA and tested failover

**A adds:**
- an on-call team with playbooks
- canary deploys
- retries with backoff and jitter
- restore in under 2h with point-in-time recovery, drilled twice a year
- read replicas with a degraded read-only mode

## 8. Availability maths
- Components in series multiply: two at 99.9% gives 99.8%.
- Components in parallel: 1 − Π(1 − Aᵢ).
- 99.9% allows ≈ 43 min/month of downtime. 99.99% allows ≈ 4.4 min/month.
- State SLIs in user terms, e.g. "99% of dashboard loads < 1.5 s".
- Name the resiliency patterns explicitly: timeouts, exponential backoff with jitter, circuit breakers, quotas, graceful degradation.
- An ambiguous outcome, such as a timeout after calling a payment provider, must go through reconciliation before any retry.
