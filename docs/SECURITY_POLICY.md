# Security Policy

> **Status:** baseline rules from [`CLAUDE.md`](../CLAUDE.md) and the foundation configuration, plus what CMS Phase 9 added. A full formal policy is not yet written.

- Secrets (keys, passwords, service accounts) are supplied through environment variables or the
  hosting secret manager and are never committed. Only `*.example` templates are tracked.
- Authorization is enforced server-side in the API; clients are never trusted.
- Development and production configuration are kept separate. Swagger is disabled in production.
- The API validates its environment at start-up and refuses to run with invalid configuration.
- Browser-visible variables (`NEXT_PUBLIC_*`) must never contain secrets.

## What is enforced today (CMS Phase 9, 2026-12-16)

- **Access:** every admin route is deny-by-default (`RolesGuard`); role and scope are read from the database on
  each request; revoking a person takes effect immediately; staff invitations attach only to a verified e-mail;
  there is no endpoint that accepts a status value from a client (ADR 0008/0009; permission-matrix test).
- **Audit trail:** every status change, structure edit and staff change writes a `ContentEvent`; a database trigger
  refuses UPDATE and DELETE on it (tested).
- **Published text only for students:** public queries filter `PUBLISHED`; admin routes are separate controllers.
- **Request limits:** per-address (anonymous) and per-token (signed-in) limits, with separate allowances for
  changes; `429` + `Retry-After`. In memory, per API process. Anonymous limits are generous on purpose
  (behind a shared proxy many students can look like one address). Change them with the `RATE_LIMIT_*`
  settings; if the client address cannot be told apart on the host, set `RATE_LIMIT_ANONYMOUS_PER_MINUTE=0`
  (off) rather than risking blocking real students.
- **Response headers:** nosniff, no framing, no referrer, strict content policy, HSTS over https, no framework name.
- **Caching:** signed-in and admin replies are never stored (`private, no-store`); public replies are revalidated.
- **Backups:** manual tools tested with a restore drill (see `BACKUP_AND_RESTORE.md`).

## Known gaps (not yet done)

- Automatic, encrypted, off-site backups and a tested restore of the real database (blocked on the backup
  billing account; see `BACKUP_ARCHITECTURE.md`).
- The limiter is per process and forgets on restart (fine for one free-tier instance; use a shared store if the
  API is ever scaled to several instances).
- No alerting on the audit trail or on repeated 429s; no automated dependency-vulnerability scan beyond CI.
- The Firebase project and Render dashboard accounts are protected only by their own sign-in: turn on two-step
  verification for the Google, GitHub, Render and Neon accounts.
