# Database regression tests

Runs every migration in `supabase/migrations` against an in-process Postgres
([PGlite](https://github.com/electric-sql/pglite)) on top of a minimal stand-in for the
shared marketplace tables (`stub_shared_schema.sql`), then exercises the ERP commands the
way PostgREST calls them (`SET ROLE authenticated` + JWT claim settings).

It covers the 2026-10-31 audit fixes: tenant isolation of every `erp_*` command,
cross-tenant stock and warehouse references, direct-write guards on invoices / payments,
credit-note bounds, cancellation, numbering, privileged-role changes, companies RLS,
dashboard stats ownership, notification addressing, customer phone identity and IST dates.

```bash
npm install --no-save @electric-sql/pglite
node scripts/db-tests/security.test.mjs
node scripts/db-tests/field_force.test.mjs   # field_visits / visit_photos / visit-photos storage policies
```

Nothing touches a real Supabase project. Concurrency (the advisory-lock idempotency
fix) cannot be exercised with a single PGlite connection; test it against a staging
project by firing two identical `erp_create_invoice` calls with the same `p_request_id`.
