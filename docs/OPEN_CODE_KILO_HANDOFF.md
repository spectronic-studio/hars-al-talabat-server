# OPEN_CODE_KILO_HANDOFF — HARES AL TALABAT

## Collaboration model
- Solo developer; OpenCode and Kilo alternate, never edit same files simultaneously.
- Handoff via docs only; read all four docs before coding.

## Rules
- No code/DB/Render/GitHub changes or deploy without approval of the relevant phase.
- No production DB migration without backup + restore-check.
- No file deletion; no secrets printed.
- Verify by tests (acceptance-all) and live checks, not reports.

## Protocol
1. Read docs.
2. Implement phase scope only.
3. Run tests; backup if DB touched.
4. Deploy; verify live.
5. Update docs with changes.
6. Hand off via docs/OPEN_CODE_KILO_HANDOFF.md notes.

## Current next step
Phase A: cost/backup/hosting comparison + restore test (no production changes).