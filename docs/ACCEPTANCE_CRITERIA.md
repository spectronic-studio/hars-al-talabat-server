# ACCEPTANCE CRITERIA — HARES AL TALABAT

## Phase A
- Cost/backup/hosting comparison doc exists.
- Restore test on isolated DB succeeds (SHA-256 match).
- /api/health OK; no production changes made.

## Phase B
- Product CRUD works; stock/price validated server-side; duplicate SKU prevented.
- Isolation test: merchant A cannot see/edit B products.

## Phase C
- Storefront loads for tenant; product pages render; cart works; checkout creates order in correct workspace.
- Mobile-responsive.

## Phase C.5 (E2E)
- Browse → order → appears in correct merchant space → confirm via /c/:token → ship (manual tracking) → status update visible to both merchant and customer link.

## Phase D
- UTM source captured at order creation; query returns orders by source.

## Phase E
- Shipment created on confirm; tracking stored; status sync works; keys not exposed to browser.

## Phase F
- Agent can be assigned; outcome/attempts recorded; performance queryable.

## Phase G
- Plan limits enforced; usage tracked; renewal/suspension works; manual payment recorded.

## Phase H
- Admin can view all stores/merchants/subscriptions/usage/errors.

## Phase I
- Custom domain resolves; additional template selectable.

## Universal (every phase)
- Isolation tests pass; permission tests pass; backup/restore verified when DB touched; no secrets printed.