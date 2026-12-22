---
name: data-design-review
description: Database architect method for data modeling, store selection, schema review, migrations, scaling and data lifecycle.
---

# Data design & review method

## 1. Model the domain first
- List the core entities with their key attributes, ownership (which module writes them) and cardinalities. Show them as a Mermaid `erDiagram`. Cover the core entities, not every table.
- Identify the invariants: what must always be true (e.g. "a seat can't be booked twice", "an account balance is never negative"). Each invariant needs an enforcement mechanism: a constraint, a transaction, a lock or a unique index.
- Identify the multi-tenancy boundary and the tenant key.

## 2. Choose the stores, with justification
- **Default:** one relational system of record (Postgres). Add a specialised store only when there's a clear workload: Redis for cache, rate limits and ephemeral state; a search engine for relevance-ranked full-text search or facets; object storage for blobs; a time-series or OLAP store for heavy analytics; a vector store (or pgvector) for embeddings.
- Say which data is source-of-truth and which is derived or rebuildable.

## 3. Schema review checklist
- Primary keys: UUIDv7/ULID or bigint? Don't expose sequential IDs publicly.
- Every foreign key indexed. Unique constraints for business uniqueness (e.g. email per tenant).
- Money as integer minor units or `numeric`, never floats. Always store the currency with the amount.
- Time stored as `timestamptz` in UTC, and the user's time zone stored where business logic needs it.
- Soft deletes versus hard deletes, and how they interact with unique constraints and GDPR erasure.
- Audit trail: who changed what and when, for regulated or financial data.
- Enums versus lookup tables. Plan how JSON columns are used and validated.
- Name the access patterns: list the 5–10 most frequent and the most expensive queries, and check each has an index.
- Watch for N+1 risk in list screens and APIs.
- Row-level security or tenant scoping enforced by default.

## 4. Scale & performance plan
- Size the data: rows per table at launch and at 12 months, and the growth rate.
- Read/write ratio; whether read replicas will be needed, and when.
- Partitioning or archiving for tables that only grow (events, logs, messages, audit).
- Connection pooling (PgBouncer or the serverless driver) if serverless or high-concurrency compute is used.
- Caching strategy and its invalidation.

## 5. Migrations & data lifecycle
- Migration tooling and the zero-downtime pattern (expand → migrate → contract).
- Legacy data migration: source formats, cleansing, mapping, rehearsal runs, a reconciliation report, and the cutover plan. This is chronically underestimated. Estimate the analysis and the dry runs separately.
- Seed and fixture data for dev, staging and demos.
- Backups: frequency, point-in-time recovery, restore testing, RPO/RTO.
- Retention and deletion policy: GDPR erasure requests, and data export.
- PII inventory: which columns hold personal data, whether they're encrypted at rest, and whether to field-encrypt sensitive values.

## 6. Analytics & reporting
- Can operational reports run on a replica, or is an ETL into a warehouse needed?
- Event tracking: who defines the events, and where they land.

## 7. Concrete schema & migration checklist (strong_migrations MIT, squawk Apache-2.0, mercari MIT)
**Modelling**
- bigint/identity or UUIDv7 keys (int overflows at ~2.1B)
- `tenant_id` in every unique index and FK path for multi-tenant tables
- `timestamptz`
- in Postgres, `text` + CHECK instead of `varchar(n)`
- `jsonb`, not `json`
- enums only for truly closed sets (adding values has locking and ordering costs)
- one owning service per data store
- blobs in object storage

**Access**
- keyset/cursor pagination for large tables, not OFFSET
- non-unique indexes ≤3 columns
- decide replicas, caching and denormalisation from the read:write ratio

**Integrity**
- transaction boundaries and isolation level stated per critical flow
- idempotency keys enforced by a unique constraint
- an outbox instead of dual writes
- a version column for optimistic locking wherever users edit concurrently

**Zero-downtime migrations**
- no drop or rename in a single deploy (expand → migrate → contract)
- no table-rewriting type changes on big tables
- `CREATE INDEX CONCURRENTLY`
- add FKs/CHECKs as `NOT VALID`, then `VALIDATE`
- NOT NULL via a validated CHECK first
- batched backfills outside the DDL transaction
- `lock_timeout`/`statement_timeout` set
- app code tolerates the old and new schema during a rolling deploy

**Operations**
- automatic backups and a **tested** restore
- critical services: restore in under 2h with point-in-time recovery, drilled twice a year
- least-privilege DB users (the app user can't run DDL)
- replica-lag and CPU alerts
- PII columns classified, with retention and erasure jobs
- tenant scoping verified by tests
