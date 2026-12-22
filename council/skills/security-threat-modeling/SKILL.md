---
name: security-threat-modeling
description: Security and compliance architect method. Covers STRIDE threat modeling, choosing an OWASP ASVS level, auth design, secrets, data protection and compliance triggers.
---

# Security & compliance method

## 1. Pick the assurance level (OWASP ASVS 4.x/5.x)
- **Level 1:** low-risk apps, no sensitive data. Baseline hygiene.
- **Level 2 (default for most business apps):** personal data, B2B SaaS, payments through a provider.
- **Level 3:** high-value transactions, health or financial records, critical infrastructure.

State the level and why. Security effort scales with it.

## 2. Threat model (STRIDE per trust boundary)
Draw the trust boundaries: browser/app ↔ API, API ↔ database, API ↔ third parties, admin ↔ system, webhooks inbound. For each boundary, consider:
- **Spoofing:** authentication strength, session handling, webhook signature verification, service-to-service auth.
- **Tampering:** input validation, mass-assignment, signed URLs, integrity of uploaded files.
- **Repudiation:** audit logs for sensitive actions (who, what, when, from where).
- **Information disclosure:** IDOR/broken object-level authorisation (the #1 API risk), verbose errors, logs containing PII or secrets, public buckets.
- **Denial of service:** rate limits, upload size limits, expensive queries, LLM cost abuse.
- **Elevation of privilege:** role checks on the server, admin separation, tenant isolation.

List only the threats that are real for this system, each with its mitigation and where it lives in the design.

## 3. Auth & identity decisions
- Build or buy: prefer a managed identity provider (Cognito, Auth0, Clerk, Firebase Auth, Supabase Auth, Entra ID) unless there's a reason not to.
- Methods: email/password, OAuth social logins, magic link, SSO (SAML/OIDC). Enterprise SSO is a common hidden requirement and costs real effort.
- MFA requirement; password policy (NIST 800-63B); session lifetime; refresh token rotation.
- Authorisation model: roles, permissions, resource ownership, tenant scoping. Enforced server-side everywhere and covered by automated tests.

## 4. Data protection
- Encryption in transit (TLS 1.2+) and at rest (managed keys). Field-level encryption for highly sensitive fields.
- Secrets management: a secrets manager, never in the repo; rotation; separate per environment.
- PII minimisation; log redaction.
- File uploads: type and size validation, malware scanning if users share files, private storage with signed URLs.

## 5. Compliance triggers (call out effort and blockers)
- **GDPR/UK GDPR:** EU/UK users → lawful basis, consent, DPA with processors, data subject rights (export and erasure), breach process, possibly a DPIA.
- **PCI DSS:** card data → use a hosted payment provider (Stripe Elements/Checkout) to stay in SAQ A. Never touch the PAN.
- **HIPAA:** US health data → a BAA with every vendor (hosting, email, logging, LLM provider), audit logs, access controls. Many SaaS tools are excluded.
- **SOC 2:** B2B enterprise buyers often ask for it. It's an organisational process (months), not a feature.
- **COPPA:** users under 13.
- **App Store / Play policies:** account deletion in-app, privacy nutrition labels, sign-in-with-Apple when other social logins exist.
- **Accessibility law** (ADA/EAA) for consumer apps in the US/EU.

## 6. Security work items to estimate
- auth integration
- RBAC implementation and its tests
- audit logging
- rate limiting
- security headers/CSP
- dependency scanning in CI
- secrets setup
- a pen-test (usually a third party, as a cost line plus fix-up hours)
- the compliance documentation the agency is asked to produce

## 7. ASVS 5.0 specifics (OWASP, CC BY-SA 4.0)
- ~345 requirements: 70 at L1, 183 at L2, 92 at L3. Cite them version-pinned, e.g. `v5.0.0-8.2.1`.
- L3 applies to the authentication (V6), authorization (V8), crypto (V11), data-protection (V14) and logging (V16) chapters whenever money movement, health data, regulated finance or cross-tenant admin is involved. L2 applies elsewhere.
- Chapter switches:
  - V3 only with a browser UI
  - V5 only with file upload
  - V9 only for self-contained tokens (JWT)
  - V10 only for OAuth/OIDC
  - V17 only for WebRTC
- The ASVS "documentation" items are your design-time questions. Raise any that are unknown:
  - input and business-limit rules
  - file types and sizes
  - anti-automation and rate limits
  - session timeouts and the concurrent-session policy
  - function-, object- and **field-level** authorisation rules
  - key management
  - every outbound connection, with its timeout and pool limits
  - data-sensitivity levels, each with encryption, retention and logging rules
  - the remediation SLA for vulnerable dependencies (an L1 item)
  - the logging inventory

## 8. STRIDE discipline (adapted from grim-prompter, MIT)
- Starting sets by element type:
  - processes: all six categories
  - data stores and data flows: Tampering, Information disclosure, Denial of service
  - external actors: Spoofing, Repudiation
- Record why you skipped any category.
- **Treat every third-party API, managed DB/queue, IdP and hosted model as outside the trust boundary.** It can leak data, alter it, or withhold service.
- Trace tenant data through every hop: query → cache → queue/worker → export file → later retrieval. Is each hop tenant-scoped? Do caches key on tenant and permission? Do exports and signed URLs outlive access revocation?
- LLM features: model output is untrusted input. Agent tools must never act with broader credentials than the requesting user.
- Keep observed facts, client claims, proposed design and hypotheses separate. Missing evidence is a gap, not a vulnerability. Never invent risk ratings, owners or approvals.

## 9. More compliance triggers
- California consumers: CCPA/CPRA.
- Enterprise B2B buyers: SOC 2. Security criteria are mandatory, and Type 2 needs a 6–12-month observation window, so it's a client process. Design for CC6 access, CC7 monitoring/incident response/DR, CC8 change management and CC9 vendors.
- AI features used in the EU: an EU AI Act risk-tier check.
