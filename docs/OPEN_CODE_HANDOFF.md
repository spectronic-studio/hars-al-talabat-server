# OpenCode Handoff

## Before coding
- Read docs/PROJECT_MASTER_PLAN.md, CURRENT_PROJECT_AUDIT.md, FINAL_PRODUCT_VISION.md, DEVELOPMENT_ROADMAP.md.
- Do not redo completed features (see audit). Verify by code/tests, not reports.
- Preserve existing architecture (workspace_id isolation, scrypt auth, append-only audit, baseRev lock).

## Rules
- No code changes without approval of roadmap phase.
- No DB migration on production without backup + restore-check.
- No deploy without tests passing.
- Never print secrets.
- Document changes in docs/.

## Handoff protocol
- Kilo assists on demand (model/analysis tasks).
- OpenCode implements; Kilo reviews/audits.
- Each phase: implement → test (acceptance-all) → backup → deploy → verify live.
- On failure: rollback per PHASE1_SPEC section 8.

## Current next step
Phase A: stabilize & harden. Start with DB upgrade plan + CI + route audit.