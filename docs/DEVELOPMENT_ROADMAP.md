# Development Roadmap

## Phase A — Stabilize & harden (prerequisite)
Goal: production readiness. Features: DB upgrade (paid plan), automated backups, CI, route audit, env hygiene, remove node_modules from repo, init git.
Affected: server/, .gitignore, CI config. Prereq: none. Tests: backup/restore, health. Risks: cost, downtime. Deliverable: stable deployable baseline.

## Phase B — Product catalog & inventory
Goal: merchants manage products. Features: products CRUD API+UI, categories, variants (size/color via JSONB), stock, availability, sync.
Affected: server/routes, db/products, app.js. Prereq: Phase A. Tests: product CRUD, stock constraints. Risks: data migration. Deliverable: product management.

## Phase C — Multi-tenant storefront engine v1
Goal: one customizable template store. Features: tenant routing (/s/:slug), product pages, cart, checkout form, mobile-first, branding.
Affected: new storefront module, pages.js pattern. Prereq: B. Tests: E2E order flow. Risks: perf, SEO. Deliverable: first live store.

## Phase D — Campaign/source tracking
Goal: attribute orders to campaigns. Features: UTM links, source capture, basic analytics.
Affected: orders.source, analytics queries. Prereq: C. Tests: attribution. Deliverable: source dashboards.

## Phase E — Carrier integration (Yalidine)
Goal: automated shipping. Features: secure keys, shipment creation on confirm, tracking, status sync.
Affected: server/routes, carrier_rates. Prereq: D. Tests: shipment flow. Risks: API limits, key security. Deliverable: end-to-end shipping.

## Phase F — Human confirmation service
Goal: paid confirmation. Features: agent accounts, assignment, outcomes, attempts, metrics, cost.
Affected: new tables, routes. Prereq: E. Tests: assignment/outcome. Deliverable: billable service.

## Phase G — Subscriptions & billing
Goal: monetize. Features: plan enforcement, usage tracking, renewal, suspension, payment management (manual transfer first).
Affected: plans/subscriptions, middleware limits. Prereq: F. Tests: limit enforcement. Deliverable: recurring revenue.

## Phase H — Platform admin panel
Goal: operate platform. Features: stores/merchants/subscriptions/usage/errors/integrations overview.
Affected: new admin UI/routes. Prereq: G. Tests: admin access. Deliverable: operations console.

## Phase I — Custom domains, more templates, advanced analytics, ERP (optional)
Prereq: H.<|end|>