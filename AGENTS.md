# AGENTS.md --- HARES (حارس الطلبات)

# Canonical product vision, engineering rules, and execution guide

> This file is the shared source of truth for OpenCode, Kilo Code,
> Codex, and any other coding agent working on HARES. Read this file and
> inspect the actual repository before making changes. The repository is
> the source of truth for implementation status; this document is the
> source of truth for intended product direction. Do not assume that a
> feature described as a goal below is already implemented.

------------------------------------------------------------------------

## 1. Project identity

**Product name:** HARES\
**Arabic name:** حارس الطلبات\
**Current live application:** https://hars-al-talabat.onrender.com

HARES is intended to become an Algerian, multi-tenant SaaS commerce
platform for merchants who sell online, especially merchants using cash
on delivery (COD).

The long-term product is more than an order-confirmation tool. Each
merchant should be able to create and operate a professional online
store, receive customer orders, manage and confirm those orders,
coordinate fulfilment, understand store performance, and reduce
avoidable returns.

### Product promise

**"A professional online store and an operational system that helps
Algerian merchants receive, verify, manage, and fulfil orders with fewer
avoidable returns."**

The platform should be: - Designed for the realities of Algerian
e-commerce and COD. - Arabic-first where appropriate, with correct RTL
support; support French and other languages where practical. -
Mobile-first, fast, lightweight, and usable on modest devices and
networks. - Easy for non-technical merchants. - Secure by default, with
strict tenant isolation. - Affordable for small merchants while
sustainable to operate. - Modular and maintainable, not a collection of
rushed features.

Do not describe HARES as a payment processor, marketplace, delivery
company, or seller of merchants' products unless the product and legal
model are deliberately changed and reviewed.

------------------------------------------------------------------------

## 2. Product model and roles

### 2.1 Core operating model

1.  A merchant creates an account and a workspace/store.
2.  The merchant selects a storefront template and customizes permitted
    settings such as logo, colors, typography, and sections.
3.  The merchant adds products, prices, variants, stock, images, and
    descriptions.
4.  The merchant shares the public store link through Instagram,
    Facebook, TikTok, YouTube, WhatsApp, or other channels.
5.  A shopper browses the store, adds products to a cart, and submits an
    order.
6.  The order enters the merchant's HARES workspace.
7.  The merchant or an authorized staff member reviews and confirms the
    order with the customer.
8.  Only orders meeting the merchant's configured fulfilment rules
    should be marked ready for dispatch.
9.  The merchant handles the sale and customer relationship. Delivery is
    handled by the merchant and/or a delivery partner.
10. HARES provides software, order workflow, reporting, and
    integrations. The initial business model should keep HARES
    subscription revenue separate from merchants' product-sale proceeds.

### 2.2 Roles

-   **Platform owner/admin:** operates HARES, manages platform
    configuration, subscription plans, support, abuse reports, and
    platform-level operations.
-   **Workspace owner/merchant:** owns or operates a store, controls
    settings, products, orders, staff, and subscription.
-   **Workspace staff:** receives only explicitly granted permissions.
-   **Shopper/customer:** visits a public store and submits an order or
    confirms an order through a secure public link.
-   **Support operator:** if introduced, receives narrowly scoped
    support permissions and access is audited.

Never allow a workspace user to access another workspace's data.
Platform support access must be explicitly authorized, minimized, and
audited.

------------------------------------------------------------------------

## 3. Product principles and scope

### 3.1 Principles

-   Build a reliable commerce workflow before adding decorative or
    speculative features.
-   Prefer clear, small, reversible changes.
-   Keep public storefronts fast and accessible.
-   Make important order states and next actions obvious.
-   Do not hide important costs, limits, or subscription conditions.
-   Avoid dark patterns, deceptive countdowns, fake scarcity, or
    misleading trust indicators.
-   Do not automatically label a person as fraudulent based on weak
    signals.
-   Do not create cross-merchant customer blacklists or share customer
    identifiers across merchants without a documented lawful basis,
    strict safeguards, and legal review.
-   Do not collect data "just in case."
-   Design for low bandwidth and mobile screens.
-   Preserve existing working behaviour unless a change is explicitly
    required and tested.

### 3.2 Product areas

The intended product consists of these modules:

1.  Authentication and account security.
2.  Multi-tenant workspaces and team permissions.
3.  Storefront builder and themes/templates.
4.  Product catalogue, variants, and inventory.
5.  Cart and checkout/order creation.
6.  Order management and customer confirmation.
7.  Delivery/fulfilment management and carrier integrations.
8.  Customer communication and message templates.
9.  Store analytics and campaign attribution.
10. Subscription and billing management.
11. Platform administration, abuse handling, and support.
12. Security, audit, backups, privacy, and compliance controls.

### 3.3 Prioritization

Prioritize in this order unless repository evidence or a concrete
blocker justifies a change:

**P0 --- Reliability and safety** - Tenant isolation and
authorization. - Authentication/session security. - Data integrity and
migrations. - Backups and tested restoration. - Error handling, logging,
rate limiting, and deployment reliability. - Privacy and security
basics.

**P1 --- Commerce foundation** - Product CRUD and inventory. -
Storefront v1 at `/s/:slug` (or a carefully documented alternative). -
Product detail pages. - Cart and checkout. - Order creation and merchant
order workflow. - Customer confirmation flow.

**P2 --- Merchant operations** - Staff permissions. - Message templates
and communication history. - Delivery status tracking and carrier
integration where supported. - Analytics and campaign tracking.

**P3 --- Commercial maturity** - Subscription plans and enforcement. -
Billing records and receipts/invoices as legally appropriate. - Platform
admin tools. - Custom domains, advanced themes, and additional
integrations. - Advanced risk signals and operational recommendations.

Do not start several large modules at once. Define acceptance criteria,
implement, test, and document each vertical slice.

------------------------------------------------------------------------

## 4. Storefront and design system

### 4.1 Store creation

The merchant should be able to create a store without paying a one-time
setup fee. The intended model is subscription-based: an eligible
subscription grants access to a store and its plan features. Do not
reintroduce the previously considered 10,000 DZD one-time store creation
fee unless the product owner explicitly changes this decision.

Store setup should be guided: - Store name and slug. - Business
category. - Logo and brand assets. - Contact and customer-service
information. - Store location/coverage where needed. - Theme/template
selection. - Brand colors and typography. - Product catalogue. -
Delivery and COD settings. - Preview and publish.

### 4.2 Templates

Templates should be purpose-built, not merely recoloured copies. Initial
template families may include: - Fashion and clothing. - Beauty and
cosmetics. - Electronics and accessories. - Home, furniture, and
décor. - General catalogue.

A template must have: - Consistent design tokens. - Responsive
layouts. - Accessible text contrast and controls. - Predictable
product-card and product-detail patterns. - Clear cart and checkout
actions. - Configurable sections within safe limits. - Sensible empty
states and loading states.

Do not allow arbitrary merchant CSS or scripts in the initial product.
This creates security, stability, and support risks. Prefer a controlled
theme configuration.

### 4.3 Visual rules

-   Professional, modern, calm, and commerce-focused.
-   Avoid excessive gradients, shadows, glass effects, animations, and
    decorative elements.
-   Use a restrained palette: one primary brand color, one accent where
    justified, neutral surfaces, and semantic success/warning/error
    colors.
-   Maintain readable contrast; never rely on color alone to communicate
    order status.
-   Use a consistent spacing scale, typography scale, border radius
    system, and component library.
-   Keep buttons and form fields large enough for touch.
-   Use clear Arabic RTL layouts and test mixed Arabic/French/Latin
    text.
-   Avoid horizontal overflow on mobile.
-   Images should be optimized, correctly sized, and lazy-loaded where
    appropriate.
-   Use skeletons or concise loading indicators for asynchronous views.
-   Avoid layout shifts and heavy client-side bundles.
-   Do not redesign unrelated screens during a focused feature task.

### 4.4 Performance targets

Treat these as engineering goals, not claims: - Fast first render on
ordinary mobile connections. - Small initial JavaScript and CSS
payloads. - Optimized images and caching for public assets. - Paginated
or incrementally loaded large order/product lists. - Avoid unnecessary
polling and expensive database queries. - Measure before optimizing and
record meaningful regressions.

------------------------------------------------------------------------

## 5. Order workflow and HARES Shield

### 5.1 Order lifecycle

Use explicit, auditable states. The exact enum and transition rules must
be inspected and documented before modification. A possible lifecycle:

-   New / pending review.
-   Awaiting customer confirmation.
-   Confirmed.
-   Preparing.
-   Ready for dispatch.
-   Handed to carrier.
-   In transit.
-   Delivered.
-   Cancelled.
-   Returned / delivery failed.

Do not silently skip states. Validate transitions on the server. Record
actor, timestamp, previous state, new state, and reason for significant
changes.

### 5.2 Customer confirmation

The original HARES concept is to prevent dispatch of orders that have
not been confirmed by the customer.

-   Merchant action should generate or share a ready-to-send message
    with a secure confirmation link, such as `/c/:token`.
-   Tokens must be cryptographically unpredictable, scoped to one order
    and workspace, time-limited where appropriate, and safely
    invalidated or rotated.
-   Avoid exposing unnecessary personal or order information in public
    URLs.
-   Validate every confirmation action server-side.
-   Make the customer's choice clear and record it.
-   Protect against token replay, brute force, and automated abuse.
-   Do not treat opening a link as confirmation; require an explicit
    customer action.
-   Provide a clear fallback for customers who cannot use the link,
    handled by the merchant.

### 5.3 HARES Shield: risk indicators, not accusations

Potential future feature: explainable indicators that help a merchant
decide which orders need additional review.

Possible signals: - Repeated similar submissions in a short interval. -
Missing or inconsistent order details. - Repeated failed confirmation
attempts. - Unusual automated request patterns. - Merchant's own order
history, where lawful and proportionate.

Requirements: - Use neutral labels such as "needs review" or "additional
verification suggested." - Explain which signal caused the warning. -
Allow human review and correction. - Do not infer sensitive traits. - Do
not make irreversible decisions solely from an opaque score. - Do not
share phone-number-based risk profiles between unrelated merchants
without legal review and a valid lawful basis. - Define retention
periods and access controls for risk-related data. - Monitor false
positives and provide a way to contest or correct inaccurate
information.

### 5.4 Anti-abuse controls

-   Rate limits per IP, session, token, and relevant endpoint.
-   Bot and spam protection proportionate to risk.
-   Input validation and output encoding.
-   Idempotency for order creation and state-changing actions.
-   Duplicate-submission protection.
-   Audit trails for staff actions.
-   Alerts for abnormal request volumes.
-   Safe error messages that do not expose internal details.

------------------------------------------------------------------------

## 6. Catalogue, inventory, and checkout

Product data should support, as appropriate: - Name, slug, description,
images. - SKU and category. - Price and sale price. - Variants such as
size or color. - Stock quantity and stock policy. -
Active/draft/archived state. - Weight or delivery-relevant attributes
where needed. - SEO title/description and social preview metadata.

Requirements: - Validate prices and stock on the server. - Avoid
trusting totals sent by the browser. - Calculate cart totals
server-side. - Define how stock is reserved or decremented to prevent
overselling. - Use database transactions for order creation and stock
changes. - Record product/price snapshots on the order so later
catalogue edits do not rewrite historical orders. - Make delivery fees
and COD terms clear before order submission. - Avoid collecting
unnecessary customer details at checkout.

------------------------------------------------------------------------

## 7. Delivery and fulfilment

The merchant remains responsible for the commercial relationship and the
product unless a later, reviewed agreement changes that model.

Potential integrations: - Yalidine and other Algerian carriers, subject
to official API access and contract terms. - Manual shipment entry where
no supported integration exists. - Tracking number and delivery
status. - Carrier reconciliation and failed-delivery reasons.

Rules: - Never claim an integration works until it has been tested with
the provider. - Store API credentials securely; never expose them in
frontend code or logs. - Use least-privilege credentials and rotate them
when needed. - Handle webhook authenticity, retries, duplicates, and
out-of-order events. - Keep merchant-visible delivery status distinct
from carrier raw status. - Do not promise delivery dates or carrier
performance without evidence.

------------------------------------------------------------------------

## 8. Social commerce and campaign attribution

Future capability: let merchants create trackable links for Instagram,
Facebook, TikTok, YouTube, WhatsApp, and individual posts or campaigns.

Track, where consent and applicable law permit: - Campaign/link
visits. - Product views. - Cart creation. - Orders submitted. - Orders
confirmed. - Orders delivered, if reliable fulfilment data exists.

Provide useful reports: - Orders and conversion by campaign. -
Confirmation and delivery outcomes by campaign. - Product performance. -
Return/cancellation patterns. - Time ranges and export options.

Use privacy-conscious analytics. Avoid invasive tracking,
fingerprinting, or collecting more identifiers than needed. Explain
analytics in the privacy notice and obtain consent where required.

------------------------------------------------------------------------

## 9. Subscriptions and commercial model

### 9.1 Current pricing hypothesis (not final)

The one-time store creation fee of **10,000 DZD (one million centimes)**
has been removed. The intended approach is that the subscription grants
the merchant access to create/use a store.

A proposed pricing experiment: - Starter: 1,490 DZD/month. - Growth:
2,490 DZD/month. - Pro: 4,490 DZD/month.

These are hypotheses only. Do not hard-code them throughout the
codebase. Store plans and limits in configuration/database and make them
manageable by authorized platform administrators.

### 9.2 Plan design

Possible plan limits: - Number of products. - Monthly orders or
operational usage, if a limit is necessary. - Number of staff
accounts. - Number of themes/customization options. - Analytics depth. -
Integrations. - Support priority.

Do not impose limits that could unexpectedly block a merchant's access
to existing data. On downgrade or expiry, preserve data and provide a
clear read/export path consistent with the contract and law.

### 9.3 Billing rules

-   Subscription payments must be separate from customer COD product
    payments in the initial business model.
-   Keep clear payment status, invoice/receipt references, plan period,
    renewal date, and cancellation state.
-   Do not claim automatic payment processing until a compliant provider
    integration exists.
-   Never store full card details.
-   Define refunds, failed payments, grace periods, cancellation, and
    account suspension.
-   Make pricing and renewal terms clear before purchase.
-   Do not fabricate invoices or tax treatment; confirm the legally
    required document type with an Algerian accountant.

### 9.4 Financial reporting

Report: - Monthly recurring revenue (MRR). - Active paid stores. - New
subscriptions. - Churn and cancellations. - Average revenue per paid
store. - Discounts and refunds. - Hosting, messaging, support, and
payment costs. - Gross margin and operating result.

Revenue is not profit. Do not present a forecast as guaranteed.
Distinguish booked revenue, collected cash, tax, operating expenses, and
owner withdrawals.

------------------------------------------------------------------------

## 10. Legal, privacy, and compliance --- Algeria

This section is an engineering checklist, not legal advice. The product
owner must obtain advice from a qualified Algerian lawyer/accountant
before commercial launch and whenever the operating model changes.

Relevant areas to review include: - Algerian e-commerce law, including
Law 18-05 and its applicability to HARES and merchant storefronts. -
Personal data protection Law 18-07 as amended, including Law 25-11 of
2025. - Consumer protection and commercial practices requirements. -
Commercial registration or eligible self-employed status, tax
registration, invoicing, and declarations. - Hosting and domain
requirements applicable to the actual role of HARES and each merchant. -
International transfers of personal data and hosting outside Algeria. -
Intellectual property, prohibited products, advertising, and consumer
disclosures.

### 10.1 Role clarity

The intended initial model: - Merchant is the seller of products and
responsible for product descriptions, pricing, stock, consumer
obligations, product legality, sale documentation, and fulfilment. -
HARES is a technology service provider that supplies storefront and
order-management software. - HARES subscription fees are separate from
product-sale proceeds. - HARES should not collect or hold merchant COD
proceeds in the initial model.

Actual legal roles depend on what HARES does in practice, not only on
labels in the terms. If HARES starts selling products, collecting
customer payments, acting as a marketplace, or controlling fulfilment,
reassess the legal model before implementing it.

### 10.2 Required legal documents to prepare for lawyer review

-   Terms of Service for merchants.
-   Privacy Policy.
-   Data Processing Agreement or equivalent controller/processor
    clauses, reflecting actual roles.
-   Subscription, billing, cancellation, and refund terms.
-   Acceptable Use and Prohibited Products Policy.
-   Intellectual Property and Notice-and-Action procedure.
-   Complaints and abuse-reporting procedure.
-   Security incident response procedure.
-   Data retention and deletion schedule.
-   Staff confidentiality and access policy.
-   Merchant onboarding and identity/business verification policy
    proportionate to risk.

Do not copy another platform's legal documents. Do not claim compliance
or certification without evidence.

### 10.3 Data protection engineering

-   Maintain a data inventory and purpose for each field.
-   Collect only necessary data.
-   Define lawful basis and notice for each processing purpose with
    legal counsel.
-   Support access, correction, and deletion requests where applicable.
-   Define retention and deletion workflows.
-   Document subprocessors, hosting locations, and cross-border data
    flows.
-   Assess required declarations/authorizations with the Algerian
    data-protection authority.
-   Restrict staff access and log privileged access.
-   Encrypt data in transit and protect secrets at rest.
-   Have a documented incident-response and notification process.
-   Ensure backups have retention and deletion controls.

### 10.4 Merchant responsibility and platform response

-   Require merchants to accept clear obligations and provide accurate
    business information.
-   Prohibit illegal products, fraud, counterfeit goods, and misuse of
    customer data.
-   Provide a way to report stores and content.
-   Review credible reports and preserve relevant records lawfully.
-   Use proportionate temporary restrictions where necessary.
-   Provide a review/appeal process where practical.
-   Do not promise that terms alone eliminate HARES's legal liability.

### 10.5 Age, ownership, and authority

Before commercial activity, confirm that the person or legal entity
operating HARES has the legal capacity and authority to register,
contract, invoice, receive subscription payments, and manage the
service. Do not use another adult's identity as a nominal workaround.
Any adult representative, guardian, company, or partner arrangement must
reflect the real ownership, authority, and responsibilities and be
reviewed locally.

------------------------------------------------------------------------

## 11. Technical architecture --- current known baseline

The following reflects the last known project summary and must be
verified against the repository before relying on it.

-   Backend: Node.js, CommonJS, built-in `http` module (not Express),
    PostgreSQL via `pg`.
-   Frontend: HTML, CSS, and JavaScript.
-   Build: `index.html`, `styles.css`, and `app.js` are combined by
    `build.js` into `hars-al-talabat.html`.
-   Authentication: scrypt password hashing, random salt, and session
    cookies.
-   Session cookie previously described as `og_session`, HttpOnly,
    Secure, SameSite=Lax, seven-day duration.
-   PostgreSQL schema and migrations are present.
-   Workspace isolation and role/permission support have been
    implemented in earlier phases.
-   Public order and confirmation routes have existed as `/o` and `/c`.
-   Append-only audit functionality, backup/restore, and legacy
    migration work have been implemented in earlier phases.
-   Render has been used for deployment.
-   `PGSCHEMA` support was previously added.
-   The exact production state may have changed. Verify the live code
    and database migrations; never assume this list is current.

### 11.1 Known previous implementation status --- verify

Previously reported as implemented/tested: - Authentication and
seven-day sessions. - Roles and permissions such as `orders:write`,
`orders:delete`, `settings:write`, and `audit:read`. - Workspace
isolation. - Public order and confirmation links. - Append-only audit. -
Backup/restore and legacy migration. - CSP/security headers and rate
limiting improvements.

Previously reported as incomplete or schema-only: - Product table
existed but full product CRUD was not complete. - Carrier rates existed
without full carrier integration. - Plans/subscriptions existed at
schema level without full enforcement. - Expenses were unused. -
Storefront engine, product catalogue UI, cart/checkout, campaign
tracking, analytics, Yalidine integration, human confirmation service,
subscription billing, platform admin, custom domains, email
verification, and 2FA were identified as missing or incomplete.

These are historical notes, not verified present-day facts. Inspect
code, tests, migrations, and deployment before making a status
statement.

### 11.2 Architecture rules

-   Preserve the existing CommonJS and built-in `http` architecture
    unless a migration is justified by clear evidence and approved.
-   Do not introduce Express, a new framework, or major dependencies
    just for convenience.
-   Use parameterized SQL for all database queries.
-   Validate all inputs on the server.
-   Enforce authorization on every protected route; frontend hiding is
    not authorization.
-   Keep workspace scope explicit in queries and mutations.
-   Use database transactions for multi-step operations.
-   Use migrations for schema changes; never make untracked production
    schema edits.
-   Make migrations safe, repeatable where appropriate, and reversible
    when practical.
-   Avoid breaking public URLs without a migration/compatibility plan.
-   Keep secrets in environment variables or a suitable secret store;
    never commit secrets.
-   Do not log passwords, session tokens, confirmation tokens, full
    sensitive payloads, or unnecessary personal data.
-   Keep dependencies minimal and review security advisories.
-   Do not commit `node_modules`.
-   Keep generated production HTML synchronized through the documented
    build process.
-   Add tests for authorization, tenant isolation, state transitions,
    and public-token flows.

### 11.3 Database and tenant isolation

For every workspace-owned record: - Include and enforce `workspace_id`
(or an equally strong ownership relationship). - Check that referenced
records belong to the same workspace. - Never trust a workspace ID
supplied by the browser without validating the authenticated
membership. - Test cross-tenant read, write, update, delete, export, and
search attempts. - Consider PostgreSQL Row-Level Security where it can
be implemented safely and consistently; do not add it partially without
testing connection/session context. - Add indexes for actual query
patterns. - Define deletion and retention behaviour for related
records. - Use foreign keys and constraints to protect data integrity.

------------------------------------------------------------------------

## 12. Security baseline

Use a secure-development approach informed by OWASP guidance.

### Authentication and sessions

-   Use a strong password hashing algorithm and parameters supported by
    the deployed runtime.
-   Use secure, HttpOnly, SameSite cookies; enforce HTTPS in production.
-   Rotate session identifiers after authentication and privilege
    changes.
-   Support logout/revocation and invalidate sessions when needed.
-   Rate-limit login and recovery endpoints.
-   Avoid account enumeration in authentication responses.
-   Add 2FA as a planned enhancement, especially for owners and platform
    admins.

### Web application

-   Use a restrictive Content Security Policy compatible with the app.
-   Apply appropriate security headers.
-   Protect against XSS, CSRF, SQL injection, IDOR, SSRF, and unsafe
    file uploads.
-   Validate content types, sizes, and file formats.
-   Store uploaded files outside executable paths and serve them safely.
-   Escape output according to context.
-   Avoid dangerous dynamic code execution and unsafe HTML insertion.
-   Restrict CORS to known origins where CORS is needed.
-   Do not expose stack traces or internal configuration to users.

### Operations

-   Separate development, staging, and production credentials.
-   Rotate secrets if exposed.
-   Monitor errors, latency, failed logins, and unusual traffic.
-   Keep backups encrypted and access-controlled.
-   Test restoration periodically.
-   Define recovery objectives and incident roles.
-   Use least privilege for hosting, database, and deployment accounts.

------------------------------------------------------------------------

## 13. Accessibility, localization, and customer experience

-   Arabic must render correctly in RTL, including forms, tables,
    numbers, icons, and mixed-language strings.
-   French should be supported where feasible for Algerian merchants.
-   Keep translations in a consistent localization structure rather than
    scattering strings.
-   Use clear labels and helpful validation messages.
-   Support keyboard navigation and visible focus.
-   Ensure status is communicated with text and icons, not color alone.
-   Avoid tiny text and dense mobile tables.
-   Make storefront and checkout usable on common mobile screen sizes.
-   Provide understandable empty, error, success, and loading states.
-   Do not make a customer create an account merely to place a normal
    COD order unless there is a compelling, reviewed reason.

------------------------------------------------------------------------

## 14. Analytics and product metrics

Measure product value, not vanity metrics alone.

Merchant-facing metrics: - Visits and product views. - Orders
submitted. - Confirmation rate. - Cancellation rate. - Dispatch rate. -
Delivery success rate. - Return/failed-delivery rate. - Sales by product
and campaign. - Time from order to confirmation and dispatch.

Platform metrics: - Activated stores. - Stores with at least one
product. - Stores receiving their first order. - Trial-to-paid
conversion. - Active paid stores. - MRR and churn. - Support requests
and resolution time. - Reliability and incident rate.

Use precise definitions. For example, do not call an order "delivered"
unless a trustworthy source or merchant action supports that status.

------------------------------------------------------------------------

## 15. Development workflow for coding agents

### 15.1 Agent roles

OpenCode is the preferred primary coding agent when available. Kilo Code
is the fallback and should continue from the exact repository state left
by OpenCode. Codex may also work on the same repository. All agents must
follow this file.

No agent should assume another agent's uncommitted work is safe. Inspect
`git status`, branches, recent commits, and diffs before editing.

### 15.2 Mandatory first steps on every new task

1.  Read this `AGENTS.md` fully.
2.  Inspect repository structure and `git status`.
3.  Read `package.json`, build scripts, server entry points, database
    schema, migrations, and relevant tests.
4.  Identify what is actually implemented.
5.  Compare the task with current architecture and existing patterns.
6.  State a short plan and likely affected files before a broad change.
7.  Make the smallest coherent implementation.
8.  Run relevant tests, lint/build checks, and security/tenant-isolation
    checks.
9.  Review the final diff for accidental changes, secrets, generated
    files, and regressions.
10. Report exactly what changed, what was tested, what was not tested,
    and any remaining risks.

### 15.3 Handoff between agents

When an agent reaches its usage limit or stops: - Do not restart the
feature from scratch. - Inspect the working tree and recent commits. -
Read the latest handoff note, task notes, and code comments. - Determine
whether changes are committed or uncommitted. - Continue from the actual
stopping point. - Do not overwrite another agent's changes. - If context
is missing, inspect the code rather than guessing.

Each substantial task should leave a concise handoff note containing: -
Goal and acceptance criteria. - Files changed. - Database migrations
added. - Commands/tests run and results. - Known bugs or incomplete
work. - Exact next step. - Whether changes are committed and the commit
hash, if applicable.

### 15.4 Coding quality rules

-   Prefer readable, maintainable code over clever abstractions.
-   Avoid unnecessary dependencies.
-   Avoid duplicated business logic.
-   Keep server-side validation authoritative.
-   Handle errors deliberately.
-   Do not silently swallow exceptions.
-   Do not create fake data in production.
-   Keep demo/seed data opt-in and isolated.
-   Do not claim completion without testing.
-   Do not change unrelated features.
-   Do not delete user data or production data.
-   Never run destructive production commands without explicit approval
    and a verified backup.
-   Never expose production secrets or customer data in logs, commits,
    screenshots, or reports.

### 15.5 Deployment rules

-   Do not deploy automatically unless explicitly requested.
-   Before deployment, confirm the target branch/commit and inspect the
    diff.
-   Confirm migrations and backups before schema changes.
-   Avoid destructive migrations.
-   Prepare a rollback or recovery plan.
-   After deployment, verify health, authentication, store isolation,
    order creation, confirmation links, and key user journeys.
-   Report the deployed commit/deployment identifier only if verified.

------------------------------------------------------------------------

## 16. Testing checklist

At minimum, add or run relevant tests for:

### Tenant security

-   Workspace A cannot read Workspace B products, orders, customers,
    settings, exports, or audit records.
-   Staff permissions are enforced server-side.
-   Workspace IDs cannot be manipulated to access other tenants.
-   Platform admin access is distinct and audited.

### Orders

-   Duplicate submissions are handled safely.
-   Invalid state transitions are rejected.
-   Order edits preserve confirmation fields and history where required.
-   Confirmation tokens are unguessable, scoped, and handled safely.
-   Public endpoints reveal only necessary information.
-   Order totals are recalculated server-side.

### Storefront

-   Published and unpublished stores behave correctly.
-   Invalid slugs are handled safely.
-   Mobile layout works without overflow.
-   Products with variants and unavailable stock behave correctly.
-   Cart totals and delivery charges are validated.

### Security

-   Login rate limits work.
-   Session cookie flags are correct in production.
-   CSRF and XSS protections are checked.
-   Upload validation works.
-   Secrets are absent from tracked files and logs.

### Reliability

-   Build completes.
-   Migrations apply to a test database.
-   Backup restoration is tested.
-   Errors do not leak internal details.
-   Critical flows work after a clean deployment.

------------------------------------------------------------------------

## 17. Suggested phased roadmap

This roadmap is directional. Reassess after repository inspection and
real user feedback.

### Phase A --- Stabilize

-   Verify current production and repository state.
-   Confirm backups and restore procedure.
-   Audit routes and tenant isolation.
-   Review environment variables and secrets.
-   Establish CI and automated tests.
-   Ensure generated files and source files are consistent.
-   Remove accidentally tracked dependencies or generated clutter
    safely.

### Phase B --- Catalogue

-   Product CRUD.
-   Categories and variants.
-   Inventory rules.
-   Image handling.
-   Merchant product management UI.

### Phase C --- Storefront v1

-   Store slug and public storefront.
-   Theme/template framework.
-   Product listing and detail pages.
-   Cart and COD checkout.
-   Store settings and preview/publish.

### Phase D --- Orders and confirmation

-   End-to-end checkout to order inbox.
-   Confirmation message and secure public confirmation page.
-   Staff workflow and audit trail.
-   Clear order states and filters.

### Phase E --- Delivery and merchant operations

-   Manual carrier workflow.
-   Provider integrations when official access is available.
-   Delivery outcomes and return reasons.
-   Merchant communication templates.

### Phase F --- Analytics and protection

-   Campaign attribution.
-   Merchant analytics.
-   Explainable order review signals.
-   Abuse reporting and admin moderation tools.

### Phase G --- Commercial readiness

-   Plans and subscription enforcement.
-   Billing records and lawful invoicing workflow.
-   Terms, privacy, data processing, and merchant policies reviewed by
    counsel.
-   Support workflows.
-   Controlled pilot, then gradual launch.

------------------------------------------------------------------------

## 18. Decisions that must not be silently changed

Unless the product owner explicitly approves a change:

1.  HARES is an Algerian-focused SaaS platform.
2.  The final vision is a multi-tenant store builder plus order
    management and confirmation, not only an order-confirmation utility.
3.  The one-time 10,000 DZD store creation fee is removed.
4.  Store access is intended to be subscription-based.
5.  Merchants sell their own products and remain responsible for the
    sale and fulfilment in the initial model.
6.  HARES subscription revenue is separate from merchant COD proceeds.
7.  Mobile-first, lightweight, professional design is mandatory.
8.  Tenant isolation and privacy are non-negotiable.
9.  OpenCode is the preferred primary coding agent; Kilo Code is the
    fallback; Codex is another compatible agent.
10. Existing working functionality must not be casually rewritten or
    removed.

If a decision appears technically or legally unsafe, explain the issue
and propose a safer alternative instead of silently implementing it.

------------------------------------------------------------------------

## 19. Definition of done

A task is complete only when: - The requested behaviour works
end-to-end. - Server-side validation and authorization are present. -
Tenant isolation is preserved. - Relevant tests pass, or test gaps are
explicitly documented. - Database changes use migrations. - Mobile and
RTL behaviour are checked where relevant. - Errors and edge cases are
handled. - No secrets or unnecessary personal data are exposed. -
Documentation and handoff notes are updated. - The final report
distinguishes implemented, tested, and unverified items.

------------------------------------------------------------------------

## 20. Required response format from coding agents

At the end of each substantial task, report:

**Summary** - What was implemented.

**Files changed** - List important files and why.

**Database** - Migrations or schema changes, if any.

**Validation** - Commands and tests run, with actual results.

**Security and tenant isolation** - What was checked and any
limitations.

**Remaining work** - Incomplete items, risks, and next step.

**Deployment** - State clearly whether deployed or not. Never imply
deployment occurred if it did not.

------------------------------------------------------------------------

## Final instruction

Treat HARES as a real product that will hold merchants' business
workflows and customers' personal data. Make security, privacy,
reliability, usability, and honest product claims foundational. Inspect
first, plan carefully, implement incrementally, test, and leave a
precise handoff so another coding agent can continue without losing
context.
