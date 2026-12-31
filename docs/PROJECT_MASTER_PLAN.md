# HARES AL TALABAT — Master Plan

## Vision
Transform OrderGuard from an order-management tool into a full commercial platform for Algerian merchants: store creation, product/inventory, order intake from social media, confirmation, carrier integration, analytics, subscriptions, platform admin.

## Current State (Phase 1 complete 2026-12-29)
- Node.js + PostgreSQL, 14+ tables, auth (scrypt, 7d sessions), roles (owner/staff/readonly), 4 granular perms.
- Workspace isolation, public links /o/:publicKey and /c/:token, audit logs (append-only), backup/restore.
- Deployed on Render (Frankfurt) + GitHub Pages (landing). DB free plan (no auto backup, expires 2027-01-27).

## Phases (ordered by technical dependency)
A. Stabilize & harden (DB upgrade, CI, route audit, env hygiene)
B. Product catalog & inventory (CRUD, variants, stock)
C. Multi-tenant storefront engine v1 (one customizable template, cart, checkout)
D. Campaign/source tracking (UTM, attribution, basic analytics)
E. Carrier integration (Yalidine first, secure server-side keys, tracking, status sync)
F. Human confirmation service (agent accounts, assignment, outcomes, billing)
G. Subscriptions & billing (plans enforcement, usage, renewal, suspension)
H. Platform admin panel (stores, merchants, subscriptions, errors, integrations)
I. Custom domains, more templates, advanced analytics, ERP (optional)

## Shortest path to first paying customer
Harden + DB upgrade → product catalog → single-template storefront → checkout→orders → manual carrier → soft subscription limits → onboard 1-3 merchants (10,000 DZD setup + Start 1,500/mo).

## Key decisions pending
- Storefront routing: path prefix (/s/:slug) first, subdomain later.
- Billing: manual bank transfer first.
- Carrier: Yalidine only initially.
- Human confirmation: separate paid service, role confirm_agent.

## Handoff
OpenCode continues from Phase A. Kilo assists on demand. Read docs before coding; don't redo completed work; document changes; verify tests.