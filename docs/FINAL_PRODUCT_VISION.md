# Final Product Vision

HARES AL TALABAT becomes a full commercial platform for Algerian merchants:

1. Store creation: each merchant gets an independent professional store (name, logo, branding, customizable templates by business type, pages, products, variants, cart, checkout, mobile+desktop, own URL, custom domains later).
2. Product & inventory management: CRUD, categories, prices/offers, images, variants, stock, availability, sync to storefront.
3. Order intake: social media → store → cart → checkout (name, phone, wilaya, commune, address, COD) → auto-appears in merchant's OrderGuard dashboard. Track source/campaign/link.
4. Order management: new/pending/confirmed/cancelled/ready/shipped/delivered/returned, staff notes, assignment, audit trail, ready messages.
5. Carriers: Yalidine first (secure server-side keys, shipment creation after confirm, tracking, status sync via webhook/poll), others later.
6. Human confirmation service: optional paid service with agent accounts, assignment, outcome/attempts tracking, performance metrics, cost calc.
7. Marketing & analytics: per-link/campaign attribution, best campaigns, confirm/delivery/return rates, sales, expenses, net profit.
8. Subscriptions: Start 1,500 / Growth 2,900 / Pro 4,900 DZD monthly; setup 10,000 DZD; 7 DZD per extra qualified order. Limits on products/orders/users, renewal, suspension policy, payment management.
9. Platform admin: all stores, merchants, subscriptions, usage, orders, plans/prices, staff/permissions, errors, performance, confirmation services, integrations.

Architecture: single multi-tenant storefront engine (shared code, isolated data/settings per store). Start with one customizable template. Prices are proposed, not final.