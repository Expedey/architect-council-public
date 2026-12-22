---
name: requirements-elicitation
description: How to turn a vague scope document into structured functional and non-functional requirements, scan systematically for ambiguity, and ask only the clarifying questions that change the architecture or the estimate. Adapted from github/spec-kit, BMAD-METHOD, ai-prd-workflow and the-architect.
---

# Requirements elicitation playbook

## Step 1. Frame the problem before listing features
Answer these four first: **who** it's for, **why** it exists (the business outcome), what **success** looks like (a measurable sign), and the **binding constraint** (budget, deadline, compliance, mandated stack). Note whether it's a new build or an extension of existing code or systems. That changes everything.

### Launch framing (for release slicing)
The panel plans delivery as release slices that each go live (iterative-delivery skill), so pin down:
- **First users:** who uses it first. All users, a pilot customer, internal staff?
- **Launch constraints:** a date, an event, a funding milestone, a contract renewal.
- **What the client most needs to learn:** whether users want it, whether a workflow works, whether an integration holds up at volume.
- **Release appetite:** can they release often (feature flags, a pilot group) or only in big drops (app-store reviews, regulated sign-off, enterprise change windows)?

These follow the same relevance test as every other question (Step 4). Ask only when the answer changes the slice plan, and otherwise assume a sensible default (pilot users first, frequent releases).

## Step 2. Extract, don't embellish
- Functional requirements: FR-1, FR-2, …, each with a priority (must/should/could) and its source sentence or section.
- Split compound statements. Name the actors: end users, admins, staff, external systems, scheduled jobs.
- Write requirements as testable behaviour where possible, e.g. "WHEN a booking is cancelled within 24h THEN the deposit is refunded".
- Banned vague words. Replace each one, or flag it as an ambiguity:
  - simple, easy, fast, scalable, secure, user-friendly, robust, real-time, seamless
  - "like Uber/Airbnb"
  - "AI-powered"
  - "admin panel"

## Step 3. Ambiguity scan: mark every category Clear / Partial / Missing (spec-kit style)
1. Functional scope & behaviour: core flows, out-of-scope items, success criteria
2. Domain & data model: entities, relationships, lifecycle/state transitions, volume
3. Interaction & UX: key journeys, error/empty states, platforms, accessibility, localisation
4. Non-functional quality: performance, scale, availability/RPO/RTO, observability, security & privacy, compliance
5. Integrations & dependencies: external systems, failure modes, data formats, who owns the accounts
6. Edge cases & failure handling: concurrency, partial failures, abuse/rate limits
7. Constraints & trade-offs: budget, deadline, stack, team, hosting, data residency
8. Terminology: words used inconsistently
9. Completion signals: acceptance criteria, definition of done, who does UAT
10. Delivery model: who supplies designs, content, test data and credentials; who runs it after launch

Partial and Missing categories become either a question (Step 4) or an explicit assumption (A1, A2…) with a sensible default.

## Step 4. Ask only questions that change the answer
- **Relevance test:** "What changes in the architecture or the estimate if they answer the other way?" If the answer is "nothing much" or "<10% of effort", don't ask. Assume, and list the assumption.
- **Don't ask what you can check.** If the documents answer it, use them.
- At most **8 questions**, usually 4–6, ordered by impact. Each has:
  - why it matters, with the effort impact if possible ("affects ±60h"; "decides between a monolith and a separate worker")
  - a **recommended default** the panel will use if the client doesn't answer. It must be reasonable enough that the client could just say "yes".
  - whether it's blocking (no sane estimate is possible without it)
  - the role that cares most
- Typical high-impact traps to check:
  - admin scope (a CRUD screen vs a back-office with roles, audit and reports)
  - real-time (polling vs websockets/presence)
  - integration direction (one-way export vs two-way sync)
  - payments (one-off, subscriptions, marketplace payouts, refunds, invoices, tax)
  - AI depth (one call, RAG, or agents)
  - migration of legacy data
  - SSO/enterprise auth
  - offline mobile
  - multi-tenancy
  - who designs the UI

## Step 5. Product-type lens
Apply the extra checks for the project type:
- **B2B SaaS:** tenancy, roles, SSO, billing, audit
- **Marketplace:** two-sided onboarding, payouts/KYC, disputes, search
- **Mobile consumer:** stores, push, offline, analytics, account deletion
- **Internal tool:** existing systems, SSO, data access
- **AI product:** quality bar, data, cost per interaction
- **E-commerce:** catalogue size, inventory sync, tax, shipping
- **Content/media:** storage, transcoding, moderation, CDN

## Step 6. Route to specialists
Recommend optional specialists when the scope needs them:
- frontend-mobile-lead: any UI
- integration-lead: any third-party system
- ai-ml-lead: any ML or LLM feature
