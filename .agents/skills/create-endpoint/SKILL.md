---
name: create-endpoint
description: Use when adding/changing Express endpoints.
---

# create-endpoint

## When to Use

Use when adding/changing Express endpoints.

## HMPS Workflow

Check `docs/SOP/06-api-design.md`. Decide prefix: `/api`, `/api/c/:slug`, or `/api/store`. Validate params/query/body, enforce auth/permission, handle tenant context, return safe errors.

Then document it, in the same commit:

1. Add one line with a working example to `ops/openapi/catalog.mts`.
2. `npx tsx ops/openapi/build.mts` rewrites `docs/openapi.json` and `docs/api/daftar-endpoint.md`. Never edit those two by hand.
3. `npx tsx ops/openapi/run.mts <path>` against a local test server presses Execute for you.

Details: `docs/api/swagger-guide.md`. Two traps: a malformed id must not reach `findById`, and fixed paths go before `/:id`.

## Required References

- AGENTS.md
- docs/features/feature-summary.md
- docs/api/daftar-endpoint.md, docs/api/swagger-guide.md, docs/api/endpoints.md
- docs/SOP/01-development-workflow.md
- docs/SOP/02-code-standards.md
- docs/SOP/06-api-design.md
- docs/SOP/08-error-handling.md
- docs/architecture/application-architecture.md
- docs/architecture/multi-tenant.md when tenant-aware

## HMPS Safety Checklist

- [ ] Auth and permission are server-enforced.
- [ ] Tenant context is trusted and scoped.
- [ ] Upload/media paths are validated if files are involved.
- [ ] Secrets stay server-side and out of logs.
- [ ] Feature/API docs are updated when behavior changes.
- [ ] `npm run check` or equivalent verification is run when code changes.
