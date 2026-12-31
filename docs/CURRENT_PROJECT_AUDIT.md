# Current Project Audit (OrderGuard Phase 1)

## Completed & tested
- Auth: scrypt passwords, 7-day HttpOnly/Secure/SameSite sessions, SHA-256 token hash, revoke all.
- Roles: owner/staff/readonly + 4 granular permissions enforced server+UI.
- Workspace isolation via workspace_id from session; x-workspace-id validated.
- Public links: /o/:publicKey (COD, 58 wilayas, duplicate phone block), /c/:token (confirm/decline, 6s sync).
- DB: 14+ tables, baseRev optimistic lock, confirm_token preserved on update.
- Audit logs append-only (DB REVOKE), /api/audit.
- /api/account/export, /api/account/delete.
- Security headers, Origin check, rate limit (last XFF), Cache-Control no-store.
- Backup (logical JSON via pg) + restore-check (isolated schema, SHA-256).
- Legacy migration tested on copy in isolated schema (idempotent).
- No auto demo data.

## Partial / schema-only
- products table (no CRUD API/UI).
- carrier_rates table (no integration).
- plans/subscriptions tables (no enforcement).
- expenses table (unused).

## Missing
- Storefront engine, product catalog UI, cart/checkout, carrier API, human confirmation service, UTM/campaign tracking, analytics dashboards, subscription enforcement, platform admin panel, custom domains, email verification, 2FA.

## Risks
- Free DB: no auto backup, expires 2027-01-27.
- node_modules committed (bloat).
- In-memory rate limit (not multi-instance).
- No CI/automated tests pipeline.
- originOk true when no Origin.
- No schema validation library.