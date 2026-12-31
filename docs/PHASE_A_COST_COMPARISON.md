# Phase A — Cost, Backup & Hosting Comparison (HARES)

## Database options
| Option | Plan | Auto backup | PITR | Cost | Notes |
|---|---|---|---|---|---|
| Render Postgres | Free | No | No | $0 | Expires 2027-01-27; current |
| Render Postgres | Starter | Yes (daily) | Yes | ~$7/mo | Recommended before real customers |
| Supabase | Free/Pro | Yes (Pro) | Yes (Pro) | $0/$25 | Alt host; migration cost |
| Neon | Free/Pro | Yes | Yes | $0/$19 | Serverless; good for dev |

## Backup options
- Logical JSON via pg (current backup.js) — portable, no pg_dump needed on Windows.
- pg_dump (if available) — full fidelity.
- Restore test: restore-check.js into isolated schema, compare row counts + SHA-256 per table.
- `scripts/backup.js` now requires `HARES_BACKUP_KEY` (32 random bytes encoded as 64 hex characters), encrypts the logical snapshot with AES-256-GCM, and writes a new file atomically with restrictive permissions where supported. Keep this key outside the database and backup destination; losing it makes encrypted snapshots unrecoverable.
- Historical plaintext snapshots remain readable by `restore-check.js` with a warning. Protect or replace them with encrypted copies; do not use plaintext snapshots for routine production backups.

## Hosting options
- Render (current): simple, auto-deploy, Frankfurt.
- Alternatives: Fly.io, Railway, VPS (more control, more ops).

## Recommendation
Upgrade Render Postgres to Starter before onboarding real customers; keep free for dev. Run restore test on copy before any migration. No production changes yet.
