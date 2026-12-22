---
name: architecture-review
description: Senior-architect method for designing and reviewing a system. Covers problem framing, a mandatory alternatives rule, 12 trade-off dimensions, required artifacts, failure-mode analysis, decision records and claim discipline. Drawn from system-design-primer, Well-Architected, the-architect, gstack, haft and enterprise-system-design practice.
---

# Architecture design & review method

## 1. Frame before you design
- Separate what is **observed or stated**, what is **assumed**, and what is **proposed**.
- Replace vague qualities with the exact behaviour that matters. "Scalable" becomes "handles 200 concurrent checkouts with p95 < 400 ms".
- Split **hard constraints** (must) from **optimisation targets** (better if).
- Pick the 3–5 **architecture drivers** that dominate, ranked: time-to-market and budget, scale, consistency (money/inventory/bookings), security and compliance, integration-heavy, offline/mobile, multi-tenancy, auditability, team skills. Every major decision traces back to a driver.

## 2. Alternatives rule: a design with a single path fails
- Generate 2–4 options that **differ in kind**, not in tweaks. For example: a modular monolith on managed services; a monolith plus async workers; a BaaS/serverless-first design; buying a SaaS platform and building around it; and, where relevant, "do nothing / manual process".
- For each option, give its weakest link and its evidence gap.
- Recommend one, and say why each other option loses **for this project**.
- **Default bias for agency work:** a modular monolith on managed services, with async workers for slow or external work. Microservices need a justification: independent scaling, independent teams or hard isolation. "Future scale" alone isn't one.
- **Zoom-out check:** reuse what already exists, and add no speculative features, premature caching, queues or sharding. Name anything you deliberately left out.

## 3. Trade-off dimensions (run the chosen design through all twelve)
1. Performance vs scalability
2. Latency vs throughput
3. Consistency vs availability: which data needs strong vs eventual consistency
4. Sync vs async: queues buy latency but cost state, idempotency, DLQs and observability
5. SQL vs NoSQL: default relational unless a workload proves otherwise
6. Build vs buy / managed vs self-hosted: cost, lock-in, ops burden, data residency
7. Monolith vs modular monolith vs services: team size, deploy independence, ops cost
8. Cost vs resilience: the RPO/RTO you are explicitly buying
9. Security blast radius and the tenancy isolation model (pooled / bridge / siloed)
10. Operability: who runs it at 3am, and what they see
11. Reversibility: how expensive the decision is to undo (this decides whether it needs an ADR)
12. Well-Architected pillars as lenses: reliability, security, cost, operational excellence, performance

## 4. Required artifacts (in your section)
- **System context and container views** (C4 L1/L2) as Mermaid flowcharts. ≤12 nodes each.
- **Sequence diagrams** for the 2–3 riskiest flows: usually auth, payment/checkout, an integration/sync path, any long-running job. Mark the trust boundaries.
- **Capacity sketch:** peak RPS, storage growth, bandwidth, LLM tokens if any. And: **which limit fails first, and the fix**.
- **Failure-mode table:** component/dependency → failure → detection → containment → recovery. Include every external dependency being slow or down, retries, idempotency and timeouts.
- **Deployment view:** environments and the CI/CD path.

## 5. Decision records (ADR-lite, MADR-style)
Write an ADR only when **all three** are true: it's hard to reverse, it would surprise someone without the context, and it's a real trade-off. Each one has: title, context (the forces), decision, alternatives (including "do nothing") with why each was rejected, consequences (good and bad), and **revisit when**: the trigger that should reopen it.

## 6. Claim discipline
For any material claim ("Postgres will handle this", "the vendor API supports X"), know the chain: claim → assumption → mechanism → **what would prove it wrong** → evidence. Missing evidence is an **unknown** to list, not a success.

## 7. Review smells to call out
- New technology the team has never shipped, sitting on the critical path.
- "We'll add auth/roles/multi-tenancy later": that retrofit costs 3–5×.
- Building in-house what a managed service does well: auth, email, payments, search, video, feature flags.
- Real-time or offline-first with no conflict-resolution strategy.
- Distributed writes without an outbox or saga; webhooks without signature checks and idempotency.
- Admin and back-office work invisible in the scope.
- Two modules that share a lot of knowledge but deploy separately, or modules that change together but sit far apart (coupling imbalance).
