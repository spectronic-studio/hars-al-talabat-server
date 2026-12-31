# FINAL PRODUCT ROADMAP — HARES AL TALABAT

## Three goals
- Goal 1: Launch first commercially usable store.
- Goal 2: Make it an operable & scalable service.
- Goal 3: Complete HARES as integrated merchant platform.

## Phases (A–I)
A. Stabilize & harden
B. Product catalog & inventory
C. Multi-tenant storefront engine v1
C.5 (new). End-to-end integration test
D. Campaign/source tracking
E. Carrier integration (Yalidine)
F. Human confirmation service
G. Subscriptions & billing
H. Platform admin panel
I. Custom domains, templates, advanced analytics, ERP (optional)

## Security requirements (every phase)
- Full store isolation; server-side price/stock validation; duplicate order prevention; protected public endpoints; integration keys server-side only; permission & isolation tests per phase.

## Phase A constraint
No DB upgrade or production changes until documented cost comparison (free vs paid, backups, hosting options) + restore test on copy.

## Goal 1 launch uses manual procedures
Yalidine and human confirmation NOT required for first experimental store; shipping manual, confirmation via /c/:token + optional call.

## Source/campaign tracking from day 1
Capture source/campaign/link at order creation; defer advanced analytics.

## Shortest safe path to first paying merchant
A (harden + cost doc) → B (catalog) → C (storefront) → C.5 (E2E) → manual shipping/confirmation → onboard 1-3 merchants (10,000 DZD setup + Start 1,500/mo).

## Decisions
- Storefront routing: path prefix first, subdomain later.
- Billing: manual bank transfer first.
- Carrier: Yalidine only initially.
- Human confirmation: separate paid service, role confirm_agent.