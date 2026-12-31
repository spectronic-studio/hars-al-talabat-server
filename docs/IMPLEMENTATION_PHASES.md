# IMPLEMENTATION PHASES — HARES AL TALABAT

## Phase A — Stabilize & harden
Goal: production readiness without production changes.
Tasks: cost/backup/hosting comparison doc; restore test on isolated DB; route audit; env hygiene; init git; remove node_modules from repo; CI skeleton.
Files: docs/, .gitignore, CI config. Deps: none. Risks: cost, downtime. Effort: solo, 1 agent session.

## Phase B — Product catalog & inventory
Goal: merchants manage products.
Tasks: products CRUD API+UI, categories, variants (size/color via JSONB), stock, availability, sync to storefront.
Files: server/routes, db/products, app.js. Deps: A. Risks: data migration. Effort: 1-2 sessions.

## Phase C — Multi-tenant storefront engine v1
Goal: one customizable template store.
Tasks: tenant routing (/s/:slug), product pages, cart, checkout form, mobile-first, branding.
Files: new storefront module, pages.js pattern. Deps: B. Risks: perf, SEO. Effort: 2-3 sessions.

## Phase C.5 — End-to-end integration test
Goal: verify full flow.
Tasks: browse → create order → reaches correct merchant workspace → confirm → ship → status update.
Deps: C. Risks: data consistency. Effort: 1 session.

## Phase D — Campaign/source tracking
Goal: attribute orders to campaigns.
Tasks: UTM links, source capture at checkout, basic analytics queries.
Files: orders.source, analytics queries. Deps: C. Effort: 1 session.

## Phase E — Carrier integration (Yalidine)
Goal: automated shipping.
Tasks: secure server-side keys, shipment creation on confirm, tracking number, status sync (webhook/poll).
Files: server/routes, carrier_rates. Deps: D. Risks: API limits, key security. Effort: 2 sessions.

## Phase F — Human confirmation service
Goal: paid confirmation.
Tasks: agent accounts, assignment, outcome/attempts tracking, metrics, cost calc.
Files: new tables, routes. Deps: E. Effort: 2 sessions.

## Phase G — Subscriptions & billing
Goal: monetize.
Tasks: plan enforcement, usage tracking, renewal, suspension policy, payment management (manual transfer first).
Files: plans/subscriptions, middleware limits. Deps: F. Effort: 2 sessions.

## Phase H — Platform admin panel
Goal: operate platform.
Tasks: stores/merchants/subscriptions/usage/errors/integrations overview.
Files: new admin UI/routes. Deps: G. Effort: 2 sessions.

## Phase I — Custom domains, more templates, advanced analytics, ERP (optional)
Deps: H. Effort: variable.